import * as React from 'react'
import {
  Calendar,
  CheckSquare,
  Columns2,
  CornerDownLeft,
  Cpu,
  GraduationCap,
  Inbox,
  Maximize2,
  Palette,
  Plus,
  Search,
  Settings,
  Terminal,
  Timer,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type Course,
  type NavTab,
  type TaskCategory,
  type TaskPriority,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { getTodayKey, getTomorrowKey } from '@/lib/date'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import { cn, createId } from '@/lib/utils'

interface QuickCaptureDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  courses: Course[]
  onNavigate: (tab: NavTab) => void
  onOpenFocusMode: () => void
  onTaskCreated?: (taskId: string) => void
}

export function QuickCaptureDialog({
  open,
  onOpenChange,
  courses,
  onNavigate,
  onOpenFocusMode,
  onTaskCreated,
}: QuickCaptureDialogProps) {
  const { theme } = useTheme()
  const { settings, createTask, patchSettings } = useData()
  const { toast } = useToast()

  const [query, setQuery] = React.useState('')
  const [category, setCategory] = React.useState<TaskCategory>('Học tập')
  const [priority, setPriority] = React.useState<TaskPriority>('P2')
  const [dueDate, setDueDate] = React.useState<string | null>(getTodayKey())
  const [courseId, setCourseId] = React.useState<string>('')
  const [subtaskText, setSubtaskText] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setQuery('')
      setSubtaskText('')
      setDueDate(getTodayKey())
      setCourseId('')
      window.setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  const handleCreateTask = async (keepOpen = false) => {
    const trimmed = query.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    try {
      const subtasks = subtaskText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title) => ({ id: createId(), title, completed: false }))

      const created = await createTask({
        title: trimmed,
        category,
        priority,
        dueDate,
        courseId: courseId || null,
        subtasks,
      })

      toast({
        title: 'Đã lưu nhiệm vụ mới',
        description: `${created.title} (${created.priority} • ${created.category})`,
        variant: 'success',
      })
      onTaskCreated?.(created.id)

      if (keepOpen) {
        setQuery('')
        setSubtaskText('')
        inputRef.current?.focus()
      } else {
        onOpenChange(false)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const commands = React.useMemo(
    () => [
      {
        id: 'nav-dashboard',
        label: 'Đi tới Command Center (HUD & Dock)',
        keywords: 'dashboard command center hud dock scratchpad home',
        icon: Terminal,
        action: () => {
          onNavigate('dashboard')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-todo',
        label: 'Đi tới Nhiệm vụ (To-do List)',
        keywords: 'todo task nhiem vu inbox today',
        icon: CheckSquare,
        action: () => {
          onNavigate('todo')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-pomodoro',
        label: 'Đi tới Pomodoro Timer',
        keywords: 'pomodoro timer focus dong ho',
        icon: Timer,
        action: () => {
          onNavigate('pomodoro')
          onOpenChange(false)
        },
      },
      {
        id: 'open-focus',
        label: 'Mở Focus Mode toàn màn hình',
        keywords: 'focus mode tap trung fullscreen',
        icon: Maximize2,
        action: () => {
          onOpenFocusMode()
          onOpenChange(false)
        },
      },
      {
        id: 'nav-study',
        label: 'Đi tới Study Tracker & Thống kê',
        keywords: 'study tracker mon hoc do an analytics thong ke heatmap streak',
        icon: GraduationCap,
        action: () => {
          onNavigate('study')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-ai',
        label: 'Đi tới AI Workbench (Quota & Prompt Staging)',
        keywords: 'ai workbench quota cooldown token prompt chatgpt gemini claude antigravity',
        icon: Cpu,
        action: () => {
          onNavigate('ai')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-settings',
        label: 'Mở Cài đặt (Export / Import / Seed)',
        keywords: 'settings cai dat export import json seed',
        icon: Settings,
        action: () => {
          onNavigate('settings')
          onOpenChange(false)
        },
      },
      {
        id: 'toggle-layout',
        label:
          settings.layoutMode === 'clean'
            ? 'Chuyển bố cục sang Command Center'
            : 'Chuyển bố cục sang Clean Mode',
        keywords: 'layout mode clean command center bo cuc',
        icon: Columns2,
        action: () => {
          void patchSettings({
            layoutMode: settings.layoutMode === 'clean' ? 'command-center' : 'clean',
          })
          onOpenChange(false)
        },
      },
      {
        id: 'cycle-theme',
        label: `Đổi Theme (hiện tại: ${THEME_OPTIONS.find((t) => t.id === theme)?.label ?? theme})`,
        keywords: 'theme dark light calm nord engineer giao dien sang toi',
        icon: Palette,
        action: () => {
          const idx = THEME_OPTIONS.findIndex((t) => t.id === theme)
          const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length] ?? THEME_OPTIONS[0]
          void patchSettings({ theme: next.id })
          onOpenChange(false)
        },
      },
    ],
    [onNavigate, onOpenChange, onOpenFocusMode, theme, settings.layoutMode, patchSettings],
  )

  const filteredCommands = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return commands
    return commands.filter(
      (cmd) => cmd.label.toLowerCase().includes(q) || cmd.keywords.includes(q),
    )
  }, [commands, query])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 sm:max-w-xl overflow-hidden" hideClose>
        <DialogTitle className="sr-only">Quick Capture & Command Palette</DialogTitle>
        <DialogDescription className="sr-only">
          Tạo nhanh nhiệm vụ mới hoặc chạy lệnh điều hướng bằng bàn phím.
        </DialogDescription>

        {/* Top Input */}
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void handleCreateTask(e.shiftKey)
              }
            }}
            placeholder="Nhập tiêu đề task mới để lưu nhanh, hoặc tìm lệnh..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        {/* Quick Capture Properties */}
        <div className="space-y-3 bg-muted/20 px-4 py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-muted-foreground">Danh mục:</span>
            {TASK_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer',
                  category === c
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-muted-foreground">Ưu tiên:</span>
            {TASK_PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-xs font-medium transition-colors cursor-pointer',
                  priority === p
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {p}
              </button>
            ))}

            <Separator orientation="vertical" className="mx-1 h-4 hidden sm:block" />

            <button
              type="button"
              onClick={() => setDueDate(getTodayKey())}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer',
                dueDate === getTodayKey()
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              <Calendar className="size-3" />
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setDueDate(getTomorrowKey())}
              className={cn(
                'rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer',
                dueDate === getTomorrowKey()
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              Ngày mai
            </button>
            <button
              type="button"
              onClick={() => setDueDate(null)}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors cursor-pointer',
                dueDate === null
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              <Inbox className="size-3" />
              Inbox
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={subtaskText}
              onChange={(e) => setSubtaskText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleCreateTask(e.shiftKey)
                }
              }}
              placeholder="Subtasks (tùy chọn, ngăn bởi dấu phẩy)"
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
            />

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={dueDate ?? ''}
                onChange={(e) => setDueDate(e.target.value || null)}
                aria-label="Chọn ngày deadline"
                className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
              {courses.length > 0 && (
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  aria-label="Chọn môn học"
                  className="h-8 max-w-[140px] rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
                >
                  <option value="">Môn học...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-muted-foreground">
              Nhấn <kbd className="rounded border border-border px-1 font-mono">Enter</kbd> để tạo
              ngay • <kbd className="rounded border border-border px-1 font-mono">Shift+Enter</kbd>{' '}
              tạo liên tiếp
            </span>
            <Button
              type="button"
              size="sm"
              disabled={!query.trim() || submitting}
              onClick={() => void handleCreateTask(false)}
              className="h-7 gap-1 px-3 text-xs"
            >
              <Plus className="size-3.5" />
              Tạo Task
              <CornerDownLeft className="size-3 opacity-70" />
            </Button>
          </div>
        </div>

        {/* Command Palette List */}
        {filteredCommands.length > 0 && (
          <div className="border-t border-border p-2">
            <div className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
              Điều hướng & Lệnh nhanh
            </div>
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {filteredCommands.map((cmd) => {
                const Icon = cmd.icon
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={cmd.action}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-foreground/90 transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
                  >
                    <Icon className="size-4 text-muted-foreground shrink-0" />
                    <span className="truncate">{cmd.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
