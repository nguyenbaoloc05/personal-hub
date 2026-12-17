import * as React from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'
import { resolveHubDisplayName, sanitizeHubNameInput } from '@/lib/hubName'

const USERNAME_RE = /^[a-zA-Z0-9_]{3,32}$/

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase()
}

export function validateUsername(raw: string): string | null {
  const trimmed = raw.trim()
  if (trimmed.length < 3) {
    return 'Tên đăng nhập phải có ít nhất 3 ký tự.'
  }
  if (trimmed.length > 32) {
    return 'Tên đăng nhập tối đa 32 ký tự.'
  }
  if (!USERNAME_RE.test(trimmed)) {
    return 'Tên đăng nhập chỉ được chứa chữ cái không dấu, số và dấu gạch dưới (_).'
  }
  return null
}

export function validatePassword(raw: string): string | null {
  if (raw.length < 6) {
    return 'Mật khẩu phải có ít nhất 6 ký tự.'
  }
  return null
}

function usernameToSyntheticEmail(username: string): string {
  return `${normalizeUsername(username)}@personalhub.app`
}

interface AuthContextValue {
  user: User | null
  session: Session | null
  username: string | null
  avatarUrl: string | null
  hubName: string | null
  displayHubName: string
  loading: boolean
  configured: boolean
  signIn: (username: string, password: string) => Promise<{ error: string | null }>
  signUp: (username: string, password: string) => Promise<{ error: string | null }>
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>
  updateAvatarUrl: (nextUrl: string | null) => Promise<{ error: string | null }>
  updateHubName: (nextHubName: string | null) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null)
  const [user, setUser] = React.useState<User | null>(null)
  const [username, setUsername] = React.useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(null)
  const [hubName, setHubName] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState<boolean>(isSupabaseConfigured)

  const resolveProfile = React.useCallback(async (u: User | null) => {
    if (!u) {
      setUsername(null)
      setAvatarUrl(null)
      setHubName(null)
      return
    }
    const fallback =
      (typeof u.user_metadata?.username === 'string' && u.user_metadata.username) ||
      u.email?.split('@')[0] ||
      'engineer'

    setUsername(fallback)

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('username, avatar_url, hub_name')
        .eq('id', u.id)
        .maybeSingle()

      if (error) {
        // Backward compatibility if hub_name or avatar_url column hasn't been migrated yet
        const { data: fallbackRow } = await supabase
          .from('profiles')
          .select('username, avatar_url')
          .eq('id', u.id)
          .maybeSingle()
        if (fallbackRow?.username) {
          setUsername(fallbackRow.username)
          setAvatarUrl(
            typeof fallbackRow.avatar_url === 'string' && fallbackRow.avatar_url
              ? fallbackRow.avatar_url
              : null,
          )
        } else {
          const { data: minimalRow } = await supabase
            .from('profiles')
            .select('username')
            .eq('id', u.id)
            .maybeSingle()
          if (minimalRow?.username) {
            setUsername(minimalRow.username)
          }
        }
        setHubName(null)
        return
      }

      if (data?.username) {
        setUsername(data.username)
        setAvatarUrl(typeof data.avatar_url === 'string' && data.avatar_url ? data.avatar_url : null)
        setHubName(sanitizeHubNameInput(data.hub_name))
      } else {
        setAvatarUrl(null)
        setHubName(null)
        const sanitized = normalizeUsername(fallback).replace(/[^a-z0-9_]/g, '_')
        if (sanitized.length >= 3) {
          await supabase
            .from('profiles')
            .upsert({ id: u.id, username: sanitized }, { onConflict: 'id' })
        }
      }
    } catch {
      // Keep fallback username if profiles table is not initialized yet
    }
  }, [])

  React.useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let mounted = true

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setUser(data.session?.user ?? null)
      await resolveProfile(data.session?.user ?? null)
      if (mounted) setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      void resolveProfile(nextSession?.user ?? null)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [resolveProfile])

  const signIn = React.useCallback(async (rawUsername: string, password: string) => {
    const userErr = validateUsername(rawUsername)
    if (userErr) return { error: userErr }
    const passErr = validatePassword(password)
    if (passErr) return { error: passErr }

    const email = usernameToSyntheticEmail(rawUsername)
    const { error } = await supabase.auth.signInWithPassword({ email, password })

    if (error) {
      const msg = error.message.toLowerCase()
      if (msg.includes('invalid login credentials') || msg.includes('invalid')) {
        return { error: 'Sai tên đăng nhập hoặc mật khẩu.' }
      }
      if (msg.includes('email not confirmed')) {
        return {
          error:
            'Tài khoản chưa được kích hoạt. Vui lòng tắt "Confirm email" trong Supabase Authentication -> Providers -> Email.',
        }
      }
      return { error: error.message }
    }

    return { error: null }
  }, [])

  const signUp = React.useCallback(async (rawUsername: string, password: string) => {
    const userErr = validateUsername(rawUsername)
    if (userErr) return { error: userErr }
    const passErr = validatePassword(password)
    if (passErr) return { error: passErr }

    const normalized = normalizeUsername(rawUsername)

    // Pre-check duplicate username via safe boolean RPC (if schema.sql has been applied)
    try {
      const { data: taken, error: rpcErr } = await supabase.rpc('is_username_taken', {
        p_username: normalized,
      })
      if (!rpcErr && taken === true) {
        return { error: `Tên đăng nhập "${normalized}" đã tồn tại. Vui lòng chọn tên khác.` }
      }
    } catch {
      // Ignore if RPC is not installed yet; Supabase Auth duplicate email check still guards
    }

    const email = usernameToSyntheticEmail(normalized)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { username: normalized },
      },
    })

    if (error) {
      const msg = error.message.toLowerCase()
      if (
        msg.includes('already registered') ||
        msg.includes('already exists') ||
        msg.includes('duplicate')
      ) {
        return { error: `Tên đăng nhập "${normalized}" đã được sử dụng. Vui lòng chọn tên khác.` }
      }
      if (msg.includes('password')) {
        return { error: 'Mật khẩu chưa đạt yêu cầu tối thiểu (6 ký tự).' }
      }
      return { error: error.message }
    }

    // Supabase returns empty identities array when user already exists under obfuscated signup
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { error: `Tên đăng nhập "${normalized}" đã tồn tại. Vui lòng đăng nhập hoặc chọn tên khác.` }
    }

    if (data.user && data.session) {
      const { error: profileErr } = await supabase
        .from('profiles')
        .upsert({ id: data.user.id, username: normalized }, { onConflict: 'id' })
      if (profileErr && profileErr.code === '23505') {
        return { error: `Tên đăng nhập "${normalized}" đã tồn tại.` }
      }
      setUsername(normalized)
      return { error: null }
    }

    if (data.user && !data.session) {
      return {
        error:
          'Đăng ký đã tạo tài khoản nhưng Supabase đang yêu cầu xác nhận email. Hãy tắt "Confirm email" trong Supabase Auth -> Providers -> Email rồi đăng nhập lại.',
      }
    }

    return { error: null }
  }, [])

  const updatePassword = React.useCallback(async (newPassword: string) => {
    const passErr = validatePassword(newPassword)
    if (passErr) return { error: passErr }

    const { error } = await supabase.auth.updateUser({ password: newPassword })
    if (error) {
      return { error: error.message }
    }
    return { error: null }
  }, [])

  const updateAvatarUrl = React.useCallback(
    async (nextUrl: string | null) => {
      if (!user) return { error: 'Chưa đăng nhập.' }
      const cleaned = nextUrl?.trim() ? nextUrl.trim() : null
      const safeUsername =
        username ||
        (typeof user.user_metadata?.username === 'string' && user.user_metadata.username) ||
        user.email?.split('@')[0] ||
        'engineer'

      const { error } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          username: normalizeUsername(safeUsername),
          avatar_url: cleaned,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )

      if (error) {
        return { error: error.message }
      }

      setAvatarUrl(cleaned)
      return { error: null }
    },
    [user, username],
  )

  const updateHubName = React.useCallback(
    async (nextHubName: string | null) => {
      if (!user) return { error: 'Chưa đăng nhập.' }
      const cleaned = sanitizeHubNameInput(nextHubName)
      const previous = hubName
      const safeUsername =
        username ||
        (typeof user.user_metadata?.username === 'string' && user.user_metadata.username) ||
        user.email?.split('@')[0] ||
        'engineer'

      setHubName(cleaned)

      const { error } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          username: normalizeUsername(safeUsername),
          hub_name: cleaned,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      )

      if (error) {
        setHubName(previous)
        return { error: error.message }
      }

      return { error: null }
    },
    [user, username, hubName],
  )

  const signOut = React.useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setUsername(null)
    setAvatarUrl(null)
    setHubName(null)
  }, [])

  const displayHubName = React.useMemo(
    () => resolveHubDisplayName(hubName, username),
    [hubName, username],
  )

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      username,
      avatarUrl,
      hubName,
      displayHubName,
      loading,
      configured: isSupabaseConfigured,
      signIn,
      signUp,
      updatePassword,
      updateAvatarUrl,
      updateHubName,
      signOut,
    }),
    [
      user,
      session,
      username,
      avatarUrl,
      hubName,
      displayHubName,
      loading,
      signIn,
      signUp,
      updatePassword,
      updateAvatarUrl,
      updateHubName,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
