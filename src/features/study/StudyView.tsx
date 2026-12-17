import * as React from 'react'
import { CalendarClock, Database, GraduationCap, Plus, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
import { COURSE_TYPES, type Course, type CourseType, type PomodoroSession, type Task } from '@/db/types'
import { useData } from '@/store/DataContext'
import { FocusStatsPanel } from '@/features/analytics/FocusStatsPanel'
import { DeskTelemetryPanel } from '@/features/analytics/DeskTelemetryPanel'
import { WeeklyWrappedDialog } from '@/features/analytics/WeeklyWrappedDialog'
import { CourseCard } from './CourseCard'
import { CourseEditorDialog } from './CourseEditorDialog'
import { TaskEditorDialog } from '@/features/todo/TaskEditorDialog'
import { COURSE_COLOR_STYLES } from './courseUtils'
import { formatShortDate, getCountdownInfo } from '@/lib/date'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface StudyViewProps {
  courses: Course[]
  tasks: Task[]
  sessions: PomodoroSession[]
  onStartPomodoroForTask: (task: Task) => void
  hideEmbeddedAnalytics?: boolean
  onOpenWrappedTab?: () => void
}

export function StudyView({
  courses,
  tasks,
  sessions,
  onStartPomodoroForTask,
  hideEmbeddedAnalytics = false,
  onOpenWrappedTab,
}: StudyViewProps) {
  const { toast } = useToast()
  const { deleteCourse, seedSampleData } = useData()
  const [typeFilter, setTypeFilter] = React.useState<CourseType | 'all'>('all')
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editingCourse, setEditingCourse] = React.useState<Course | null>(null)
  const [deletingCourse, setDeletingCourse] = React.useState<Course | null>(null)
  const [addingTaskCourse, setAddingTaskCourse] = React.useState<Course | null>(null)
  const [wrappedOpen, setWrappedOpen] = React.useState(false)

  const focusMinutesByCourse = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const s of sessions) {
      if (s.mode === 'focus' && s.courseId) {
        map.set(s.courseId, (map.get(s.courseId) ?? 0) + s.actualMinutes)
      }
    }
    return map
  }, [sessions])

  const upcomingDeadlines = React.useMemo(() => {
    return courses
      .filter((c) => c.deadline !== null)
      .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))
      .slice(0, 4)
  }, [courses])

  const visibleCourses = React.useMemo(() => {
    return courses
      .filter((c) => (typeFilter === 'all' ? true : c.type === typeFilter))
      .sort((a, b) => {
        if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline)
        if (a.deadline) return -1
        if (b.deadline) return 1
        return b.createdAt - a.createdAt
      })
  }, [courses, typeFilter])

  const handleConfirmDelete = async () => {
    if (!deletingCourse) return
    await deleteCourse(deletingCourse.id)
    toast({ title: 'Đã xóa môn học / đồ án', description: deletingCourse.name })
    setDeletingCourse(null)
  }

  const handleQuickSeed = async () => {
    await seedSampleData()
    toast({
      title: 'Đã nạp dữ liệu mẫu',
      description: 'Đã tạo sẵn môn học, đồ án, task và thống kê Pomodoro.',
      variant: 'success',
    })
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Study Tracker & Thống kê
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Theo dõi tiến độ môn học, đồ án, đếm ngược deadline và tổng thời gian tập trung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!hideEmbeddedAnalytics && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => (onOpenWrappedTab ? onOpenWrappedTab() : setWrappedOpen(true))}
              data-testid="study-open-wrapped-btn"
              className="gap-1.5 border-primary/35 bg-primary/[0.08] text-primary hover:bg-primary/15"
            >
              <Sparkles className="size-3.5" />
              Tổng kết tuần
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditingCourse(null)
              setEditorOpen(true)
            }}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            Thêm môn / đồ án
          </Button>
        </div>
      </div>

      {!hideEmbeddedAnalytics && (
        <>
          {/* Analytics Panel (Today / This Week Focus Minutes + 7-day chart) */}
          <FocusStatsPanel sessions={sessions} courses={courses} tasks={tasks} />

          {/* Laptop Desk Telemetry (12-Week GitHub Heatmap & Daily Minimum Streak) */}
          <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />
        </>
      )}

      {/* Upcoming Deadlines Countdown Strip */}
      {upcomingDeadlines.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="size-4 text-muted-foreground" />
            <span>Lịch deadline đếm ngược</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {upcomingDeadlines.map((course) => {
              const info = getCountdownInfo(course.deadline)
              const style = COURSE_COLOR_STYLES[course.color]
              return (
                <div
                  key={course.id}
                  className="rounded-xl border border-border bg-card p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={cn('size-2 rounded-full shrink-0', style.dot)} />
                    <span className="truncate text-xs font-medium">{course.name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[11px]',
                        info.status === 'overdue' &&
                          'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
                        (info.status === 'today' || info.status === 'soon') &&
                          'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                      )}
                    >
                      {info.label}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatShortDate(course.deadline)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Courses & Projects List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Danh sách Môn học & Đồ án</h2>
          <div className="flex items-center gap-1.5">
            {(['all', ...COURSE_TYPES] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer',
                  typeFilter === t
                    ? 'border-primary bg-primary text-primary-foreground font-medium'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {t === 'all' ? 'Tất cả' : t}
              </button>
            ))}
          </div>
        </div>

        {visibleCourses.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleCourses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                linkedTasks={tasks.filter((t) => t.courseId === course.id)}
                focusMinutes={focusMinutesByCourse.get(course.id) ?? 0}
                onEdit={(c) => {
                  setEditingCourse(c)
                  setEditorOpen(true)
                }}
                onDelete={setDeletingCourse}
                onAddTaskForCourse={setAddingTaskCourse}
                onStartPomodoroForTask={onStartPomodoroForTask}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={GraduationCap}
            title="Chưa có môn học hay đồ án nào"
            description="Thêm mục mới để theo dõi % tiến độ và đếm ngược deadline."
            action={
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingCourse(null)
                    setEditorOpen(true)
                  }}
                  className="gap-1.5"
                >
                  <Plus className="size-4" />
                  Thêm môn / đồ án
                </Button>
                {courses.length === 0 && (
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
      </div>

      {/* Create / Edit Course Dialog */}
      <CourseEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        course={editingCourse}
      />

      {/* Quick Add Task linked to Course */}
      <TaskEditorDialog
        open={addingTaskCourse !== null}
        onOpenChange={(open) => {
          if (!open) setAddingTaskCourse(null)
        }}
        task={null}
        courses={courses}
        defaultCourseId={addingTaskCourse?.id ?? null}
      />

      {/* Weekly Wrapped Modal */}
      <WeeklyWrappedDialog
        open={wrappedOpen}
        onOpenChange={setWrappedOpen}
        sessions={sessions}
        tasks={tasks}
        courses={courses}
      />

      {/* Delete Course Confirmation */}
      <AlertDialog
        open={deletingCourse !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingCourse(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa &ldquo;{deletingCourse?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Môn học/đồ án này sẽ bị xóa. Các Task từng liên kết vẫn được giữ nguyên (chỉ bỏ gắn
              môn học).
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
