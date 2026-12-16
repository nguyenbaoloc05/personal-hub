import * as React from 'react'
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Terminal,
  UserPlus,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth, validatePassword, validateUsername } from './AuthContext'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import { cn } from '@/lib/utils'

export function AuthView() {
  const { signIn, signUp, configured } = useAuth()
  const { theme, setTheme } = useTheme()

  const [mode, setMode] = React.useState<'login' | 'register'>('login')
  const [username, setUsername] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [showPassword, setShowPassword] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode)
    setError(null)
    setConfirmPassword('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const userErr = validateUsername(username)
    if (userErr) {
      setError(userErr)
      return
    }
    const passErr = validatePassword(password)
    if (passErr) {
      setError(passErr)
      return
    }
    if (mode === 'register' && password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }

    setSubmitting(true)
    try {
      const res =
        mode === 'login'
          ? await signIn(username, password)
          : await signUp(username, password)
      if (res.error) {
        setError(res.error)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      {/* Top-right 3-Theme Switcher */}
      <div
        data-testid="auth-theme-switcher"
        role="group"
        aria-label="Chọn giao diện"
        className="fixed right-3 top-3 inline-flex items-center rounded-lg border border-border bg-card/90 p-0.5 shadow-xs backdrop-blur-sm sm:right-4 sm:top-4"
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              data-testid={`auth-theme-${opt.id}`}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-all cursor-pointer',
                active
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span
                className="size-2 rounded-full border border-current/30 shrink-0"
                style={{ backgroundColor: opt.swatches[2] }}
              />
              <span>{opt.shortLabel}</span>
            </button>
          )
        })}
      </div>

      <div className="w-full max-w-md space-y-5">
        {/* Engineer Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-primary text-primary-foreground shadow-sm">
            <Terminal className="size-5" />
          </div>
          <div className="mt-3 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            PERSONAL PRODUCTIVITY HUB // MULTI-USER
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Engineer Command Center</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Đồng bộ thời gian thực qua Supabase PostgreSQL &amp; RLS theo từng tài khoản.
          </p>
        </div>

        {!configured && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="size-4 shrink-0" />
              Thiếu cấu hình môi trường Supabase
            </div>
            <p className="leading-relaxed">
              Vui lòng cấu hình <code className="font-mono">VITE_SUPABASE_URL</code> và{' '}
              <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> trong{' '}
              <code className="font-mono">.env.local</code> (hoặc Environment Variables trên Vercel).
            </p>
          </div>
        )}

        <Card className="border-border/90 shadow-lg">
          <CardHeader className="pb-4 space-y-3">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => switchMode('login')}
                data-testid="auth-tab-login"
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
                  mode === 'login'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LogIn className="size-3.5" />
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                data-testid="auth-tab-register"
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
                  mode === 'register'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <UserPlus className="size-3.5" />
                Đăng ký mới
              </button>
            </div>

            <div>
              <CardTitle className="text-base">
                {mode === 'login' ? 'Đăng nhập vào Workspace' : 'Tạo tài khoản mới'}
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                {mode === 'login'
                  ? 'Chỉ cần username và mật khẩu — không cần email cá nhân.'
                  : 'Mỗi tài khoản có không gian dữ liệu riêng được bảo vệ bằng RLS.'}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="auth-username" className="font-mono text-xs uppercase tracking-wider">
                  Username
                </Label>
                <Input
                  id="auth-username"
                  data-testid="auth-username-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="vd: engineer_01"
                  autoComplete="username"
                  autoFocus
                  className="font-mono"
                  disabled={!configured || submitting}
                  required
                />
                <p className="font-mono text-[10px] text-muted-foreground">
                  Chữ cái không dấu, số, dấu gạch dưới (_) • tối thiểu 3 ký tự
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password" className="font-mono text-xs uppercase tracking-wider">
                  Mật khẩu
                </Label>
                <div className="relative">
                  <Input
                    id="auth-password"
                    data-testid="auth-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tối thiểu 6 ký tự"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="pr-9 font-mono"
                    disabled={!configured || submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label
                    htmlFor="auth-confirm-password"
                    className="font-mono text-xs uppercase tracking-wider"
                  >
                    Xác nhận mật khẩu
                  </Label>
                  <Input
                    id="auth-confirm-password"
                    data-testid="auth-confirm-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu"
                    autoComplete="new-password"
                    className="font-mono"
                    disabled={!configured || submitting}
                    required
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  data-testid="auth-error"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <Button
                type="submit"
                data-testid="auth-submit-btn"
                disabled={!configured || submitting}
                className="w-full gap-2"
              >
                <KeyRound className="size-4" />
                {submitting
                  ? 'Đang xác thực...'
                  : mode === 'login'
                    ? 'Đăng nhập'
                    : 'Tạo tài khoản & Bắt đầu'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center font-mono text-[11px] text-muted-foreground">
          Dữ liệu cục bộ trước đây có thể nhập lên tài khoản mới bằng nút{' '}
          <span className="text-foreground">Import Local Data</span> trong Cài đặt.
        </p>
      </div>
    </div>
  )
}
