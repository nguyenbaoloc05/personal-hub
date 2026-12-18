import * as React from 'react'
import {
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Layers,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import type { CalendarEvent, Course, PomodoroSession, Task, TimeBlock } from '@/db/types'
import { useData } from '@/store/DataContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { PomodoroRing } from '@/features/pomodoro/PomodoroRing'
import { FocusAudioPlayer } from '@/features/audio/FocusAudioPlayer'
import { DailyBriefingBar } from './DailyBriefingBar'
import { NowNextHud } from './NowNextHud'
import { TaskItem } from '@/features/todo/TaskItem'
import { TaskEditorDialog } from '@/features/todo/TaskEditorDialog'
import { EmptyState } from '@/components/ui/empty-state'
import { isTaskInFilter, sortTasks, type TaskFilter } from '@/features/todo/taskUtils'
import { getTodayKey } from '@/lib/date'
import { playChime, unlockAudio } from '@/lib/sound'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface CleanDashboardViewProps {
  tasks: Task[]
  courses: Course[]
  sessions: PomodoroSession[]
  timeBlocks: TimeBlock[]
  calendarEvents: CalendarEvent[]
  onOpenQuickCapture: () => void
  onOpenWeeklyWrapped?: () => void
  onStartPomodoroForTask: (task: Task) => void
}

const CLEAN_FILTERS: Array<{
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

const NO_TASK_VALUE = '__free__'

export function CleanDashboardView({
  tasks,
  courses,
  sessions,
  timeBlocks,
  calendarEvents,
  onOpenQuickCapture,
  onOpenWeeklyWrapped,
  onStartPomodoroForTask,
}: CleanDashboardViewProps) {
  const { toast } = useToast()
  const { settings, patchSettings, deleteTask } = useData()
  const pomodoro = usePomodoro()

  const [filter, setFilter] = React.useState<TaskFilter>('today')
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editingTask, setEditingTask] = React.useState<Task | null>(null)
  const [deletingTask, setDeletingTask] = React.useState<Task | null>(null)

  const todayKey = getTodayKey()
  const isFocusLocked =
    pomodoro.state.status === 'running' && pomodoro.state.phase === 'focus'

  const todayFocusMinutes = React.useMemo(
    () =>
      sessions
        .filter((s) => s.mode === 'focus' && s.dateKey === todayKey)
        .reduce((sum, s) => sum + s.actualMinutes, 0),
    [sessions, todayKey],
  )

  const courseMap = React.useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])

  const filterCounts = React.useMemo(
    () => ({
      today: tasks.filter((t) => isTaskInFilter(t, 'today', todayKey)).length,
      upcoming: tasks.filter((t) => isTaskInFilter(t, 'upcoming', todayKey)).length,
      inbox: tasks.filter((t) => isTaskInFilter(t, 'inbox', todayKey)).length,
      all: tasks.filter((t) => isTaskInFilter(t, 'all', todayKey)).length,
      completed: tasks.filter((t) => isTaskInFilter(t, 'completed', todayKey)).length,
    }),
    [tasks, todayKey],
  )

  const visibleTasks = React.useMemo(
    () => sortTasks(tasks.filter((t) => isTaskInFilter(t, filter, todayKey))),
    [tasks, filter, todayKey],
  )

  const selectableTasks = React.useMemo(
    () => tasks.filter((t) => !t.completed || t.id === pomodoro.state.selectedTaskId),
    [tasks, pomodoro.state.selectedTaskId],
  )

  const handleConfirmDelete = async () => {
    if (!deletingTask) return
    await deleteTask(deletingTask.id)
    toast({ title: 'Đã xóa nhiệm vụ', description: deletingTask.title })
    setDeletingTask(null)
  }

  return (
    <div data-testid="clean-mode-dashboard" className="mx-auto max-w-5xl space-y-6">
      {/* 0. Daily Focus Briefing */}
      <DailyBriefingBar onOpenWeeklyWrapped={onOpenWeeklyWrapped} />

      {/* 1. Spacious Now & Next HUD */}
      <NowNextHud
        timeBlocks={timeBlocks}
        calendarEvents={calendarEvents}
        isFocusLocked={isFocusLocked}
        todayFocusMinutes={todayFocusMinutes}
      />

      {/* 2. Clean 2-Column Focus Workspace: To-do List + Pomodoro Timer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Clean To-do List */}
        <div className="space-y-4 lg:col-span-7 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Danh sách việc cần làm</h2>
              <p className="text-xs text-muted-foreground">
                Không gian tối giản chỉ tập trung vào nhiệm vụ và phiên Pomodoro hiện tại.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onOpenQuickCapture}
                className="h-10 md:h-8 text-xs"
              >
                <span className="md:hidden">Ghi nhanh</span>
                <span className="hidden md:inline">Ctrl+K</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingTask(null)
                  setEditorOpen(true)
                }}
                className="h-10 md:h-8 gap-1.5 text-xs"
              >
                <Plus className="size-3.5" />
                Thêm Task
              </Button>
            </div>
          </div>

          {/* Filter Strip */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            {CLEAN_FILTERS.map((tab) => {
              const Icon = tab.icon
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    'inline-flex min-h-[40px] md:min-h-0 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                      : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-[10px] tabular-nums',
                      active
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {filterCounts[tab.id]}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Tasks */}
          {visibleTasks.length > 0 ? (
            <div className="space-y-3">
              {visibleTasks.map((task) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  course={task.courseId ? courseMap.get(task.courseId) : undefined}
                  isActivePomodoroTask={
                    pomodoro.state.status !== 'idle' && pomodoro.state.selectedTaskId === task.id
                  }
                  onEdit={(t) => {
                    setEditingTask(t)
                    setEditorOpen(true)
                  }}
                  onDelete={setDeletingTask}
                  onStartPomodoro={onStartPomodoroForTask}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Inbox}
              title="Không có nhiệm vụ nào trong mục này"
              description="Thêm nhiệm vụ mới hoặc nhấn Ctrl+K để ghi nhanh."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingTask(null)
                    setEditorOpen(true)
                  }}
                  className="gap-1.5"
                >
                  <Plus className="size-3.5" />
                  Tạo nhiệm vụ
                </Button>
              }
            />
          )}
        </div>

        {/* Right: Calm Linked Pomodoro Card */}
        <Card className="lg:col-span-5 lg:sticky lg:top-20">
          <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm flex items-center gap-2">
              <Timer className="size-4 text-primary" />
              Pomodoro Focus
            </CardTitle>
            <div className="flex items-center gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => void patchSettings({ soundEnabled: !settings.soundEnabled })}
                aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                className="size-7"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="size-3.5" />
                ) : (
                  <VolumeX className="size-3.5 text-muted-foreground" />
                )}
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => {
                  unlockAudio()
                  playChime('focus-complete')
                }}
                aria-label="Thử chuông"
                className="size-7"
              >
                <Bell className="size-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void pomodoro.setFocusMode(true)}
                className="h-7 gap-1 px-2 text-xs"
              >
                <Maximize2 className="size-3.5" />
                Focus
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Phase Switch */}
            <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => void pomodoro.switchPhase('focus')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
                  pomodoro.state.phase === 'focus'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Tập trung ({settings.focusMinutes}p)
              </button>
              <button
                type="button"
                onClick={() => void pomodoro.switchPhase('break')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
                  pomodoro.state.phase === 'break'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Nghỉ ({settings.breakMinutes}p)
              </button>
            </div>

            {/* Ring Clock */}
            <div className="flex justify-center py-1">
              <PomodoroRing
                remainingMs={pomodoro.displayRemainingMs}
                progressRatio={pomodoro.progressRatio}
                phase={pomodoro.state.phase}
                status={pomodoro.state.status}
                subtitle={pomodoro.selectedTask ? pomodoro.selectedTask.title : 'Tập trung tự do'}
                size="sm"
              />
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => void pomodoro.toggleStartPause()}
                className="min-w-28 gap-1.5"
              >
                {pomodoro.state.status === 'running' ? (
                  <>
                    <Pause className="size-4" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="size-4" />
                    {pomodoro.state.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => void pomodoro.reset()}
                disabled={pomodoro.state.status === 'idle'}
                aria-label="Đặt lại đồng hồ"
              >
                <RotateCcw className="size-4" />
              </Button>
              {pomodoro.state.status !== 'idle' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void pomodoro.completeNow()}
                  className="gap-1.5 text-xs"
                >
                  <CheckCircle2 className="size-3.5" />
                  {pomodoro.state.phase === 'focus' ? 'Hoàn tất' : 'Xong nghỉ'}
                </Button>
              )}
            </div>

            {/* Linked Task Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Task đang liên kết</span>
                {pomodoro.selectedTask && (
                  <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
                    {pomodoro.selectedTask.completedPomodoros} phiên
                  </Badge>
                )}
              </div>
              <Select
                value={pomodoro.state.selectedTaskId ?? NO_TASK_VALUE}
                onValueChange={(val) =>
                  void pomodoro.selectTask(val === NO_TASK_VALUE ? null : val)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn task..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TASK_VALUE}>Tập trung tự do (không gắn task)</SelectItem>
                  {selectableTasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      [{t.priority}] {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="sm"
                variant={settings.pomodoroPreset === '25-5' ? 'default' : 'outline'}
                onClick={() => void pomodoro.applyPreset('25-5')}
                className="h-8 font-mono text-xs"
              >
                25 / 5 min
              </Button>
              <Button
                type="button"
                size="sm"
                variant={settings.pomodoroPreset === '50-10' ? 'default' : 'outline'}
                onClick={() => void pomodoro.applyPreset('50-10')}
                className="h-8 font-mono text-xs"
              >
                50 / 10 min
              </Button>
            </div>

            <div className="border-t border-border/70 pt-3.5">
              <FocusAudioPlayer compact />
            </div>
          </CardContent>
        </Card>
      </div>

      <TaskEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        task={editingTask}
        courses={courses}
        defaultDueDate={filter === 'today' ? todayKey : null}
      />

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
              Nhiệm vụ &ldquo;{deletingTask?.title}&rdquo; sẽ bị xóa khỏi tài khoản của bạn.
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
