import * as React from 'react'
import { Check, Columns2, LayoutGrid, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import type { LayoutMode, ThemeMode } from '@/db/types'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface OnboardingModalProps {
  open: boolean
  username: string | null
}

export function OnboardingModal({ open, username }: OnboardingModalProps) {
  const { theme, setTheme } = useTheme()
  const { settings, patchSettings } = useData()
  const { toast } = useToast()

  const [selectedTheme, setSelectedTheme] = React.useState<ThemeMode>(settings.theme || theme)
  const [selectedLayout, setSelectedLayout] = React.useState<LayoutMode>('clean')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setSelectedTheme(settings.theme || theme)
      setSelectedLayout('clean')
    }
  }, [open, settings.theme, theme])

  const handleSelectThemePreview = (next: ThemeMode) => {
    setSelectedTheme(next)
    setTheme(next)
  }

  const handleSkip = async () => {
    if (saving) return
    setSaving(true)
    try {
      await patchSettings({ onboardingCompleted: true })
    } finally {
      setSaving(false)
    }
  }

  const handleComplete = async () => {
    if (saving) return
    setSaving(true)
    try {
      await patchSettings({
        theme: selectedTheme,
        layoutMode: selectedLayout,
        onboardingCompleted: true,
      })
      const themeLabel =
        THEME_OPTIONS.find((t) => t.id === selectedTheme)?.label ?? selectedTheme
      toast({
        title: 'Đã cá nhân hóa không gian làm việc',
        description: `${themeLabel} • ${selectedLayout === 'clean' ? 'Clean Mode' : 'Command Center'}`,
        variant: 'success',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) void handleSkip()
      }}
    >
      <DialogContent
        className="sm:max-w-2xl"
        data-testid="onboarding-modal"
      >
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <Badge variant="outline" className="gap-1 border-primary/40 bg-primary/10 text-primary text-[10px]">
              <Sparkles className="size-3" />
              Thiết lập nhanh · 1 bước
            </Badge>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={() => void handleSkip()}
              data-testid="onboarding-skip-btn"
              className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              Bỏ qua
            </Button>
          </div>
          <DialogTitle className="font-heading text-xl pt-1">
            Chào mừng{username ? `, @${username}` : ''} đến với Personal Hub
          </DialogTitle>
          <DialogDescription>
            Chọn giao diện màu sắc và bố cục bạn thích nhất — bạn luôn có thể đổi lại bất cứ lúc nào trên thanh tiêu đề.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-1">
          {/* 1. Theme Picker (6 cards with 3-color preview swatches) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                1. Chọn Theme yêu thích
              </span>
              <span className="text-[11px] text-muted-foreground">
                Bấm để xem trước tức thì
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {THEME_OPTIONS.map((opt) => {
                const active = selectedTheme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`onboarding-theme-${opt.id}`}
                    onClick={() => handleSelectThemePreview(opt.id)}
                    className={cn(
                      'group relative flex flex-col gap-2 rounded-xl border p-3 text-left transition-all duration-150 cursor-pointer',
                      active
                        ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/35'
                        : 'border-border bg-card/80 hover:border-foreground/20 hover:bg-accent/50',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {opt.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="size-3.5 rounded-full border border-black/15 dark:border-white/20 shadow-2xs"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {active && (
                        <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">{opt.label}</div>
                      <div className="mt-0.5 text-[10.5px] text-muted-foreground line-clamp-1">
                        {opt.vibeTag}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2. Layout Mode Choice */}
          <div className="space-y-2.5">
            <span className="text-xs font-semibold text-foreground">
              2. Chọn chế độ bố cục
            </span>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                data-testid="onboarding-layout-clean"
                onClick={() => setSelectedLayout('clean')}
                className={cn(
                  'flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer',
                  selectedLayout === 'clean'
                    ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/35'
                    : 'border-border bg-card/80 hover:border-foreground/20 hover:bg-accent/50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Columns2 className="size-4 text-primary" />
                    Clean Mode
                  </span>
                  <Badge variant="outline" className="border-primary/35 bg-primary/10 px-1.5 py-0 text-[10px] text-primary">
                    Khuyên dùng
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Tối giản, thoáng mắt: tập trung vào Nhiệm vụ, Pomodoro và Nhịp làm việc; các công cụ khác nằm gọn trên thanh bên.
                </p>
              </button>

              <button
                type="button"
                data-testid="onboarding-layout-command"
                onClick={() => setSelectedLayout('command-center')}
                className={cn(
                  'flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-all duration-150 cursor-pointer',
                  selectedLayout === 'command-center'
                    ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/35'
                    : 'border-border bg-card/80 hover:border-foreground/20 hover:bg-accent/50',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <LayoutGrid className="size-4 text-[var(--accent-secondary)]" />
                    Command Center
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">Đầy đủ</span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Hiển thị trọn bộ bảng điều khiển kỹ sư: Truy cập nhanh, Ghi chú tạm, Heatmap 12 tuần và Pomodoro trên cùng 1 màn hình.
                </p>
              </button>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => void handleSkip()}
          >
            Bỏ qua
          </Button>
          <Button
            type="button"
            disabled={saving}
            onClick={() => void handleComplete()}
            data-testid="onboarding-finish-btn"
            className="gap-1.5"
          >
            <Sparkles className="size-3.5" />
            {saving ? 'Đang lưu...' : 'Bắt đầu sử dụng'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
