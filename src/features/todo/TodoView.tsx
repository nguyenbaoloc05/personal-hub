import * as React from 'react'
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Database,
  Inbox,
  Layers,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { getTodayKey } from '@/lib/date'
import { isTaskInFilter, sortTasks, type TaskFilter } from './taskUtils'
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
  const { deleteTask, seedSampleData } = useData()
  const [filter, setFilter] = React.useState<TaskFilter>('today')
  const [categoryFilter, setCategoryFilter] = React.useState<TaskCategory | 'all'>('all')
  const [priorityFilter, setPriorityFilter] = React.useState<TaskPriority | 'all'>('all')
  const [search, setSearch] = React.useState('')

  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editingTask, setEditingTask] = React.useState<Task | null>(null)
  const [deletingTask, setDeletingTask] = React.useState<Task | null>(null)

  const todayKey = getTodayKey()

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
            Nhiệm vụ & Quick Capture
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Quản lý công việc theo mức ưu tiên P1–P4. Nhấn{' '}
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">
              Ctrl+K
            </kbd>{' '}
            để ghi nhanh mọi lúc.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenQuickCapture}
            className="gap-1.5"
          >
            <Sparkles className="size-3.5" />
            Quick Capture
          </Button>
          <Button size="sm" onClick={handleOpenCreate} className="gap-1.5">
            <Plus className="size-4" />
            Thêm Task
          </Button>
        </div>
      </div>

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

      {/* Task List */}
      {visibleTasks.length > 0 ? (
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
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
          <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Inbox className="size-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold">
            {tasks.length === 0
              ? 'Chưa có nhiệm vụ nào'
              : 'Không có nhiệm vụ nào trong bộ lọc này'}
          </h3>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground leading-relaxed">
            {tasks.length === 0
              ? 'Bắt đầu bằng nút Thêm Task, nhấn Ctrl+K hoặc nạp bộ dữ liệu mẫu để trải nghiệm ngay.'
              : 'Thử đổi bộ lọc Today / Upcoming / Inbox hoặc thêm nhiệm vụ mới.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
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
          </div>
        </div>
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
