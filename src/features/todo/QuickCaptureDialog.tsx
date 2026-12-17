import * as React from 'react'
import {
  Bell,
  Calculator,
  Calendar,
  CalendarPlus,
  CheckSquare,
  Columns2,
  Compass,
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
  Users,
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
import {
  evaluateMathExpression,
  parseGoCommand,
  parseNaturalCalendarEvent,
  parsePomoCommand,
  parseThemeCommand,
} from '@/features/command-center/commandPaletteParser'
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
  onStartCustomPomodoro?: (minutes: number) => void
  onOpenWeeklyWrapped?: () => void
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
  onStartCustomPomodoro,
  onOpenWeeklyWrapped,
  onOpenShortcuts,
  onTaskCreated,
}: QuickCaptureDialogProps) {
  const { theme } = useTheme()
  const { settings, createTask, createCalendarEvent, patchSettings } = useData()
  const { toast } = useToast()

  const [query, setQuery] = React.useState('')
  const [category, setCategory] = React.useState<TaskCategory>('Học tập')
  const [priority, setPriority] = React.useState<TaskPriority>('P2')
  const [dueDate, setDueDate] = React.useState<string | null>(getTodayKey())
  const [courseId, setCourseId] = React.useState<string>('')
  const [subtaskText, setSubtaskText] = React.useState('')
  const [forceTaskMode, setForceTaskMode] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [selectedIndex, setSelectedIndex] = React.useState<number>(-1)

  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    if (open) {
      setQuery('')
      setSubtaskText('')
      setDueDate(getTodayKey())
      setCourseId('')
      setForceTaskMode(false)
      setSelectedIndex(-1)
      window.setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  // --- Raycast Mode Detection ---
  const mathMatch = React.useMemo(() => evaluateMathExpression(query), [query])
  const pomoMatch = React.useMemo(() => parsePomoCommand(query), [query])
  const themeCommand = React.useMemo(() => parseThemeCommand(query), [query])
  const goCommand = React.useMemo(() => parseGoCommand(query), [query])
  const naturalEventMatch = React.useMemo(
    () =>
      !mathMatch && !pomoMatch && !themeCommand && !goCommand && !forceTaskMode
        ? parseNaturalCalendarEvent(query)
        : null,
    [query, mathMatch, pomoMatch, themeCommand, goCommand, forceTaskMode],
  )

  const isSpecialMode = Boolean(
    mathMatch || pomoMatch || themeCommand || goCommand || naturalEventMatch,
  )

  const parsed = React.useMemo(() => parseQuickTaskInput(query), [query])
  const effectivePriority = parsed.priority ?? priority
  const effectiveCategory = parsed.category ?? category
  const effectiveDueDate = parsed.hasDueDateToken ? parsed.dueDate : dueDate
  const effectiveTitle = parsed.cleanTitle || query.trim()

  const handleCopyMathResult = async () => {
    if (!mathMatch) return
    try {
      await navigator.clipboard?.writeText(mathMatch.rawCopyValue)
    } catch {
      // Fallback ignored
    }
    toast({
      title: `Đã sao chép kết quả: ${mathMatch.formatted}`,
      description: mathMatch.expression,
      variant: 'success',
    })
    onOpenChange(false)
  }

  const handleRunCustomPomo = (minutes: number) => {
    onStartCustomPomodoro?.(minutes)
    onOpenChange(false)
  }

  const handleCreateNaturalEvent = async () => {
    if (!naturalEventMatch || submitting) return
    setSubmitting(true)
    try {
      await createCalendarEvent({
        title: naturalEventMatch.title,
        description: '',
        location: '',
        startAt: naturalEventMatch.startAtIso,
        endAt: naturalEventMatch.endAtIso,
        allDay: false,
        color: 'study',
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceUntil: null,
        reminders: naturalEventMatch.reminders,
      })
      toast({
        title: 'Đã tạo sự kiện lịch mới',
        description: `${naturalEventMatch.title} • ${naturalEventMatch.dateLabel} (${naturalEventMatch.timeRangeLabel})`,
        variant: 'success',
      })
      onOpenChange(false)
    } finally {
      setSubmitting(false)
    }
  }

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
        label: 'Đi tới Lịch (Calendar & Tự xếp lịch)',
        keywords: 'calendar lich su kien event reminder nhac nho tuan thang auto schedule',
        icon: Calendar,
        action: () => {
          onNavigate('calendar')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-todo',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Đi tới Nhiệm vụ (To-do List & Kanban)',
        keywords: 'todo task nhiem vu inbox today kanban',
        icon: CheckSquare,
        action: () => {
          onNavigate('todo')
          onOpenChange(false)
        },
      },
      {
        id: 'nav-collab',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Đi tới Học chung / Nhóm (Phòng Focus & Đồ án)',
        keywords: 'collab nhom hoc chung study room team space kanban realtime',
        icon: Users,
        action: () => {
          onNavigate('collab')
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
        id: 'open-wrapped',
        group: 'Điều hướng & Lệnh nhanh',
        label: 'Mở Tổng kết tuần (Weekly Wrapped PNG)',
        keywords: 'wrapped weekly tong ket tuan png chia se report',
        icon: Sparkles,
        action: () => {
          onOpenChange(false)
          onOpenWeeklyWrapped?.()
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
      onOpenWeeklyWrapped,
      onOpenShortcuts,
      settings.layoutMode,
      patchSettings,
    ],
  )

  const paletteEntries = React.useMemo<PaletteEntry[]>(() => {
    // Dedicated Theme Switcher mode (`> <theme>`)
    if (themeCommand) {
      const q = themeCommand.query
      return THEME_OPTIONS.filter(
        (opt) =>
          !q ||
          opt.label.toLowerCase().includes(q) ||
          opt.id.toLowerCase().includes(q) ||
          opt.shortLabel.toLowerCase().includes(q) ||
          opt.vibeTag.toLowerCase().includes(q),
      ).map((opt) => ({
        id: `cmd-theme-${opt.id}`,
        group: 'Theme',
        label: opt.label,
        hint: opt.id === theme ? 'Đang dùng' : opt.vibeTag,
        icon: Palette,
        swatch: opt.swatches,
        action: () => {
          void patchSettings({ theme: opt.id })
          toast({ title: `Đã chuyển sang ${opt.label}`, variant: 'success' })
          onOpenChange(false)
        },
      }))
    }

    // Dedicated Go-To Tab mode (`/go <tab>`)
    if (goCommand) {
      return goCommand.matches.map((target) => ({
        id: `cmd-go-${target.id}`,
        group: 'Điều hướng & Lệnh nhanh',
        label: target.label,
        hint: target.hint,
        icon: Compass,
        action: () => {
          if (target.id === 'wrapped') {
            onOpenChange(false)
            onOpenWeeklyWrapped?.()
          } else {
            onNavigate(target.id)
            onOpenChange(false)
          }
        },
      }))
    }

    if (mathMatch || pomoMatch || naturalEventMatch) {
      return []
    }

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
        .filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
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

      // 4. Direct Theme Switch via search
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
    themeCommand,
    goCommand,
    mathMatch,
    pomoMatch,
    naturalEventMatch,
    tasks,
    courses,
    scratchpadNotes,
    staticCommands,
    theme,
    patchSettings,
    onStartPomodoroForTask,
    onNavigate,
    onOpenWeeklyWrapped,
    onOpenChange,
    toast,
  ])

  React.useEffect(() => {
    if (themeCommand || goCommand) {
      setSelectedIndex(0)
    } else {
      setSelectedIndex(-1)
    }
  }, [query, themeCommand, goCommand])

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
        setSelectedIndex((prev) => (prev <= 0 ? paletteEntries.length - 1 : prev - 1))
      }
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (mathMatch) {
        void handleCopyMathResult()
        return
      }
      if (pomoMatch) {
        handleRunCustomPomo(pomoMatch.minutes ?? settings.focusMinutes)
        return
      }
      if (naturalEventMatch) {
        void handleCreateNaturalEvent()
        return
      }
      if (selectedIndex >= 0 && paletteEntries[selectedIndex]) {
        paletteEntries[selectedIndex].action()
        return
      }
      if ((themeCommand || goCommand) && paletteEntries[0]) {
        paletteEntries[0].action()
        return
      }
      void handleCreateTask(e.shiftKey)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="p-0 gap-0 sm:max-w-xl overflow-hidden"
        hideClose
        data-testid="command-palette-dialog"
      >
        <DialogTitle className="sr-only">Thanh lệnh vạn năng &amp; Quick Capture</DialogTitle>
        <DialogDescription className="sr-only">
          Gõ tự nhiên để tạo sự kiện lịch, tạo task, chạy pomo, đổi theme, điều hướng hoặc tính nhẩm.
        </DialogDescription>

        {/* Top Raycast Input */}
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          {mathMatch ? (
            <Calculator className="size-4 shrink-0 text-primary" />
          ) : pomoMatch ? (
            <Timer className="size-4 shrink-0 text-primary" />
          ) : themeCommand ? (
            <Palette className="size-4 shrink-0 text-primary" />
          ) : goCommand ? (
            <Compass className="size-4 shrink-0 text-primary" />
          ) : naturalEventMatch ? (
            <CalendarPlus className="size-4 shrink-0 text-primary" />
          ) : (
            <Search className="size-4 shrink-0 text-muted-foreground" />
          )}

          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setForceTaskMode(false)
            }}
            onKeyDown={handleInputKeyDown}
            data-testid="command-palette-input"
            placeholder="Task, sự kiện (19h30 mai báo trước 15p), pomo 50, > midnight, /go lich, 250000/4..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        {/* ============================================================
            RAYCAST MODE 1: Instant Calculator Card
           ============================================================ */}
        {mathMatch && (
          <div
            data-testid="palette-calculator-card"
            className="bg-primary/[0.06] px-4 py-4 flex items-center justify-between gap-4 border-b border-border"
          >
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-primary">
                Máy tính nhẩm tức thì
              </div>
              <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                {mathMatch.expression} =
              </div>
              <div
                data-testid="palette-calculator-result"
                className="mt-0.5 font-mono text-3xl font-bold tracking-tight text-foreground tabular-nums"
              >
                {mathMatch.formatted}
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleCopyMathResult()}
              className="gap-1.5 shrink-0"
            >
              <Copy className="size-3.5" />
              Copy (Enter)
            </Button>
          </div>
        )}

        {/* ============================================================
            RAYCAST MODE 2: Quick Pomodoro Command (`pomo 50`)
           ============================================================ */}
        {pomoMatch && (
          <div
            data-testid="palette-pomo-card"
            className="bg-primary/[0.06] px-4 py-4 space-y-3 border-b border-border"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-primary">
                  Lệnh nhanh Pomodoro
                </div>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  Bắt đầu ngay phiên Focus{' '}
                  <span className="font-mono text-primary">
                    {pomoMatch.minutes ?? settings.focusMinutes} phút
                  </span>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => handleRunCustomPomo(pomoMatch.minutes ?? settings.focusMinutes)}
                className="gap-1.5 shrink-0"
              >
                <Play className="size-3.5" />
                Chạy ngay (Enter)
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Mốc nhanh:</span>
              {[15, 25, 45, 50, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleRunCustomPomo(m)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1 font-mono text-xs text-foreground transition-colors hover:border-primary hover:text-primary cursor-pointer"
                >
                  {m}p
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================
            RAYCAST MODE 3: Natural-Language Vietnamese Calendar Event
           ============================================================ */}
        {naturalEventMatch && (
          <div
            data-testid="palette-natural-event-card"
            className="bg-primary/[0.06] px-4 py-4 space-y-3 border-b border-border"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                  <CalendarPlus className="size-3" />
                  Tạo sự kiện Lịch tự nhiên
                </div>
                <p className="text-base font-semibold text-foreground break-words">
                  {naturalEventMatch.title}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                  <Badge variant="outline" className="font-mono text-[11px] border-primary/35 bg-card">
                    {naturalEventMatch.dateLabel} • {naturalEventMatch.timeRangeLabel}
                  </Badge>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-primary">
                    <Bell className="size-3" />
                    {naturalEventMatch.reminderLabels.join(', ')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForceTaskMode(true)}
                className="text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer"
              >
                Tạo dưới dạng Nhiệm vụ (Task) thay vì Sự kiện
              </button>
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => void handleCreateNaturalEvent()}
                data-testid="palette-create-event-btn"
                className="h-8 gap-1.5 text-xs"
              >
                <CalendarPlus className="size-3.5" />
                {submitting ? 'Đang lưu...' : 'Lưu vào Lịch (Enter)'}
              </Button>
            </div>
          </div>
        )}

        {/* ============================================================
            DEFAULT MODE: Quick Capture Task Form (hidden in special modes)
           ============================================================ */}
        {!isSpecialMode && (
          <>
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
                  <span className="font-mono text-[10px]">pomo 50</span> •{' '}
                  <span className="font-mono text-[10px]">&gt; theme</span> •{' '}
                  <span className="font-mono text-[10px]">/go lich</span> •{' '}
                  <span className="font-mono text-[10px]">19h30 mai</span>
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
          </>
        )}

        {/* Live Search Results / Theme Picker / Go-To List */}
        {paletteEntries.length > 0 && (
          <div className="border-t border-border p-2">
            <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground">
              <span>
                {themeCommand
                  ? 'Chọn Theme tức thì (Enter)'
                  : goCommand
                    ? 'Chuyển trang nhanh (/go)'
                    : query.trim().length >= 2
                      ? 'Kết quả & Lệnh khớp'
                      : 'Điều hướng & Lệnh nhanh'}
              </span>
              <span className="font-mono text-[10px] tabular-nums">{paletteEntries.length}</span>
            </div>
            <div className="max-h-56 overflow-y-auto space-y-0.5">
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
                              className="size-3 rounded-full border border-background"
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
