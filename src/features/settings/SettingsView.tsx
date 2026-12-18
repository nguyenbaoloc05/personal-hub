import * as React from 'react'
import {
  Bell,
  Bot,
  Camera,
  Columns2,
  Database,
  Download,
  Eye,
  EyeOff,
  Flame,
  HardDriveUpload,
  KeyRound,
  Keyboard,
  LayoutGrid,
  LogOut,
  Palette,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useAuth, validatePassword } from '@/features/auth/AuthContext'
import { UserAvatar } from '@/features/auth/UserAvatar'
import { AvatarPickerDialog } from '@/features/auth/AvatarPickerDialog'
import { useTheme } from '@/components/layout/ThemeProvider'
import { ThemePickerGrid } from '@/components/layout/ThemePicker'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { parseAndValidateBackup, type ParsedBackup } from '@/db/backup'
import { getDefaultHubName, MAX_HUB_NAME_LENGTH } from '@/lib/hubName'
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_KEY_URL,
  getStoredUserGeminiKey,
  getStoredUserGeminiModel,
  maskApiKeyPreview,
  setStoredUserGeminiKey,
  setStoredUserGeminiModel,
} from '@/features/agent/agentUtils'
import { readLocalDexieSummary, type LocalDexieSummary } from '@/lib/supabaseRepository'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { playChime, unlockAudio } from '@/lib/sound'

interface SettingsViewProps {
  taskCount: number
  courseCount: number
  sessionCount: number
  timeBlockCount: number
  scratchpadCount: number
  aiToolCount: number
}

export function SettingsView({
  taskCount,
  courseCount,
  sessionCount,
  timeBlockCount,
  scratchpadCount,
  aiToolCount,
}: SettingsViewProps) {
  const { username, avatarUrl, hubName, displayHubName, updateHubName, updatePassword, signOut } =
    useAuth()
  const { theme } = useTheme()
  const [avatarDialogOpen, setAvatarDialogOpen] = React.useState(false)
  const defaultHubName = React.useMemo(() => getDefaultHubName(username), [username])
  const [hubNameInput, setHubNameInput] = React.useState(hubName ?? '')
  const [hubNameSaving, setHubNameSaving] = React.useState(false)
  const [hubNameError, setHubNameError] = React.useState<string | null>(null)
  const [savedGeminiKey, setSavedGeminiKey] = React.useState(() => getStoredUserGeminiKey())
  const [geminiKeyInput, setGeminiKeyInput] = React.useState(() => getStoredUserGeminiKey())
  const [geminiModelInput, setGeminiModelInput] = React.useState(() => getStoredUserGeminiModel())
  const [showGeminiKey, setShowGeminiKey] = React.useState(false)
  const {
    settings,
    patchSettings,
    exportJsonBackup,
    importJsonBackup,
    importLocalDexieData,
    seedSampleData,
    clearAllData,
    refreshData,
  } = useData()
  const { toast } = useToast()

  const [goalInput, setGoalInput] = React.useState(String(settings.dailyFocusGoalMinutes))
  const [newPassword, setNewPassword] = React.useState('')
  const [confirmPassword, setConfirmPassword] = React.useState('')
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [passwordSaving, setPasswordSaving] = React.useState(false)

  const [localSummary, setLocalSummary] = React.useState<LocalDexieSummary | null>(null)
  const [importLocalConfirmOpen, setImportLocalConfirmOpen] = React.useState(false)

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [pendingBackup, setPendingBackup] = React.useState<{
    fileName: string
    parsed: ParsedBackup
  } | null>(null)
  const [importMode, setImportMode] = React.useState<'merge' | 'replace'>('merge')
  const [clearDialogOpen, setClearDialogOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    setGoalInput(String(settings.dailyFocusGoalMinutes))
  }, [settings.dailyFocusGoalMinutes])

  React.useEffect(() => {
    setHubNameInput(hubName ?? '')
  }, [hubName])

  const handleSaveHubName = async (e: React.FormEvent) => {
    e.preventDefault()
    setHubNameError(null)
    setHubNameSaving(true)
    try {
      const trimmed = hubNameInput.trim()
      const nextValue = !trimmed || trimmed === defaultHubName ? null : trimmed
      const res = await updateHubName(nextValue)
      if (res.error) {
        setHubNameError(res.error)
      } else {
        setHubNameInput(nextValue ?? '')
        toast({
          title: nextValue ? `Đã lưu tên Hub: "${nextValue}"` : `Đã đặt về mặc định (${defaultHubName})`,
          variant: 'success',
        })
      }
    } finally {
      setHubNameSaving(false)
    }
  }

  const handleResetHubName = async () => {
    setHubNameError(null)
    setHubNameSaving(true)
    try {
      const res = await updateHubName(null)
      if (res.error) {
        setHubNameError(res.error)
      } else {
        setHubNameInput('')
        toast({
          title: `Đã đặt lại tên Hub về mặc định (${defaultHubName})`,
          variant: 'success',
        })
      }
    } finally {
      setHubNameSaving(false)
    }
  }

  const handleSavePersonalGeminiKey = (e: React.FormEvent) => {
    e.preventDefault()
    const saved = setStoredUserGeminiKey(geminiKeyInput)
    const savedModel = setStoredUserGeminiModel(geminiModelInput || DEFAULT_GEMINI_MODEL)
    setSavedGeminiKey(saved)
    setGeminiKeyInput(saved)
    setGeminiModelInput(savedModel)
    toast({
      title: saved
        ? `Đã lưu Gemini Key & Model (${savedModel})`
        : 'Đã xóa Gemini API Key cá nhân',
      description: saved
        ? 'Hub Agent đã sẵn sàng dùng key và model lưu trên máy này.'
        : 'Bạn cần nhập lại API Key miễn phí để dùng Hub Agent.',
      variant: 'success',
    })
  }

  const handleClearPersonalGeminiKey = () => {
    setStoredUserGeminiKey('')
    setSavedGeminiKey('')
    setGeminiKeyInput('')
    toast({
      title: 'Đã gỡ Gemini API Key cá nhân',
      description: 'Key đã được xóa khỏi trình duyệt máy này.',
    })
  }

  React.useEffect(() => {
    void readLocalDexieSummary().then(setLocalSummary)
  }, [])

  const applyDailyGoal = async (mins: number) => {
    const clamped = Math.min(480, Math.max(10, Math.round(mins)))
    setGoalInput(String(clamped))
    await patchSettings({ dailyFocusGoalMinutes: clamped })
    toast({
      title: `Đã cập nhật Daily Minimum Goal: ${clamped} phút/ngày`,
      variant: 'success',
    })
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError(null)
    const err = validatePassword(newPassword)
    if (err) {
      setPasswordError(err)
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu xác nhận không khớp.')
      return
    }

    setPasswordSaving(true)
    try {
      const res = await updatePassword(newPassword)
      if (res.error) {
        setPasswordError(res.error)
      } else {
        setNewPassword('')
        setConfirmPassword('')
        toast({
          title: 'Đã đổi mật khẩu thành công',
          variant: 'success',
        })
      }
    } finally {
      setPasswordSaving(false)
    }
  }

  const handleExport = () => {
    exportJsonBackup()
    toast({
      title: 'Đã xuất file JSON thành công',
      description: 'Toàn bộ dữ liệu tài khoản đã được tải về máy.',
      variant: 'success',
    })
  }

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseAndValidateBackup(text)
      setImportMode('merge')
      setPendingBackup({ fileName: file.name, parsed })
    } catch (err) {
      toast({
        title: 'File JSON không hợp lệ',
        description: err instanceof Error ? err.message : 'Không thể đọc cấu trúc sao lưu.',
        variant: 'error',
      })
    }
  }

  const handleConfirmImport = async () => {
    if (!pendingBackup) return
    setBusy(true)
    try {
      const result = await importJsonBackup(pendingBackup.parsed, importMode)
      toast({
        title:
          importMode === 'replace'
            ? 'Đã ghi đè dữ liệu tài khoản'
            : 'Đã gộp dữ liệu vào tài khoản',
        description: `${result.tasks} tasks, ${result.courses} môn học, ${result.sessions} phiên Pomodoro, ${result.timeBlocks} time-blocks, ${result.scratchpadNotes} ghi chú.`,
        variant: 'success',
      })
      setPendingBackup(null)
    } catch (err) {
      toast({
        title: 'Nhập dữ liệu thất bại',
        description: err instanceof Error ? err.message : 'Có lỗi xảy ra khi lưu dữ liệu.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleImportLocalDexie = async () => {
    setBusy(true)
    try {
      const res = await importLocalDexieData()
      toast({
        title: 'Đã đồng bộ dữ liệu cũ vào tài khoản',
        description: `Đã chuyển ${res.tasks} tasks, ${res.courses} môn học, ${res.sessions} phiên, ${res.timeBlocks} time-blocks, ${res.scratchpadNotes} ghi chú và ${res.aiTools} công cụ AI.`,
        variant: 'success',
      })
      setImportLocalConfirmOpen(false)
    } catch (err) {
      toast({
        title: 'Nhập dữ liệu cũ thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleSeed = async () => {
    setBusy(true)
    try {
      const res = await seedSampleData()
      toast({
        title: 'Đã nạp dữ liệu mẫu lên tài khoản',
        description: `Thêm ${res.coursesAdded} môn học, ${res.tasksAdded} tasks, ${res.sessionsAdded} phiên Pomodoro, ${res.timeBlocksAdded} time-blocks và ${res.notesAdded} ghi chú.`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Nạp dữ liệu mẫu thất bại',
        description: err instanceof Error ? err.message : 'Kiểm tra kết nối mạng và thử lại.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleClearAll = async () => {
    setBusy(true)
    try {
      await clearAllData()
      toast({
        title: 'Đã xóa toàn bộ dữ liệu tài khoản',
        description: 'Tất cả bản ghi của tài khoản hiện tại đã được làm sạch.',
      })
      setClearDialogOpen(false)
    } catch (err) {
      toast({
        title: 'Xóa dữ liệu thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Cài đặt, Tài khoản &amp; Dữ liệu
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Quản lý tài khoản, giao diện, mục tiêu tập trung và sao lưu dữ liệu cá nhân.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void refreshData()}
          className="gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="size-3.5" />
          Đồng bộ lại
        </Button>
      </div>

      {/* Account Settings */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <User className="size-4 text-muted-foreground" />
              <CardTitle>Tài khoản</CardTitle>
            </div>
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-500/35 bg-emerald-500/10 font-mono text-[11px] text-emerald-600 dark:text-emerald-400"
            >
              <ShieldCheck className="size-3" />
              Riêng tư • @{username ?? 'user'}
            </Badge>
          </div>
          <CardDescription>
            Dữ liệu cá nhân của bạn được bảo mật và đồng bộ tự động giữa các thiết bị.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Flat Avatar Profile Row (no nested card border) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <UserAvatar username={username} avatarUrl={avatarUrl} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-mono text-sm font-semibold text-foreground">
                  @{username ?? 'user'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {avatarUrl
                    ? 'Đang sử dụng ảnh đại diện tùy chỉnh'
                    : 'Đang dùng avatar mặc định theo chữ cái đầu'}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAvatarDialogOpen(true)}
              data-testid="settings-change-avatar-btn"
              className="gap-1.5 text-xs shrink-0"
            >
              <Camera className="size-3.5" />
              Đổi Avatar
            </Button>
          </div>

          <Separator />

          {/* Workspace Brand / Hub Name */}
          <form onSubmit={(e) => void handleSaveHubName(e)} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Pencil className="size-3.5 text-muted-foreground" />
                <span>Tên không gian làm việc (Hub Name)</span>
              </div>
              <Badge
                variant="secondary"
                className="max-w-[220px] truncate font-mono text-[11px]"
                title={displayHubName}
              >
                {displayHubName}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Hiển thị ở góc trên bên trái Sidebar và tiêu đề tab trình duyệt. Để trống để tự động
              dùng <span className="font-mono text-foreground">{defaultHubName}</span>.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                id="settings-hub-name"
                data-testid="settings-hub-name-input"
                type="text"
                value={hubNameInput}
                onChange={(e) => setHubNameInput(e.target.value)}
                maxLength={MAX_HUB_NAME_LENGTH}
                placeholder={defaultHubName}
                className="h-8 flex-1 text-xs"
              />
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={hubNameSaving}
                  data-testid="settings-save-hub-name-btn"
                  className="h-8 text-xs"
                >
                  {hubNameSaving ? 'Đang lưu...' : 'Lưu tên Hub'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={hubNameSaving || (!hubName && !hubNameInput.trim())}
                  onClick={() => void handleResetHubName()}
                  data-testid="settings-reset-hub-name-btn"
                  title={`Đặt lại về ${defaultHubName}`}
                  className="h-8 gap-1.5 text-xs"
                >
                  <RotateCcw className="size-3" />
                  Đặt lại mặc định
                </Button>
              </div>
            </div>
            {hubNameError && <p className="text-xs text-destructive">{hubNameError}</p>}
          </form>

          <Separator />

          {/* BYOK Personal Gemini API Key (localStorage only) */}
          <form onSubmit={handleSavePersonalGeminiKey} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
                <Bot className="size-3.5 text-primary" />
                <span>Gemini API Key cá nhân (BYOK — miễn phí)</span>
              </div>
              <Badge
                variant={savedGeminiKey ? 'default' : 'secondary'}
                className="font-mono text-[10px]"
              >
                {savedGeminiKey
                  ? `Đã kích hoạt • ${maskApiKeyPreview(savedGeminiKey)}`
                  : 'Chưa gắn API Key'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Mỗi người dùng tự gắn Gemini API Key miễn phí từ{' '}
              <a
                href={GEMINI_API_KEY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary underline underline-offset-2"
              >
                Google AI Studio
              </a>{' '}
              để kích hoạt <span className="font-medium text-foreground">Hub Agent</span>
              <span className="hidden md:inline">
                {' '}
                (
                <kbd className="rounded border border-border px-1 font-mono text-[10px]">Alt+A</kbd>
                )
              </span>
              . Key &amp; model chỉ lưu cục bộ trên trình duyệt máy bạn, không cần thẻ ngân hàng và
              dùng hạn mức riêng.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
              <div className="relative sm:col-span-6">
                <Input
                  id="settings-gemini-key"
                  data-testid="settings-gemini-key-input"
                  type={showGeminiKey ? 'text' : 'password'}
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="Dán mã AIza... từ Google AI Studio"
                  autoComplete="off"
                  className="h-10 md:h-8 pr-9 font-mono text-base md:text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((prev) => !prev)}
                  aria-label={showGeminiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {showGeminiKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
              <div className="sm:col-span-3">
                <Input
                  id="settings-gemini-model"
                  data-testid="settings-gemini-model-input"
                  type="text"
                  value={geminiModelInput}
                  onChange={(e) => setGeminiModelInput(e.target.value)}
                  placeholder={DEFAULT_GEMINI_MODEL}
                  autoComplete="off"
                  aria-label="Model Gemini"
                  className="h-10 md:h-8 font-mono text-base md:text-xs"
                />
              </div>
              <div className="flex items-center gap-2 sm:col-span-3 sm:justify-end">
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  data-testid="settings-save-gemini-key-btn"
                  className="h-10 md:h-8 flex-1 sm:flex-none text-xs"
                >
                  Lưu
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!savedGeminiKey && !geminiKeyInput.trim()}
                  onClick={handleClearPersonalGeminiKey}
                  data-testid="settings-clear-gemini-key-btn"
                  className="h-10 md:h-8 flex-1 sm:flex-none text-xs"
                >
                  Xóa Key
                </Button>
              </div>
            </div>
          </form>

          <Separator />

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="text-xs font-medium text-foreground flex items-center gap-1.5">
              <KeyRound className="size-3.5 text-muted-foreground" />
              Đổi mật khẩu
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="settings-new-pass" className="text-xs">
                  Mật khẩu mới
                </Label>
                <Input
                  id="settings-new-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="settings-confirm-pass" className="text-xs">
                  Xác nhận mật khẩu mới
                </Label>
                <Input
                  id="settings-confirm-pass"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
            {passwordError && <p className="text-xs text-destructive">{passwordError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={passwordSaving || !newPassword}
                className="h-8 text-xs"
              >
                {passwordSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void signOut()}
                data-testid="settings-signout-btn"
                className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
              >
                <LogOut className="size-3.5" />
                Đăng xuất (@{username ?? 'user'})
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Appearance, Layout Mode, Audio & Daily Goal */}
      <Card>
        <CardHeader>
          <CardTitle>Giao diện, Bố cục &amp; Mục tiêu</CardTitle>
          <CardDescription>
            Tùy chỉnh Theme và chế độ hiển thị riêng cho tài khoản @{username ?? 'user'}, tự động
            đồng bộ giữa các thiết bị.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Visual 6-Theme Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Palette className="size-4 text-primary" />
                <span>Theme giao diện (6 chủ đề)</span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Live Preview
              </span>
            </div>
            <ThemePickerGrid
              value={theme}
              onSelect={(nextTheme) => void patchSettings({ theme: nextTheme })}
              columns={3}
              testIdPrefix="settings-theme"
            />
          </div>

          <Separator />

          {/* 2-Layout Mode Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-medium">
              <LayoutGrid className="size-4 text-muted-foreground" />
              <span>Chế độ bố cục Dashboard</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void patchSettings({ layoutMode: 'clean' })}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                  settings.layoutMode === 'clean'
                    ? 'border-primary bg-primary/8 ring-1 ring-primary/40'
                    : 'border-border bg-background/60 hover:border-foreground/30',
                )}
              >
                <Columns2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <div className="text-xs font-semibold">Clean Mode</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    Chỉ hiển thị Now HUD + To-do List + Pomodoro thoáng mắt; Study, Telemetry, AI
                    và Scratchpad tách thành các tab gọn gàng.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void patchSettings({ layoutMode: 'command-center' })}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer',
                  settings.layoutMode === 'command-center'
                    ? 'border-primary bg-primary/8 ring-1 ring-primary/40'
                    : 'border-border bg-background/60 hover:border-foreground/30',
                )}
              >
                <LayoutGrid className="mt-0.5 size-4 shrink-0 text-[var(--accent-secondary)]" />
                <div>
                  <div className="text-xs font-semibold">Command Center</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    Hiển thị đầy đủ các panel (Now HUD, Quick Launch Dock, Pomodoro, Heatmap 12
                    tuần, Tasks ưu tiên &amp; Scratchpad) trên cùng Dashboard.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Sparkles className="size-4 text-primary" />
              <div>
                <p className="text-sm font-medium">Hiển thị Dynamic Island</p>
                <p className="text-xs text-muted-foreground">
                  Viên thuốc Live Activities nổi ở giữa trên cùng cho Pomodoro, Focus Audio, sự kiện
                  Lịch sắp tới và thông báo động.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {settings.dynamicIslandEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="test-dynamic-island-alert-btn"
                  onClick={() => {
                    emitDynamicIslandAlert({
                      kind: 'agent',
                      title: 'Dynamic Island đang hoạt động',
                      subtitle: 'Bấm vào viên thuốc phía trên để mở bảng điều khiển nhanh.',
                    })
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  Thử thông báo
                </Button>
              )}
              <Switch
                checked={settings.dynamicIslandEnabled}
                onCheckedChange={(checked) => void patchSettings({ dynamicIslandEnabled: checked })}
                data-testid="dynamic-island-toggle"
                aria-label="Hiển thị Dynamic Island"
              />
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Bell className="size-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Chuông báo hết giờ Pomodoro</p>
                <p className="text-xs text-muted-foreground">
                  Tạo âm chuông nhẹ bằng Web Audio API, hoạt động offline.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  unlockAudio()
                  playChime('focus-complete')
                }}
                className="h-7 px-2.5 text-xs"
              >
                Nghe thử
              </Button>
              <Switch
                checked={settings.soundEnabled}
                onCheckedChange={(checked) => void patchSettings({ soundEnabled: checked })}
                aria-label="Bật tắt âm thanh Pomodoro"
              />
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Flame className="mt-0.5 size-4 shrink-0 text-amber-500" />
              <div>
                <p className="text-sm font-medium">Mục tiêu Daily Minimum Streak (phút/ngày)</p>
                <p className="text-xs text-muted-foreground">
                  Ngưỡng phút tập trung tối thiểu mỗi ngày để tính chuỗi streak và mức đậm nhất trên
                  Heatmap 12 tuần.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {[30, 45, 60, 90, 120].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={settings.dailyFocusGoalMinutes === preset ? 'default' : 'outline'}
                  onClick={() => void applyDailyGoal(preset)}
                  className="h-7 px-2 font-mono text-xs"
                >
                  {preset}m
                </Button>
              ))}
              <Input
                type="number"
                min={10}
                max={480}
                value={goalInput}
                data-testid="daily-goal-input"
                onChange={(e) => setGoalInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number(goalInput)
                  if (Number.isFinite(parsed) && parsed !== settings.dailyFocusGoalMinutes) {
                    void applyDailyGoal(parsed)
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const parsed = Number(goalInput)
                    if (Number.isFinite(parsed)) void applyDailyGoal(parsed)
                  }
                }}
                aria-label="Mục tiêu phút tập trung mỗi ngày"
                className="h-7 w-16 font-mono text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Management: Import Local Data / Export / Import JSON / Seed / Clear */}
      <Card>
        <CardHeader>
          <CardTitle>Sao lưu &amp; Dữ liệu</CardTitle>
          <CardDescription>
            Hiện có <strong className="text-foreground font-mono tabular-nums">{taskCount}</strong>{' '}
            tasks, <strong className="text-foreground font-mono tabular-nums">{courseCount}</strong>{' '}
            môn học,{' '}
            <strong className="text-foreground font-mono tabular-nums">{sessionCount}</strong> phiên
            Pomodoro,{' '}
            <strong className="text-foreground font-mono tabular-nums">{timeBlockCount}</strong>{' '}
            time-blocks,{' '}
            <strong className="text-foreground font-mono tabular-nums">{scratchpadCount}</strong>{' '}
            ghi chú Scratchpad và{' '}
            <strong className="text-foreground font-mono tabular-nums">{aiToolCount}</strong> công cụ
            AI.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Import Local IndexedDB (Dexie) — flat surface highlight */}
          <div className="flex flex-col gap-3 rounded-lg bg-primary/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <HardDriveUpload className="size-4 text-primary" />
                <p className="text-sm font-medium">Nhập dữ liệu cũ từ trình duyệt này</p>
              </div>
              <p className="text-xs text-muted-foreground">
                {localSummary && localSummary.total > 0
                  ? `Phát hiện ${localSummary.tasks} tasks, ${localSummary.courses} môn học, ${localSummary.sessions} phiên Pomodoro, ${localSummary.timeBlocks} time-blocks, ${localSummary.scratchpadNotes} ghi chú được lưu trước đây trên trình duyệt này.`
                  : 'Chuyển dữ liệu từng lưu ngoại tuyến trên trình duyệt này vào tài khoản hiện tại.'}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="default"
              disabled={busy || (localSummary !== null && localSummary.total === 0)}
              onClick={() => setImportLocalConfirmOpen(true)}
              data-testid="import-local-data-btn"
              className="gap-1.5 self-start shrink-0 sm:self-auto"
            >
              <HardDriveUpload className="size-3.5" />
              Nhập dữ liệu cũ
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={busy}
              className="h-auto justify-start gap-3 p-3.5 text-left"
            >
              <Download className="size-4 shrink-0 text-emerald-500" />
              <div>
                <div className="text-sm font-medium">Export JSON</div>
                <div className="text-xs font-normal text-muted-foreground">
                  Tải toàn bộ dữ liệu tài khoản về máy
                </div>
              </div>
            </Button>

            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="h-auto justify-start gap-3 p-3.5 text-left"
            >
              <Upload className="size-4 shrink-0 text-sky-500" />
              <div>
                <div className="text-sm font-medium">Import JSON</div>
                <div className="text-xs font-normal text-muted-foreground">
                  Khôi phục từ file sao lưu (Gộp hoặc Ghi đè)
                </div>
              </div>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelected}
              className="hidden"
            />
          </div>

          <Separator />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">Dữ liệu mẫu (Seed data)</p>
              <p className="text-xs text-muted-foreground">
                Nạp nhanh môn học, đồ án, tasks, time-blocks và lịch sử Pomodoro 12 tuần cho tài
                khoản này.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleSeed()}
              disabled={busy}
              className="gap-1.5 self-start sm:self-auto"
            >
              <Database className="size-3.5" />
              Nạp dữ liệu mẫu
            </Button>
          </div>

          <Separator />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-destructive">Xóa toàn bộ dữ liệu tài khoản</p>
              <p className="text-xs text-muted-foreground">
                Xóa sạch tasks, môn học, time-blocks, scratchpad và lịch sử Pomodoro của tài khoản
                hiện tại.
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setClearDialogOpen(true)}
              disabled={busy}
              className="gap-1.5 self-start sm:self-auto"
            >
              <Trash2 className="size-3.5" />
              Xóa tất cả
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Keyboard Shortcuts Reference */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Keyboard className="size-4 text-muted-foreground" />
            Phím tắt nhanh
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            {[
              { key: 'Ctrl + K', desc: 'Quick Capture (!p1 #doan @mai) & Tìm kiếm toàn cục' },
              { key: 'Alt + A', desc: 'Mở / đóng trợ lý Hub AI Agent mọi lúc' },
              { key: 'Alt + 1..9', desc: 'Mở nhanh tối đa 9 link đầu trong Work Zone' },
              { key: 'Space / F / Esc', desc: 'Chạy-dừng Pomodoro & bật/thoát Focus Mode' },
              { key: 'Ctrl + Enter', desc: 'Tạo ghi chú mới ngay trong Quick Scratchpad' },
              { key: '?', desc: 'Mở bảng tổng hợp phím tắt nhanh' },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2"
              >
                <span className="text-muted-foreground">{item.desc}</span>
                <kbd className="shrink-0 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium">
                  {item.key}
                </kbd>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Confirm Import Local Dexie Data */}
      <AlertDialog open={importLocalConfirmOpen} onOpenChange={setImportLocalConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Nhập dữ liệu cũ vào tài khoản @{username}?</AlertDialogTitle>
            <AlertDialogDescription>
              Hệ thống sẽ đọc toàn bộ tasks, môn học, lịch sử Pomodoro, time-blocks, ghi chú
              Scratchpad và công cụ AI được lưu trước đây trên trình duyệt này và gộp vào tài khoản
              của bạn. Dữ liệu hiện có sẽ không bị xóa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleImportLocalDexie()}>
              Xác nhận Import
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import JSON Confirmation Dialog */}
      <AlertDialog
        open={pendingBackup !== null}
        onOpenChange={(open) => {
          if (!open) setPendingBackup(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xác nhận Import dữ liệu JSON</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm text-muted-foreground">
                <p>
                  File <strong className="text-foreground">{pendingBackup?.fileName}</strong> chứa{' '}
                  <strong className="text-foreground">{pendingBackup?.parsed.tasks.length}</strong>{' '}
                  tasks,{' '}
                  <strong className="text-foreground">
                    {pendingBackup?.parsed.courses.length}
                  </strong>{' '}
                  môn học/đồ án và{' '}
                  <strong className="text-foreground">
                    {pendingBackup?.parsed.pomodoroSessions.length}
                  </strong>{' '}
                  phiên Pomodoro.
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setImportMode('merge')}
                    className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                      importMode === 'merge'
                        ? 'border-primary bg-primary/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground'
                    }`}
                  >
                    <div className="text-xs font-semibold">Gộp (Merge)</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      Giữ dữ liệu cũ, thêm hoặc cập nhật bản ghi trùng ID.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportMode('replace')}
                    className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                      importMode === 'replace'
                        ? 'border-destructive bg-destructive/10 text-foreground'
                        : 'border-border bg-background text-muted-foreground'
                    }`}
                  >
                    <div className="text-xs font-semibold">Ghi đè (Replace)</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      Xóa sạch dữ liệu cũ của tài khoản rồi nạp lại từ file.
                    </div>
                  </button>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmImport()}
              className={
                importMode === 'replace'
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : undefined
              }
            >
              {importMode === 'replace' ? 'Ghi đè toàn bộ' : 'Gộp dữ liệu'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Avatar Picker Dialog */}
      <AvatarPickerDialog open={avatarDialogOpen} onOpenChange={setAvatarDialogOpen} />

      {/* Clear All Data Confirmation */}
      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa toàn bộ dữ liệu của @{username}?</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này không thể hoàn tác. Bạn nên bấm Export JSON trước nếu muốn giữ bản sao
              lưu.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleClearAll()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Xác nhận xóa sạch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
