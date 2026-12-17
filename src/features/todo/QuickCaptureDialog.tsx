import * as React from 'react'
import {
  Calendar,
  CheckSquare,
  Columns2,
  Copy,
  CornerDownLeft,
  Cpu,
  GraduationCap,
  Inbox,
  Keyboard,
  Maximize2,
  Palette,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Timer,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type Course,
  type NavTab,
  type ScratchpadNote,
  type Task,
  type TaskCategory,
  type TaskPriority,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { formatShortDate, getTodayKey, getTomorrowKey } from '@/lib/date'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import { CATEGORY_META, PRIORITY_META } from './taskUtils'
import { parseQuickTaskInput } from './quickParse'
import { useToast } from '@/components/ui/toast'
import { cn, createId } from '@/lib/utils'

interface QuickCaptureDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tasks: Task[]
  courses: Course[]
  scratchpadNotes: ScratchpadNote[]
  onNavigate: (tab: NavTab) => void
  onOpenFocusMode: () => void
  onStartPomodoroForTask: (task: Task) => void
  onOpenShortcuts: () => void
  onTaskCreated?: (taskId: string) => void
}

interface PaletteEntry {
  id: string
  group: 'Task khớp' | 'Môn học / Đồ án' | 'Scratchpad' | 'Theme' | 'Điều hướng & Lệnh nhanh'
  label: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  swatch?: [string, string, string]
  action: () => void
}

export function QuickCaptureDialog({
  open,
  onOpenChange,
  tasks,
  courses,
  scratchpadNotes,
  onNavigate,
  onOpenFocusMode,
  onStartPomodoroForTask,
  onOpenShortcuts,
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
  const [selectedIndex, setSelectedIndex] = React.useState<number>(-1)

  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setQuery('')
      setSubtaskText('')
      setDueDate(getTodayKey())
      setCourseId('')
      setSelectedIndex(-1)
      window.setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  const parsed = React.useMemo(() => parseQuickTaskInput(query), [query])
  const effectivePriority = parsed.priority ?? priority
  const effectiveCategory = parsed.category ?? category
  const effectiveDueDate = parsed.hasDueDateToken ? parsed.dueDate : dueDate
  const effectiveTitle = parsed.cleanTitle || query.trim()

  const handleCreateTask = async (keepOpen = false) => {
    const trimmed = effectiveTitle.trim()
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
        category: effectiveCategory,
        priority: effectivePriority,
        dueDate: effectiveDueDate,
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
        setSelectedIndex(-1)
        inputRef.current?.focus()
      } else {
        onOpenChange(false)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const staticCommands = React.useMemo<Array<PaletteEntry & { keywords: string }>>(
    () => [
      {
        id: 'nav-dashboard',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Đi tới Tổng quan (HUD & Truy cập nhanh)',
        keywords: 'dashboard command center hud dock scratchpad home tong quan',
        icon: Terminal,
        action: () => {
          onNavigate('dashboard')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-calendar',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Đi tới Lịch (Calendar & Nhắc nhở)',
        keywords: 'calendar lich su kien event reminder nhac nho tuan thang',
        icon: Calendar,
        action: () => {
          onNavigate('calendar')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-todo',
        group: 'Điều hướng & Lệnh nhanh',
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
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Đi tới Pomodoro Timer & Ambient Sound',
        keywords: 'pomodoro timer focus dong ho ambient rain noise',
        icon: Timer,
        action: () => {
          onNavigate('pomodoro')
          onOpenChange(false)
        },
      },
      {
        id: 'open-focus',
        group: 'Điều hướng & Lệnh nhanh',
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
        group: 'Điều hướng & Lệnh nhanh',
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
        group: 'Điều hướng & Lệnh nhanh',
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
        group: 'Điều hướng & Lệnh nhanh',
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
        group: 'Điều hướng & Lệnh nhanh',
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
        id: 'open-shortcuts',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Xem bảng phím tắt & cú pháp nhanh (?)',
        keywords: 'shortcut phim tat keyboard help cheat sheet',
        icon: Keyboard,
        action: () => {
          onOpenChange(false)
          onOpenShortcuts()
        },
      },
    ],
    [
      onNavigate,
      onOpenChange,
      onOpenFocusMode,
      onOpenShortcuts,
      settings.layoutMode,
      patchSettings,
    ],
  )

  const paletteEntries = React.useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase()
    const results: PaletteEntry[] = []

    if (q.length >= 2) {
      // 1. Live Tasks Search
      const matchedTasks = tasks
        .filter(
          (t) =>
            !t.completed &&
            (t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q)),
        )
        .slice(0, 4)

      for (const task of matchedTasks) {
        results.push({
          id: `task-${task.id}`,
          group: 'Task khớp',
          label: task.title,
          hint: `${task.priority} • Chạy Focus`,
          icon: Play,
          action: () => {
            onStartPomodoroForTask(task)
            onOpenChange(false)
          },
        })
      }

      // 2. Live Courses Search
      const matchedCourses = courses
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q),
        )
        .slice(0, 3)

      for (const course of matchedCourses) {
        results.push({
          id: `course-${course.id}`,
          group: 'Môn học / Đồ án',
          label: course.code ? `${course.code} — ${course.name}` : course.name,
          hint: course.deadline ? `Hạn ${formatShortDate(course.deadline)}` : course.type,
          icon: GraduationCap,
          action: () => {
            onNavigate('study')
            onOpenChange(false)
          },
        })
      }

      // 3. Live Scratchpad Search
      const matchedNotes = scratchpadNotes
        .filter((n) => n.content.toLowerCase().includes(q))
        .slice(0, 2)

      for (const note of matchedNotes) {
        const preview = note.content.replace(/\s+/g, ' ').trim().slice(0, 64)
        results.push({
          id: `note-${note.id}`,
          group: 'Scratchpad',
          label: preview,
          hint: 'Copy ghi chú',
          icon: Copy,
          action: () => {
            void navigator.clipboard?.writeText(note.content)
            toast({ title: 'Đã sao chép ghi chú từ Scratchpad', variant: 'success' })
            onOpenChange(false)
          },
        })
      }

      // 4. Direct Theme Switch via Ctrl+K
      const matchedThemes = THEME_OPTIONS.filter(
        (t) =>
          t.label.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.vibeTag.toLowerCase().includes(q) ||
          'theme giao dien mau'.includes(q),
      )

      for (const opt of matchedThemes) {
        results.push({
          id: `theme-${opt.id}`,
          group: 'Theme',
          label: `Đổi giao diện: ${opt.label}`,
          hint: opt.id === theme ? 'Đang dùng' : opt.vibeTag,
          icon: Palette,
          swatch: opt.swatches,
          action: () => {
            void patchSettings({ theme: opt.id })
            toast({ title: `Đã chuyển sang ${opt.label}`, variant: 'success' })
            onOpenChange(false)
          },
        })
      }
    }

    // 5. Filtered Static Commands
    for (const cmd of staticCommands) {
      if (!q || cmd.label.toLowerCase().includes(q) || cmd.keywords.includes(q)) {
        results.push(cmd)
      }
    }

    return results
  }, [
    query,
    tasks,
    courses,
    scratchpadNotes,
    staticCommands,
    theme,
    patchSettings,
    onStartPomodoroForTask,
    onNavigate,
    onOpenChange,
    toast,
  ])

  React.useEffect(() => {
    setSelectedIndex(-1)
  }, [query])

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (paletteEntries.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % paletteEntries.length)
      }
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (paletteEntries.length > 0) {
        setSelectedIndex((prev) =>
          prev <= 0 ? paletteEntries.length - 1 : prev - 1,
        )
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (selectedIndex >= 0 && paletteEntries[selectedIndex]) {
        paletteEntries[selectedIndex].action()
      } else {
        void handleCreateTask(e.shiftKey)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 sm:max-w-xl overflow-hidden" hideClose>
        <DialogTitle className="sr-only">Quick Capture &amp; Command Palette</DialogTitle>
        <DialogDescription className="sr-only">
          Tạo nhanh nhiệm vụ mới với cú pháp !p1 #doan @mai, tìm kiếm toàn cục hoặc chạy lệnh.
        </DialogDescription>

        {/* Top Input */}
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Nhập task (vd: Nộp báo cáo !p1 #doan @mai) hoặc tìm kiếm..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        {/* Live Smart-Parse Preview Strip (only visible when inline syntax detected) */}
        {parsed.tokens.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 bg-primary/[0.06] px-4 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
              <Sparkles className="size-3" />
              Smart Parse:
            </span>
            <span className="truncate font-medium text-foreground max-w-[220px]">
              &ldquo;{effectiveTitle || '...'}&rdquo;
            </span>
            {parsed.priority && (
              <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px]', PRIORITY_META[parsed.priority].badgeClass)}>
                {parsed.priority}
              </Badge>
            )}
            {parsed.category && (
              <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px]', CATEGORY_META[parsed.category].badgeClass)}>
                {parsed.category}
              </Badge>
            )}
            {parsed.hasDueDateToken && (
              <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-mono">
                {parsed.dueDate ? formatShortDate(parsed.dueDate) : 'Inbox'}
              </Badge>
            )}
          </div>
        )}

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
                  effectiveCategory === c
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
                  effectivePriority === p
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
                effectiveDueDate === getTodayKey()
                  ? 'border-primary/50 bg-primary/15 text-primary font-medium'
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
                effectiveDueDate === getTomorrowKey()
                  ? 'border-[var(--accent-secondary)]/50 bg-[color-mix(in_srgb,var(--accent-secondary)_15%,transparent)] text-[var(--accent-secondary)] font-medium'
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
                effectiveDueDate === null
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
                value={effectiveDueDate ?? ''}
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

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-muted-foreground">
              <kbd className="rounded border border-border px-1 font-mono">Enter</kbd> tạo •{' '}
              <kbd className="rounded border border-border px-1 font-mono">↑↓</kbd> chọn lệnh •{' '}
              <span className="font-mono text-[10px]">!p1 #doan @mai</span>
            </span>
            <Button
              type="button"
              size="sm"
              disabled={!effectiveTitle.trim() || submitting}
              onClick={() => void handleCreateTask(false)}
              className="h-7 gap-1 px-3 text-xs"
            >
              <Plus className="size-3.5" />
              Tạo Task
              <CornerDownLeft className="size-3 opacity-70" />
            </Button>
          </div>
        </div>

        {/* Live Search Results & Command Palette */}
        {paletteEntries.length > 0 && (
          <div className="border-t border-border p-2">
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground">
              <span>{query.trim().length >= 2 ? 'Kết quả & Lệnh khớp' : 'Điều hướng & Lệnh nhanh'}</span>
              <span className="font-mono text-[10px] tabular-nums">{paletteEntries.length}</span>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-0.5">
              {paletteEntries.map((entry, idx) => {
                const Icon = entry.icon
                const highlighted = idx === selectedIndex
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={entry.action}
                    className={cn(
                      'flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer',
                      highlighted
                        ? 'bg-accent text-accent-foreground'
                        : 'text-foreground/90 hover:bg-accent/70 hover:text-accent-foreground',
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {entry.swatch ? (
                        <span className="inline-flex items-center -space-x-1 shrink-0">
                          {entry.swatch.map((hex, i) => (
                            <span
                              key={i}
                              className="size-2.5 rounded-full border border-background"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                      ) : (
                        <Icon className="size-4 text-muted-foreground shrink-0" />
                      )}
                      <span className="truncate">{entry.label}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {entry.hint ?? (entry.group === 'Scratchpad' ? 'Note' : '')}
                    </span>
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
