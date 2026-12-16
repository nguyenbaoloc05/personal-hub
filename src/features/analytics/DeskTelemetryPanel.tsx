import * as React from 'react'
import { Activity, Flame, Plus, Trophy, X } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { useData } from '@/store/DataContext'
import { formatMinutesHuman } from '@/lib/date'
import { computeDeskTelemetry } from './telemetryUtils'
import { ManualSessionDialog } from './ManualSessionDialog'
import { cn } from '@/lib/utils'

interface DeskTelemetryPanelProps {
  sessions: PomodoroSession[]
  tasks: Task[]
  courses: Course[]
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-muted/75 border-transparent',
  1: 'bg-primary/25 border-primary/25',
  2: 'bg-primary/45 border-primary/40',
  3: 'bg-primary/70 border-primary/65',
  4: 'bg-primary border-primary',
}

const ROW_LABELS = ['T2', '', 'T4', '', 'T6', '', 'CN']

export function DeskTelemetryPanel({
  sessions,
  tasks,
  courses,
}: DeskTelemetryPanelProps) {
  const { settings } = useData()
  const [manualOpen, setManualOpen] = React.useState(false)
  const [selectedDateKey, setSelectedDateKey] = React.useState<string | null>(null)

  const telemetry = React.useMemo(
    () => computeDeskTelemetry(sessions, settings.dailyFocusGoalMinutes),
    [sessions, settings.dailyFocusGoalMinutes],
  )

  const selectedDayInfo = React.useMemo(() => {
    if (!selectedDateKey) return null
    let displayDate = selectedDateKey
    for (const week of telemetry.weeks) {
      const found = week.days.find((d) => d.dateKey === selectedDateKey)
      if (found) {
        displayDate = found.displayDate
        break
      }
    }
    const daySessions = sessions.filter(
      (s) => s.mode === 'focus' && s.dateKey === selectedDateKey,
    )
    const totalMinutes = daySessions.reduce((sum, s) => sum + s.actualMinutes, 0)
    const taskNames = Array.from(
      new Set(daySessions.map((s) => s.taskTitleSnapshot).filter((t): t is string => Boolean(t))),
    ).slice(0, 3)
    return {
      dateKey: selectedDateKey,
      displayDate,
      totalMinutes,
      count: daySessions.length,
      taskNames,
    }
  }, [selectedDateKey, sessions, telemetry.weeks])

  const remainingToGoal = Math.max(0, telemetry.dailyGoalMinutes - telemetry.todayMinutes)

  return (
    <Card data-testid="desk-telemetry-panel">
      <CardHeader className="pb-4 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="size-4 text-primary shrink-0" />
          <CardTitle className="truncate">Laptop Desk Telemetry</CardTitle>
          <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted-foreground/80">
            12W
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setManualOpen(true)}
          data-testid="add-manual-session-btn"
          className="h-7 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <Plus className="size-3.5" />
          Manual Session
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Flat Telemetry Header: Streak + Today Progress (no nested bordered card) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-center">
          {/* Streak Counter */}
          <div className="flex items-center justify-between gap-3 sm:col-span-5 sm:border-r sm:border-border/70 sm:pr-5">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl',
                  telemetry.currentStreak > 0
                    ? 'bg-primary/12 text-primary'
                    : 'bg-muted/70 text-muted-foreground',
                )}
              >
                <Flame className="size-5" strokeWidth={1.75} />
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  Daily Streak
                </div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span
                    data-testid="daily-streak-count"
                    className="font-mono text-2xl font-semibold tracking-tight tabular-nums"
                  >
                    {telemetry.currentStreak}
                  </span>
                  <span className="text-xs text-muted-foreground">ngày</span>
                </div>
              </div>
            </div>

            <div className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
              <div className="inline-flex items-center gap-1">
                <Trophy className="size-3 text-[var(--accent-secondary)]" />
                Best {telemetry.bestStreak}d
              </div>
              <div className="text-[10px] text-muted-foreground/75">
                Goal {telemetry.dailyGoalMinutes}m
              </div>
            </div>
          </div>

          {/* Today Progress */}
          <div className="flex flex-col justify-center space-y-2 sm:col-span-7 sm:pl-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                Tiến độ hôm nay
              </span>
              <span
                data-testid="daily-streak-progress"
                className={cn(
                  'font-mono text-xs font-semibold tabular-nums',
                  telemetry.todayMet ? 'text-primary' : 'text-foreground',
                )}
              >
                {telemetry.todayMinutes} / {telemetry.dailyGoalMinutes} min
              </span>
            </div>

            <Progress
              value={telemetry.todayProgressPct}
              className="h-1.5"
              indicatorClassName="bg-accent-gradient"
            />

            <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>
                {telemetry.todayMet
                  ? 'Đạt mốc tối thiểu hôm nay'
                  : `Còn thiếu ${remainingToGoal} min`}
              </span>
              <span>{telemetry.todayProgressPct}%</span>
            </div>
          </div>
        </div>

        <Separator className="bg-border/70" />

        {/* 12-Week GitHub-Style Contribution Heatmap */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              12 tuần:{' '}
              <strong className="text-foreground">
                {formatMinutesHuman(telemetry.total12WeekMinutes)}
              </strong>{' '}
              • {telemetry.activeDays12Weeks} ngày hoạt động
            </span>

            {/* Legend */}
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
              <span>Ít</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={cn('size-2.5 rounded-[3px] border', LEVEL_CLASSES[lvl])}
                />
              ))}
              <span>Nhiều</span>
            </div>
          </div>

          <div data-testid="contribution-heatmap" className="overflow-x-auto pb-1">
            <div className="flex min-w-[260px] flex-col gap-1">
              <div className="flex items-center gap-1.5">
                <div className="w-5 shrink-0" aria-hidden="true" />
                <div className="grid flex-1 grid-cols-12 gap-1">
                  {telemetry.weeks.map((week) => (
                    <div
                      key={week.weekStartKey}
                      className="font-mono text-[10px] text-muted-foreground/80 truncate"
                    >
                      {week.monthLabel ?? ''}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-start gap-1.5">
                <div className="grid grid-rows-7 gap-1 w-5 shrink-0">
                  {ROW_LABELS.map((lbl, idx) => (
                    <span
                      key={idx}
                      className="flex h-3.5 items-center font-mono text-[9px] text-muted-foreground/75"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>

                <div className="grid flex-1 grid-cols-12 gap-1">
                  {telemetry.weeks.map((week) => (
                    <div key={week.weekStartKey} className="grid grid-rows-7 gap-1">
                      {week.days.map((cell) => {
                        const isSelected = selectedDateKey === cell.dateKey
                        return (
                          <button
                            key={cell.dateKey}
                            type="button"
                            disabled={cell.isFuture}
                            data-date={cell.dateKey}
                            data-level={cell.level}
                            onClick={() =>
                              setSelectedDateKey((prev) =>
                                prev === cell.dateKey ? null : cell.dateKey,
                              )
                            }
                            title={
                              cell.isFuture
                                ? `${cell.displayDate}`
                                : `${cell.displayDate}: ${cell.minutes} phút${
                                    cell.minutes >= telemetry.dailyGoalMinutes
                                      ? ' • Đạt mục tiêu'
                                      : ''
                                  }`
                            }
                            className={cn(
                              'h-3.5 w-full rounded-[3px] border transition-all',
                              cell.isFuture
                                ? 'border-transparent bg-muted/20 opacity-25 cursor-default'
                                : cn(LEVEL_CLASSES[cell.level], 'cursor-pointer hover:scale-110'),
                              cell.isToday &&
                                !isSelected &&
                                'ring-1 ring-foreground/80 ring-offset-1 ring-offset-card',
                              isSelected &&
                                'ring-2 ring-[var(--accent-secondary)] ring-offset-1 ring-offset-card',
                            )}
                          />
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Selected Day Detail Strip */}
          {selectedDayInfo && (
            <div
              data-testid="heatmap-day-inspector"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/45 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {selectedDayInfo.displayDate}
                </span>
                <span className="font-mono text-primary font-medium tabular-nums">
                  {selectedDayInfo.totalMinutes} phút ({selectedDayInfo.count} phiên)
                </span>
                {selectedDayInfo.taskNames.length > 0 ? (
                  <span className="truncate text-muted-foreground">
                    • {selectedDayInfo.taskNames.join(', ')}
                  </span>
                ) : (
                  <span className="text-muted-foreground">• Chưa có phiên tập trung nào</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                aria-label="Đóng chi tiết ngày"
                className="rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
        </div>
      </CardContent>

      <ManualSessionDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        tasks={tasks}
        courses={courses}
      />
    </Card>
  )
}
