import * as React from 'react'
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Orbit,
  UserPlus,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth, validatePassword, validateUsername } from './AuthContext'
import { useTheme } from '@/components/layout/ThemeProvider'
import { ThemePickerPopover } from '@/components/layout/ThemePicker'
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
    <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-14 text-foreground">
      {/* Subtle Dual-Accent Atmospheric Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[380px] theme-ambient-glow"
      />

      {/* Top-right Visual 6-Theme Picker */}
      <div className="fixed right-3 top-3 z-40 sm:right-4 sm:top-4">
        <ThemePickerPopover
          value={theme}
          onSelect={setTheme}
          align="right"
          variant="auth"
          testId="auth-theme-switcher"
        />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* Clean Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="relative flex size-12 items-center justify-center rounded-2xl border border-border/80 bg-primary text-primary-foreground shadow-sm">
            <Orbit className="size-6" />
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background"
              style={{ backgroundColor: 'var(--accent-secondary)' }}
            />
          </div>
          <h1 className="font-heading mt-3.5 text-2xl font-semibold tracking-tight sm:text-[1.75rem]">
            Orbit
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Không gian học tập, quản lý lịch trình &amp; tập trung cá nhân.
          </p>
        </div>

        {!configured && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="size-4 shrink-0" />
              Ứng dụng chưa hoàn tất kết nối máy chủ
            </div>
            <p className="leading-relaxed">
              Vui lòng kiểm tra cấu hình môi trường trước khi đăng nhập.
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
                  'inline-flex min-h-[40px] md:min-h-0 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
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
                  'inline-flex min-h-[40px] md:min-h-0 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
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
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản mới'}
              </CardTitle>
              {mode === 'login' && (
                <CardDescription className="mt-1 text-xs">
                  Chỉ cần tên đăng nhập và mật khẩu — không cần email cá nhân.
                </CardDescription>
              )}
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="auth-username" className="text-xs font-medium">
                  Tên đăng nhập
                </Label>
                <Input
                  id="auth-username"
                  data-testid="auth-username-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="vd: ten_cua_ban"
                  autoComplete="username"
                  autoFocus
                  disabled={!configured || submitting}
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  Chữ cái không dấu, số, dấu gạch dưới (_) • tối thiểu 3 ký tự
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="auth-password" className="text-xs font-medium">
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
                    className="pr-9"
                    disabled={!configured || submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-confirm-password" className="text-xs font-medium">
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
      </div>
    </div>
  )
}
