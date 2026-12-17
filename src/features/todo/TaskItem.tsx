import * as React from 'react'
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Course, Task } from '@/db/types'
import { useData } from '@/store/DataContext'
import { diffDaysFromToday, formatShortDate } from '@/lib/date'
import { CATEGORY_META, PRIORITY_META } from './taskUtils'
import { COURSE_COLOR_STYLES } from '@/features/study/courseUtils'
import { cn } from '@/lib/utils'

interface TaskItemProps {
  task: Task
  course?: Course
  isActivePomodoroTask: boolean
  onEdit: (task: Task) => void
  onDelete: (task: Task) => void
  onStartPomodoro: (task: Task) => void
}

export function TaskItem({
  task,
  course,
  isActivePomodoroTask,
  onEdit,
  onDelete,
  onStartPomodoro,
}: TaskItemProps) {
  const { addSubtask, deleteSubtask, toggleSubtask, toggleTaskCompleted } = useData()
  const [expanded, setExpanded] = React.useState(false)
  const [quickSubtask, setQuickSubtask] = React.useState('')

  const completedSubtasks = task.subtasks.filter((s) => s.completed).length
  const totalSubtasks = task.subtasks.length

  const isOverdue = !task.completed && task.dueDate !== null && diffDaysFromToday(task.dueDate) < 0
  const isDueToday = !task.completed && task.dueDate !== null && diffDaysFromToday(task.dueDate) === 0

  const handleQuickSubtaskAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickSubtask.trim()) return
    await addSubtask(task.id, quickSubtask)
    setQuickSubtask('')
  }

  return (
    <div
      className={cn(
        'group rounded-xl border bg-card p-3.5 transition-colors',
        isActivePomodoroTask
          ? 'border-primary/45 bg-primary/[0.05]'
          : 'border-border hover:border-border/80 hover:bg-accent/20',
        task.completed && 'opacity-70',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="pt-0.5">
          <Checkbox
            checked={task.completed}
            onCheckedChange={() => void toggleTaskCompleted(task.id)}
            aria-label={`Đánh dấu hoàn thành ${task.title}`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onEdit(task)}
              className={cn(
                'text-left text-sm font-medium leading-snug break-words cursor-pointer hover:underline underline-offset-4',
                task.completed && 'line-through text-muted-foreground',
              )}
            >
              {task.title}
            </button>

            {/* Quick action buttons */}
            <div className="flex items-center gap-1 shrink-0">
              {!task.completed && (
                <Button
                  type="button"
                  size="sm"
                  variant={isActivePomodoroTask ? 'default' : 'ghost'}
                  onClick={() => onStartPomodoro(task)}
                  className="h-7 px-2 text-xs gap-1"
                  title="Tập trung Pomodoro cho task này"
                >
                  <Timer className="size-3.5" />
                  <span className="hidden sm:inline">
                    {isActivePomodoroTask ? 'Đang chạy' : 'Focus'}
                  </span>
                </Button>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => onEdit(task)}
                className="size-7 text-muted-foreground hover:text-foreground"
                aria-label="Chỉnh sửa task"
              >
                <Pencil className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => onDelete(task)}
                className="size-7 text-muted-foreground hover:text-destructive"
                aria-label="Xóa task"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {task.notes && (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground leading-relaxed">
              {task.notes}
            </p>
          )}

          {/* Metadata pills */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className={PRIORITY_META[task.priority].badgeClass}>
              {task.priority}
            </Badge>

            <Badge variant="outline" className={CATEGORY_META[task.category].badgeClass}>
              {task.category}
            </Badge>

            {task.dueDate && (
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 font-normal',
                  isOverdue && 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
                  isDueToday &&
                    'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                )}
              >
                <Calendar className="size-3" />
                {isOverdue ? `Quá hạn (${formatShortDate(task.dueDate)})` : formatShortDate(task.dueDate)}
              </Badge>
            )}

            {course && (
              <Badge variant="outline" className={COURSE_COLOR_STYLES[course.color].softBadge}>
                <span className={cn('size-1.5 rounded-full', COURSE_COLOR_STYLES[course.color].dot)} />
                <span className="max-w-[140px] truncate">{course.code || course.name}</span>
              </Badge>
            )}

            {task.completedPomodoros > 0 && (
              <Badge
                variant="outline"
                className="gap-1 border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 tabular-nums"
                title={`Đã hoàn thành ${task.completedPomodoros} phiên Pomodoro`}
              >
                <Timer className="size-3" />
                {task.completedPomodoros} phiên
              </Badge>
            )}

            {task.estimatedMinutes && (
              <Badge
                variant="outline"
                className="gap-1 font-mono text-[10.5px] text-muted-foreground tabular-nums"
                title={`Thời lượng dự kiến: ${task.estimatedMinutes} phút`}
              >
                <Clock className="size-2.5" />
                ~{task.estimatedMinutes}p
              </Badge>
            )}

            {totalSubtasks > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer tabular-nums"
              >
                {expanded ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
                <ListChecks className="size-3" />
                {completedSubtasks}/{totalSubtasks}
              </button>
            )}
          </div>

          {/* Expandable Subtasks */}
          {expanded && (
            <div className="mt-3 space-y-2 border-t border-border/70 pt-2.5">
              <div className="space-y-1.5">
                {task.subtasks.map((sub) => (
                  <div key={sub.id} className="flex items-center justify-between gap-2 text-xs">
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <Checkbox
                        checked={sub.completed}
                        onCheckedChange={() => void toggleSubtask(task.id, sub.id)}
                      />
                      <span
                        className={cn(
                          'break-words',
                          sub.completed && 'line-through text-muted-foreground',
                        )}
                      >
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void deleteSubtask(task.id, sub.id)}
                      className="rounded p-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                      aria-label="Xóa subtask"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
              <form onSubmit={handleQuickSubtaskAdd} className="flex gap-1.5">
                <Input
                  value={quickSubtask}
                  onChange={(e) => setQuickSubtask(e.target.value)}
                  placeholder="Thêm subtask nhanh..."
                  className="h-7 text-xs"
                />
                <Button type="submit" size="sm" variant="secondary" className="h-7 px-2">
                  <Plus className="size-3.5" />
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
