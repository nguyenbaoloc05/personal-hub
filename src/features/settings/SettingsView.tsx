import * as React from 'react'
import {
  Bell,
  Database,
  Download,
  Keyboard,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
import { useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import {
  clearAllUserData,
  exportDataAsJsonFile,
  importBackupData,
  parseAndValidateBackup,
  type ParsedBackup,
} from '@/db/backup'
import { seedSampleData } from '@/db/seed'
import { playChime, unlockAudio } from '@/lib/sound'

interface SettingsViewProps {
  taskCount: number
  courseCount: number
  sessionCount: number
}

export function SettingsView({ taskCount, courseCount, sessionCount }: SettingsViewProps) {
  const { theme, settings, setTheme, patchSettings } = useTheme()
  const { toast } = useToast()

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [pendingBackup, setPendingBackup] = React.useState<{
    fileName: string
    parsed: ParsedBackup
  } | null>(null)
  const [importMode, setImportMode] = React.useState<'merge' | 'replace'>('merge')
  const [clearDialogOpen, setClearDialogOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const handleExport = async () => {
    setBusy(true)
    try {
      await exportDataAsJsonFile()
      toast({
        title: 'Đã xuất file JSON thành công',
        description: 'Toàn bộ tasks, môn học, lịch sử Pomodoro và cài đặt đã được sao lưu.',
        variant: 'success',
      })
    } catch {
      toast({
        title: 'Xuất dữ liệu thất bại',
        description: 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setBusy(false)
    }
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
      const result = await importBackupData(pendingBackup.parsed, importMode)
      toast({
        title:
          importMode === 'replace'
            ? 'Đã ghi đè dữ liệu từ file JSON'
            : 'Đã gộp dữ liệu từ file JSON',
        description: `${result.tasks} tasks, ${result.courses} môn học/đồ án, ${result.sessions} phiên Pomodoro.`,
        variant: 'success',
      })
      setPendingBackup(null)
    } catch {
      toast({
        title: 'Nhập dữ liệu thất bại',
        description: 'Có lỗi xảy ra khi ghi vào IndexedDB.',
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
        title: 'Đã nạp dữ liệu mẫu',
        description: `Thêm ${res.coursesAdded} môn học/đồ án, ${res.tasksAdded} tasks và ${res.sessionsAdded} phiên Pomodoro.`,
        variant: 'success',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleClearAll = async () => {
    setBusy(true)
    try {
      await clearAllUserData()
      toast({
        title: 'Đã xóa toàn bộ dữ liệu',
        description: 'IndexedDB đã được đặt về trạng thái trống.',
      })
      setClearDialogOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Cài đặt & Dữ liệu</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Tùy chỉnh giao diện, âm thanh, sao lưu JSON và nạp dữ liệu mẫu (lưu 100% cục bộ trong
          IndexedDB).
        </p>
      </div>

      {/* Appearance & Audio */}
      <Card>
        <CardHeader>
          <CardTitle>Giao diện & Âm thanh</CardTitle>
          <CardDescription>Cài đặt được lưu trực tiếp trong IndexedDB.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {theme === 'dark' ? (
                <Moon className="size-4 text-muted-foreground" />
              ) : (
                <Sun className="size-4 text-amber-500" />
              )}
              <div>
                <p className="text-sm font-medium">Chế độ tối (Dark mode)</p>
                <p className="text-xs text-muted-foreground">
                  Mặc định bật giao diện tối giản bảo vệ mắt.
                </p>
              </div>
            </div>
            <Switch
              checked={theme === 'dark'}
              onCheckedChange={(checked) => void setTheme(checked ? 'dark' : 'light')}
              aria-label="Bật tắt Dark mode"
            />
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
        </CardContent>
      </Card>

      {/* Data Management: Export / Import / Seed / Clear */}
      <Card>
        <CardHeader>
          <CardTitle>Quản lý Dữ liệu (IndexedDB)</CardTitle>
          <CardDescription>
            Hiện có <strong className="text-foreground tabular-nums">{taskCount}</strong> nhiệm vụ,{' '}
            <strong className="text-foreground tabular-nums">{courseCount}</strong> môn học/đồ án và{' '}
            <strong className="text-foreground tabular-nums">{sessionCount}</strong> phiên Pomodoro.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              variant="outline"
              onClick={() => void handleExport()}
              disabled={busy}
              className="h-auto justify-start gap-3 p-3.5 text-left"
            >
              <Download className="size-4 shrink-0 text-emerald-500" />
              <div>
                <div className="text-sm font-medium">Export JSON</div>
                <div className="text-xs font-normal text-muted-foreground">
                  Tải toàn bộ dữ liệu về máy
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
                  Khôi phục (Gộp hoặc Ghi đè)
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
                Nạp nhanh môn học, đồ án, tasks có subtask và lịch sử Pomodoro để trải nghiệm ngay.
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
              <p className="text-sm font-medium text-destructive">Xóa toàn bộ dữ liệu</p>
              <p className="text-xs text-muted-foreground">
                Xóa sạch tasks, môn học/đồ án và lịch sử Pomodoro trong IndexedDB.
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
              { key: 'Ctrl + K', desc: 'Mở Quick Capture & Command Palette' },
              { key: '1 / 2 / 3 / 4', desc: 'Chuyển nhanh Tasks / Pomodoro / Study / Cài đặt' },
              { key: 'Space', desc: 'Bắt đầu / Tạm dừng trong trang Pomodoro & Focus Mode' },
              { key: 'F / Esc', desc: 'Bật hoặc thoát Focus Mode toàn màn hình' },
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

      {/* Import Confirmation Dialog with Merge / Replace selector */}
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
                      Xóa sạch dữ liệu cũ rồi nạp lại hoàn toàn từ file.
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

      {/* Clear All Data Confirmation */}
      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa toàn bộ dữ liệu trong IndexedDB?</AlertDialogTitle>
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
