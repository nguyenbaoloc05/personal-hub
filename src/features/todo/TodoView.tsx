import * as React from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CalendarSync,
  CheckCircle2,
  CornerDownLeft,
  Database,
  Inbox,
  Kanban,
  Layers,
  List,
  Plus,
  Search,
  Sparkles,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@/components/ui/empty-state'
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
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type Course,
  type Task,
  type TaskCategory,
  type TaskPriority,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { formatShortDate, getTodayKey } from '@/lib/date'
import {
  CATEGORY_META,
  isTaskInFilter,
  PRIORITY_META,
  sortTasks,
  type TaskFilter,
} from './taskUtils'
import { parseQuickTaskInput } from './quickParse'
import { TaskItem } from './TaskItem'
import { TaskEditorDialog } from './TaskEditorDialog'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface TodoViewProps {
  tasks: Task[]
  courses: Course[]
  activePomodoroTaskId: string | null
  onOpenQuickCapture: () => void
  onStartPomodoroForTask: (task: Task) => void
}

const FILTER_TABS: Array<{
  id: TaskFilter
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { id: 'today', label: 'Today', icon: CalendarDays },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarClock },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'all', label: 'Tất cả', icon: Layers },
  { id: 'completed', label: 'Đã xong', icon: CheckCircle2 },
]

export function TodoView({
  tasks,
  courses,
  activePomodoroTaskId,
  onOpenQuickCapture,
  onStartPomodoroForTask,
}: TodoViewProps) {
  const { toast } = useToast()
  const {
    createTask,
    updateTask,
    deleteTask,
    toggleTaskCompleted,
    rescheduleOverdueTasksToToday,
    seedSampleData,
  } = useData()

  const [draggingTaskId, setDraggingTaskId] = React.useState<string | null>(null)
  const [dragOverPrio, setDragOverPrio] = React.useState<TaskPriority | null>(null)

  const [filter, setFilter] = React.useState<TaskFilter>('today')
  const [viewMode, setViewMode] = React.useState<'list' | 'board'>('list')
  const [categoryFilter, setCategoryFilter] = React.useState<TaskCategory | 'all'>('all')
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | 'all'>('all')
  const [search, setSearch] = React.useState('')
  const [quickInput, setQuickInput] = React.useState('')
  const [quickAdding, setQuickAdding] = React.useState(false)
  const [rescheduling, setRescheduling] = React.useState(false)

  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editingTask, setEditingTask] = React.useState<Task | null>(null)
  const [deletingTask, setDeletingTask] = React.useState<Task | null>(null)

  const todayKey = getTodayKey()
  const parsedQuick = React.useMemo(() => parseQuickTaskInput(quickInput), [quickInput])

  const courseMap = React.useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  )

  const filterCounts = React.useMemo(() => {
    return {
      today: tasks.filter((t) => isTaskInFilter(t, 'today', todayKey)).length,
      upcoming: tasks.filter((t) => isTaskInFilter(t, 'upcoming', todayKey)).length,
      inbox: tasks.filter((t) => isTaskInFilter(t, 'inbox', todayKey)).length,
      all: tasks.filter((t) => isTaskInFilter(t, 'all', todayKey)).length,
      completed: tasks.filter((t) => isTaskInFilter(t, 'completed', todayKey)).length,
    }
  }, [tasks, todayKey])

  const visibleTasks = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = tasks.filter((t) => {
      if (!isTaskInFilter(t, filter, todayKey)) return false
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false
      if (q) {
        const matchTitle = t.title.toLowerCase().includes(q)
        const matchNotes = t.notes.toLowerCase().includes(q)
        const matchSub = t.subtasks.some((s) => s.title.toLowerCase().includes(q))
        if (!matchTitle && !matchNotes && !matchSub) return false
      }
      return true
    })
    return sortTasks(filtered)
  }, [tasks, filter, categoryFilter, priorityFilter, search, todayKey])

  const overdueCount = React.useMemo(
    () =>
      tasks.filter((t) => !t.completed && t.dueDate !== null && t.dueDate < todayKey).length,
    [tasks, todayKey],
  )

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const title = parsedQuick.cleanTitle || quickInput.trim()
    if (!title || quickAdding) return
    setQuickAdding(true)
    try {
      const dueDate = parsedQuick.hasDueDateToken
        ? parsedQuick.dueDate
        : filter === 'inbox'
          ? null
          : todayKey
      const created = await createTask({
        title,
        priority: parsedQuick.priority ?? (priorityFilter !== 'all' ? priorityFilter : 'P2'),
        category: parsedQuick.category ?? (categoryFilter !== 'all' ? categoryFilter : 'Học tập'),
        dueDate,
      })
      setQuickInput('')
      toast({
        title: 'Đã thêm nhanh nhiệm vụ',
        description: `${created.title} (${created.priority} • ${created.category})`,
        variant: 'success',
      })
    } finally {
      setQuickAdding(false)
    }
  }

  const handleRescheduleOverdue = async () => {
    if (rescheduling || overdueCount === 0) return
    setRescheduling(true)
    try {
      const moved = await rescheduleOverdueTasksToToday()
      if (moved > 0) {
        toast({
          title: `Đã dời ${moved} nhiệm vụ quá hạn sang Hôm nay`,
          variant: 'success',
        })
      }
    } finally {
      setRescheduling(false)
    }
  }

  const handleOpenCreate = () => {
    setEditingTask(null)
    setEditorOpen(true)
  }

  const handleOpenEdit = (task: Task) => {
    setEditingTask(task)
    setEditorOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!deletingTask) return
    await deleteTask(deletingTask.id)
    toast({ title: 'Đã xóa nhiệm vụ', description: deletingTask.title })
    setDeletingTask(null)
  }

  const handleQuickSeed = async () => {
    await seedSampleData()
    toast({
      title: 'Đã nạp dữ liệu mẫu',
      description: 'Đã tạo sẵn môn học, nhiệm vụ và lịch sử Pomodoro.',
      variant: 'success',
    })
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Nhiệm vụ &amp; Quick Capture
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Hỗ trợ cú pháp nhanh <span className="font-mono text-xs">!p1 #doan @mai</span>
            <span className="hidden md:inline">
              {' '}
              hoặc nhấn{' '}
              <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                Ctrl+K
              </kbd>{' '}
              mọi lúc
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* List / Priority Kanban Switcher */}
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Chế độ danh sách"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-all cursor-pointer',
                viewMode === 'list'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <List className="size-3.5" />
              <span className="hidden sm:inline">List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              data-testid="todo-board-toggle"
              aria-label="Chế độ bảng ưu tiên P1-P4"
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-all cursor-pointer',
                viewMode === 'board'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Kanban className="size-3.5" />
              <span className="hidden sm:inline">Board</span>
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onOpenQuickCapture}
            className="gap-1.5"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">Quick Capture</span>
          </Button>
          <Button size="sm" onClick={handleOpenCreate} className="gap-1.5">
            <Plus className="size-4" />
            Thêm Task
          </Button>
        </div>
      </div>

      {/* Inline Smart Quick-Add Bar */}
      <form
        onSubmit={handleQuickAddSubmit}
        className="rounded-xl border border-border bg-card px-3.5 py-2.5 focus-within:border-ring/60 focus-within:ring-2 focus-within:ring-ring/20 transition-all"
      >
        <div className="flex items-center gap-2.5">
          <Plus className="size-4 shrink-0 text-primary" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Thêm nhanh task tại đây (vd: Hoàn thiện slide báo cáo !p1 #doan @mai)..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={!quickInput.trim() || quickAdding}
            className="h-7 shrink-0 gap-1 px-2.5 text-xs"
          >
            Thêm
            <CornerDownLeft className="size-3 opacity-75" />
          </Button>
        </div>

        {parsedQuick.tokens.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2 text-[11px]">
            <span className="font-mono text-[10px] uppercase tracking-wider text-primary">
              Nhận diện:
            </span>
            {parsedQuick.priority && (
              <Badge
                variant="outline"
                className={cn('px-1.5 py-0 text-[10px]', PRIORITY_META[parsedQuick.priority].badgeClass)}
              >
                {parsedQuick.priority}
              </Badge>
            )}
            {parsedQuick.category && (
              <Badge
                variant="outline"
                className={cn('px-1.5 py-0 text-[10px]', CATEGORY_META[parsedQuick.category].badgeClass)}
              >
                {parsedQuick.category}
              </Badge>
            )}
            {parsedQuick.hasDueDateToken && (
              <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px]">
                {parsedQuick.dueDate ? formatShortDate(parsedQuick.dueDate) : 'Inbox'}
              </Badge>
            )}
          </div>
        )}
      </form>

      {/* Overdue 1-Click Reschedule Banner */}
      {overdueCount > 0 && (
        <div
          data-testid="overdue-reschedule-banner"
          className="badge-prio-p1 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="font-medium">
              Bạn có <strong className="font-mono tabular-nums">{overdueCount}</strong> nhiệm vụ quá
              hạn cần xử lý.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={rescheduling}
            onClick={() => void handleRescheduleOverdue()}
            className="h-7 gap-1.5 bg-background/85 text-xs text-foreground shrink-0"
          >
            <CalendarSync className="size-3.5" />
            {rescheduling ? 'Đang dời...' : 'Dời tất cả sang Hôm nay'}
          </Button>
        </div>
      )}

      {/* Primary Filter Tabs (Today / Upcoming / Inbox / All / Done) */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => {
          const Icon = tab.icon
          const active = filter === tab.id
          const count = filterCounts[tab.id]
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
              <span
                className={cn(
                  'ml-0.5 rounded-full px-1.5 py-0.2 text-[11px] tabular-nums',
                  active
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Secondary Filters: Search + Category + Priority */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm task hoặc subtask..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={cn(
              'rounded-md border px-2 py-1 text-xs transition-colors cursor-pointer',
              categoryFilter === 'all'
                ? 'border-foreground/40 bg-accent text-foreground font-medium'
                : 'border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            Mọi danh mục
          </button>
          {TASK_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter((prev) => (prev === cat ? 'all' : cat))}
              className={cn(
                'rounded-md border px-2 py-1 text-xs transition-colors cursor-pointer',
                categoryFilter === cat
                  ? 'border-foreground/40 bg-accent text-foreground font-medium'
                  : 'border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              {cat}
            </button>
          ))}

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
            aria-label="Lọc theo độ ưu tiên"
            className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
          >
            <option value="all">Ưu tiên: Tất cả</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                Chỉ {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Task List OR Priority Kanban Board */}
      {visibleTasks.length > 0 ? (
        viewMode === 'list' ? (
          <div className="space-y-2.5">
            {visibleTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                course={task.courseId ? courseMap.get(task.courseId) : undefined}
                isActivePomodoroTask={activePomodoroTaskId === task.id}
                onEdit={handleOpenEdit}
                onDelete={setDeletingTask}
                onStartPomodoro={onStartPomodoroForTask}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
            {TASK_PRIORITIES.map((prio) => {
              const colTasks = visibleTasks.filter((t) => t.priority === prio)
              const meta = PRIORITY_META[prio]
              return (
                <div
                  key={prio}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragOverPrio !== prio) setDragOverPrio(prio)
                  }}
                  onDragLeave={() => {
                    if (dragOverPrio === prio) setDragOverPrio(null)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId
                    setDraggingTaskId(null)
                    setDragOverPrio(null)
                    if (droppedId) {
                      const found = tasks.find((t) => t.id === droppedId)
                      if (found && found.priority !== prio) {
                        void updateTask(droppedId, { priority: prio })
                      }
                    }
                  }}
                  className={cn(
                    'flex flex-col rounded-xl border bg-card/70 p-3 space-y-2.5 transition-colors',
                    dragOverPrio === prio ? 'border-primary bg-primary/[0.06]' : 'border-border',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/60">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className={cn('px-1.5 py-0 font-mono text-[10px]', meta.badgeClass)}>
                        {meta.label}
                      </Badge>
                      <span className="text-xs font-semibold text-foreground">
                        {meta.description}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>

                  {colTasks.length > 0 ? (
                    <div className="space-y-2">
                      {colTasks.map((task) => (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingTaskId(task.id)
                            e.dataTransfer.setData('text/plain', task.id)
                            e.dataTransfer.effectAllowed = 'move'
                          }}
                          onDragEnd={() => {
                            setDraggingTaskId(null)
                            setDragOverPrio(null)
                          }}
                          className={cn(
                            'rounded-lg border border-border/80 bg-background/75 p-2.5 space-y-2 transition-colors hover:border-ring/50 cursor-grab active:cursor-grabbing',
                            activePomodoroTaskId === task.id && 'border-primary/50 bg-primary/[0.06]',
                            draggingTaskId === task.id && 'opacity-50',
                            task.completed && 'opacity-65',
                          )}
                        >
                          <div className="flex items-start gap-2">
                            <Checkbox
                              checked={task.completed}
                              onCheckedChange={() => void toggleTaskCompleted(task.id)}
                              className="mt-0.5"
                            />
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(task)}
                              className={cn(
                                'text-left text-xs font-medium leading-snug break-words cursor-pointer hover:underline',
                                task.completed && 'line-through text-muted-foreground',
                              )}
                            >
                              {task.title}
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1 min-w-0">
                              <Badge
                                variant="outline"
                                className={cn('px-1.5 py-0 text-[10px]', CATEGORY_META[task.category].badgeClass)}
                              >
                                {task.category}
                              </Badge>
                              {task.dueDate && (
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {formatShortDate(task.dueDate)}
                                </span>
                              )}
                            </div>

                            {!task.completed && (
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                onClick={() => onStartPomodoroForTask(task)}
                                className="size-6 shrink-0 text-muted-foreground hover:text-primary"
                                title="Chạy Pomodoro cho task này"
                              >
                                <Timer className="size-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="py-5 text-center text-[11px] text-muted-foreground/75">
                      Trống
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )
      ) : (
        <EmptyState
          icon={Inbox}
          title={
            tasks.length === 0
              ? 'Chưa có nhiệm vụ nào'
              : 'Không có nhiệm vụ nào trong bộ lọc này'
          }
          description={
            tasks.length === 0
              ? 'Nhấn Ctrl+K để ghi nhanh hoặc nạp bộ dữ liệu mẫu để trải nghiệm ngay.'
              : 'Thử chuyển bộ lọc Today / Upcoming / Inbox hoặc thêm nhiệm vụ mới.'
          }
          action={
            <>
              <Button size="sm" onClick={handleOpenCreate} className="gap-1.5">
                <Plus className="size-4" />
                Tạo nhiệm vụ
              </Button>
              {tasks.length === 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleQuickSeed()}
                  className="gap-1.5"
                >
                  <Database className="size-3.5" />
                  Nạp dữ liệu mẫu
                </Button>
              )}
            </>
          }
        />
      )}

      {/* Task Create / Edit Dialog */}
      <TaskEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        task={editingTask}
        courses={courses}
        defaultDueDate={filter === 'today' ? todayKey : null}
      />

      {/* Delete Confirmation */}
      <AlertDialog
        open={deletingTask !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingTask(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa nhiệm vụ này?</AlertDialogTitle>
            <AlertDialogDescription>
              Nhiệm vụ &ldquo;{deletingTask?.title}&rdquo; sẽ bị xóa khỏi tài khoản của bạn. Lịch sử
              phút tập trung Pomodoro trước đó vẫn được giữ nguyên.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleConfirmDelete()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
