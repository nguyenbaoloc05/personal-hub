import * as React from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '@/lib/supabase'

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
  return `${normalizeUsername(username)}@personal-hub.local`
}

interface AuthContextValue {
  user: User | null
  session: Session | null
  username: string | null
  loading: boolean
  configured: boolean
  signIn: (username: string, password: string) => Promise<{ error: string | null }>
  signUp: (username: string, password: string) => Promise<{ error: string | null }>
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null)
  const [user, setUser] = React.useState<User | null>(null)
  const [username, setUsername] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState<boolean>(isSupabaseConfigured)

  const resolveUsername = React.useCallback(async (u: User | null) => {
    if (!u) {
      setUsername(null)
      return
    }
    const fallback =
      (typeof u.user_metadata?.username === 'string' && u.user_metadata.username) ||
      u.email?.split('@')[0] ||
      'engineer'

    setUsername(fallback)

    try {
      const { data } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', u.id)
        .maybeSingle()

      if (data?.username) {
        setUsername(data.username)
      } else {
        // Ensure profile row exists if user was created before trigger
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
      await resolveUsername(data.session?.user ?? null)
      if (mounted) setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      void resolveUsername(nextSession?.user ?? null)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [resolveUsername])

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

  const signOut = React.useCallback(async () => {
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setUsername(null)
  }, [])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      username,
      loading,
      configured: isSupabaseConfigured,
      signIn,
      signUp,
      updatePassword,
      signOut,
    }),
    [user, session, username, loading, signIn, signUp, updatePassword, signOut],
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
