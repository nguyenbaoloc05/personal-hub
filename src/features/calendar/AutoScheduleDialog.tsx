import * as React from 'react'
import {
  CalendarCheck2,
  Clock,
  Info,
  Sparkles,
  Wand2,
} from 'lucide-react'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import type { CalendarEvent, Task, TimeBlock } from '@/db/types'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import { formatShortDate } from '@/lib/date'
import { CATEGORY_META, PRIORITY_META } from '@/features/todo/taskUtils'
import {
  DEFAULT_AUTO_SCHEDULE_OPTIONS,
  generateAutoSchedule,
} from './autoScheduler'
import { cn } from '@/lib/utils'

interface AutoScheduleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tasks: Task[]
  calendarEvents: CalendarEvent[]
  timeBlocks: TimeBlock[]
}

const BUFFER_PRESETS = [0, 5, 10, 15] as const

export function AutoScheduleDialog({
  open,
  onOpenChange,
  tasks,
  calendarEvents,
  timeBlocks,
}: AutoScheduleDialogProps) {
  const { createCalendarEvent } = useData()
  const { toast } = useToast()

  const [workStart, setWorkStart] = React.useState(DEFAULT_AUTO_SCHEDULE_OPTIONS.workStart)
  const [workEnd, setWorkEnd] = React.useState(DEFAULT_AUTO_SCHEDULE_OPTIONS.workEnd)
  const [breakBuffer, setBreakBuffer] = React.useState<number>(
    DEFAULT_AUTO_SCHEDULE_OPTIONS.breakBufferMinutes,
  )
  const [onlyDueTodayOrOverdue, setOnlyDueTodayOrOverdue] = React.useState(false)
  const [deselectedIds, setDeselectedIds] = React.useState<Set<string>>(() => new Set())
  const [applying, setApplying] = React.useState(false)
  const [anchorNow, setAnchorNow] = React.useState(() => new Date())

  React.useEffect(() => {
    if (open) {
      setAnchorNow(new Date())
      setDeselectedIds(new Set())
    }
  }, [open])

  const plan = React.useMemo(
    () =>
      generateAutoSchedule(tasks, calendarEvents, timeBlocks, anchorNow, {
        workStart,
        workEnd,
        breakBufferMinutes: breakBuffer,
        onlyDueTodayOrOverdue,
      }),
    [tasks, calendarEvents, timeBlocks, anchorNow, workStart, workEnd, breakBuffer, onlyDueTodayOrOverdue],
  )

  const selectedBlocks = React.useMemo(
    () => plan.proposedBlocks.filter((b) => !deselectedIds.has(b.taskId)),
    [plan.proposedBlocks, deselectedIds],
  )

  const toggleBlockSelection = (taskId: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId)
      else next.add(taskId)
      return next
    })
  }

  const handleApply = async () => {
    if (selectedBlocks.length === 0 || applying) return
    setApplying(true)
    try {
      await Promise.all(
        selectedBlocks.map((block) =>
          createCalendarEvent({
            title: block.taskTitle,
            description: `Tự xếp lịch từ Nhiệm vụ (${block.priority} • ${block.category}) [task:${block.taskId}]`,
            location: '',
            startAt: block.startAtIso,
            endAt: block.endAtIso,
            allDay: false,
            color: 'auto',
            recurrence: 'none',
            recurrenceDays: [],
            recurrenceUntil: null,
            reminders: [10],
          }),
        ),
      )

      const totalMins = selectedBlocks.reduce((s, b) => s + b.durationMinutes, 0)
      toast({
        title: `Đã xếp ${selectedBlocks.length} khung giờ vào Lịch hôm nay`,
        description: `Tổng ${totalMins} phút với nhãn màu Tự xếp lịch (nhắc trước 10p).`,
        variant: 'success',
      })
      onOpenChange(false)
    } finally {
      setApplying(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-testid="auto-schedule-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="size-4 text-primary" />
            Tự xếp lịch hôm nay (Smart Auto-Scheduler)
          </DialogTitle>
          <DialogDescription>
            Tự động tìm khoảng trống quanh các lịch cố định hôm nay và sắp xếp task theo ưu tiên P1→P4, deadline gần nhất &amp; thời lượng dự kiến.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Configurable Work Window & Buffer */}
          <div className="rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/20 p-3 space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="auto-work-start" className="text-[11px] text-muted-foreground">
                  Bắt đầu ngày
                </Label>
                <Input
                  id="auto-work-start"
                  type="time"
                  value={workStart}
                  onChange={(e) => setWorkStart(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="auto-work-end" className="text-[11px] text-muted-foreground">
                  Kết thúc ngày
                </Label>
                <Input
                  id="auto-work-end"
                  type="time"
                  value={workEnd}
                  onChange={(e) => setWorkEnd(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="col-span-2 sm:col-span-1 space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Nghỉ giữa block
                </span>
                <div className="flex gap-1">
                  {BUFFER_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setBreakBuffer(mins)}
                      className={cn(
                        'h-8 flex-1 rounded-lg border font-mono text-[11px] transition-colors cursor-pointer',
                        breakBuffer === mins
                          ? 'border-primary bg-primary text-primary-foreground font-semibold'
                          : 'border-border bg-background/70 text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {mins}p
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 dark:border-white/[0.05] pt-2.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-muted-foreground">
                <Switch
                  checked={onlyDueTodayOrOverdue}
                  onCheckedChange={setOnlyDueTodayOrOverdue}
                  aria-label="Chỉ xếp task hôm nay hoặc quá hạn"
                />
                <span>Chỉ xếp task hôm nay / quá hạn</span>
              </label>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {plan.busyIntervalsCount} lịch cố định • {plan.freeGapsCount} khoảng trống
              </span>
            </div>
          </div>

          {/* Preview List */}
          {plan.proposedBlocks.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Xem trước các khung giờ sẽ tạo ({selectedBlocks.length}/{plan.proposedBlocks.length})
                </span>
                <span className="font-mono text-[11px] text-primary tabular-nums">
                  Tổng {selectedBlocks.reduce((s, b) => s + b.durationMinutes, 0)} phút
                </span>
              </div>

              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {plan.proposedBlocks.map((block) => {
                  const checked = !deselectedIds.has(block.taskId)
                  return (
                    <label
                      key={block.taskId}
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-2.5 transition-all duration-150 cursor-pointer',
                        checked
                          ? 'border-cyan-500/35 bg-cyan-500/[0.06]'
                          : 'border-border/70 bg-muted/20 opacity-55',
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleBlockSelection(block.taskId)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-foreground break-words">
                            {block.taskTitle}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-background/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-cyan-600 dark:text-cyan-400 tabular-nums shrink-0">
                            <Clock className="size-3" />
                            {block.startTime} – {block.endTime}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <Badge
                            variant="outline"
                            className={cn('px-1.5 py-0 font-mono text-[10px]', PRIORITY_META[block.priority].badgeClass)}
                          >
                            {block.priority}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn('px-1.5 py-0 text-[10px]', CATEGORY_META[block.category].badgeClass)}
                          >
                            {block.category}
                          </Badge>
                          <span className="font-mono text-muted-foreground tabular-nums">
                            {block.durationMinutes}p
                          </span>
                          {block.dueDate && (
                            <span className="font-mono text-muted-foreground tabular-nums">
                              • Hạn {formatShortDate(block.dueDate)}
                            </span>
                          )}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-muted/15 px-4 py-6 text-center space-y-1.5">
              <Sparkles className="mx-auto size-5 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">
                Không có task mới nào xếp được trong khung giờ còn lại
              </p>
              <p className="text-xs text-muted-foreground">
                Tất cả task phù hợp đã nằm trên lịch hôm nay, đã hoàn thành, hoặc đã hết khung giờ làm việc ({workStart}–{workEnd}).
              </p>
            </div>
          )}

          {plan.unscheduledTasks.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                Còn <strong>{plan.unscheduledTasks.length}</strong> task chưa đủ khoảng trống hôm nay (vd:{' '}
                {plan.unscheduledTasks
                  .slice(0, 2)
                  .map((u) => u.task.title)
                  .join(', ')}
                {plan.unscheduledTasks.length > 2 ? '…' : ''}).
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button
            type="button"
            disabled={selectedBlocks.length === 0 || applying}
            onClick={() => void handleApply()}
            data-testid="auto-schedule-apply-btn"
            className="gap-1.5"
          >
            <CalendarCheck2 className="size-4" />
            {applying
              ? 'Đang lưu vào Lịch...'
              : `Áp dụng vào Lịch (${selectedBlocks.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
