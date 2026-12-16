import * as React from 'react'
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import type { Course, Task } from '@/db/types'
import { useData } from '@/store/DataContext'
import { formatMinutesHuman, formatShortDate, getCountdownInfo } from '@/lib/date'
import { COURSE_COLOR_STYLES, computeCourseProgress } from './courseUtils'
import { cn } from '@/lib/utils'

interface CourseCardProps {
  course: Course
  linkedTasks: Task[]
  focusMinutes: number
  onEdit: (course: Course) => void
  onDelete: (course: Course) => void
  onAddTaskForCourse: (course: Course) => void
  onStartPomodoroForTask: (task: Task) => void
}

export function CourseCard({
  course,
  linkedTasks,
  focusMinutes,
  onEdit,
  onDelete,
  onAddTaskForCourse,
  onStartPomodoroForTask,
}: CourseCardProps) {
  const { toggleMilestone, toggleTaskCompleted, updateCourse } = useData()
  const [expanded, setExpanded] = React.useState(false)
  const colorStyle = COURSE_COLOR_STYLES[course.color]
  const progress = computeCourseProgress(course, linkedTasks)
  const countdown = getCountdownInfo(course.deadline)

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4 sm:p-5 space-y-3.5">
        {/* Top Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn('size-2.5 rounded-full shrink-0', colorStyle.dot)} />
              <Badge variant="outline" className={colorStyle.softBadge}>
                {course.type}
              </Badge>
              {course.code && (
                <span className="font-mono text-xs text-muted-foreground">{course.code}</span>
              )}
            </div>
            <h3 className="mt-1.5 text-base font-semibold leading-snug break-words">
              {course.name}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => onEdit(course)}
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label={`Chỉnh sửa ${course.name}`}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={() => onDelete(course)}
              className="size-7 text-muted-foreground hover:text-destructive"
              aria-label={`Xóa ${course.name}`}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>

        {/* Countdown & Focus Time */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge
            variant="outline"
            className={cn(
              'gap-1 font-normal',
              countdown.status === 'overdue' &&
                'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
              countdown.status === 'today' &&
                'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
              countdown.status === 'soon' &&
                'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
            )}
          >
            <CalendarClock className="size-3" />
            {countdown.label}
            {course.deadline ? ` (${formatShortDate(course.deadline)})` : ''}
          </Badge>

          <Badge variant="secondary" className="gap-1 font-normal tabular-nums">
            <Timer className="size-3 text-emerald-500" />
            {formatMinutesHuman(focusMinutes)} tập trung
          </Badge>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {course.progressMode === 'auto'
                ? progress.totalItems > 0
                  ? `Tự động • ${progress.completedItems}/${progress.totalItems} mục`
                  : 'Tự động • Chưa có mục nào'
                : 'Tiến độ chỉnh tay'}
            </span>
            <span className="font-semibold tabular-nums">{progress.percent}%</span>
          </div>
          <Progress value={progress.percent} indicatorClassName={colorStyle.bar} />

          {course.progressMode === 'manual' && (
            <div className="pt-1.5">
              <Slider
                min={0}
                max={100}
                step={5}
                value={[course.manualProgress]}
                onValueChange={(vals) =>
                  void updateCourse(course.id, { manualProgress: vals[0] ?? 0 })
                }
                aria-label={`Chỉnh tiến độ ${course.name}`}
              />
            </div>
          )}
        </div>

        {course.notes && (
          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {course.notes}
          </p>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            <span>
              Mốc ({course.milestones.length}) & Tasks ({linkedTasks.length})
            </span>
          </button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => onAddTaskForCourse(course)}
            className="h-7 px-2 text-xs gap-1"
          >
            <Plus className="size-3.5" />
            Thêm task
          </Button>
        </div>

        {/* Expandable Milestones + Linked Tasks */}
        {expanded && (
          <div className="space-y-3 border-t border-border/70 pt-3">
            {course.milestones.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Mốc hoàn thành
                </div>
                {course.milestones.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 text-xs cursor-pointer py-0.5"
                  >
                    <Checkbox
                      checked={m.completed}
                      onCheckedChange={() => void toggleMilestone(course.id, m.id)}
                    />
                    <span
                      className={cn(
                        'break-words',
                        m.completed && 'line-through text-muted-foreground',
                      )}
                    >
                      {m.title}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {linkedTasks.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Tasks liên kết
                </div>
                {linkedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 text-xs py-0.5"
                  >
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <Checkbox
                        checked={task.completed}
                        onCheckedChange={() => void toggleTaskCompleted(task.id)}
                      />
                      <span
                        className={cn(
                          'truncate',
                          task.completed && 'line-through text-muted-foreground',
                        )}
                      >
                        {task.title}
                      </span>
                    </label>
                    {!task.completed && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onStartPomodoroForTask(task)}
                        className="h-6 px-1.5 text-[11px] shrink-0"
                        title="Chạy Pomodoro cho task này"
                      >
                        <Timer className="size-3" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {course.milestones.length === 0 && linkedTasks.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Chưa có mốc hoàn thành hay task nào gắn với mục này.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
