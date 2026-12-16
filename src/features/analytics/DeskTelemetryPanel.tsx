import * as React from 'react'
import { Activity, Flame, Plus, Trophy } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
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
  0: 'bg-muted/75 border-border/50',
  1: 'bg-emerald-500/25 border-emerald-500/30',
  2: 'bg-emerald-500/45 border-emerald-500/45',
  3: 'bg-emerald-500/70 border-emerald-500/65',
  4: 'bg-emerald-500 border-emerald-400',
}

const ROW_LABELS = ['T2', '', 'T4', '', 'T6', '', 'CN']

export function DeskTelemetryPanel({
  sessions,
  tasks,
  courses,
}: DeskTelemetryPanelProps) {
  const { settings } = useData()
  const [manualOpen, setManualOpen] = React.useState(false)

  const telemetry = React.useMemo(
    () => computeDeskTelemetry(sessions, settings.dailyFocusGoalMinutes),
    [sessions, settings.dailyFocusGoalMinutes],
  )

  const remainingToGoal = Math.max(0, telemetry.dailyGoalMinutes - telemetry.todayMinutes)

  return (
    <Card data-testid="desk-telemetry-panel">
      <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="size-4 text-emerald-500 shrink-0" />
          <CardTitle className="text-sm truncate">Laptop Desk Telemetry</CardTitle>
          <Badge
            variant="outline"
            className="hidden sm:inline-flex font-mono text-[10px] uppercase text-muted-foreground"
          >
            12W HEATMAP
          </Badge>
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setManualOpen(true)}
          data-testid="add-manual-session-btn"
          className="h-7 gap-1 px-2.5 text-xs"
        >
          <Plus className="size-3.5" />
          Manual Session
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Daily Minimum Streak + Today's Goal Progress */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 rounded-xl border border-border/80 bg-muted/20 p-3.5">
          {/* Streak Counter */}
          <div className="flex items-center justify-between gap-3 sm:col-span-5 sm:border-r sm:border-border/70 sm:pr-4">
            <div className="flex items-center gap-2.5">
              <div
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-lg border',
                  telemetry.currentStreak > 0
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-500'
                    : 'border-border bg-muted text-muted-foreground',
                )}
              >
                <Flame className="size-5" />
              </div>
              <div>
                <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  DAILY MINIMUM STREAK
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    data-testid="daily-streak-count"
                    className="font-mono text-2xl font-semibold tracking-tight tabular-nums"
                  >
                    {telemetry.currentStreak}
                  </span>
                  <span className="text-xs text-muted-foreground">ngày liên tiếp</span>
                </div>
              </div>
            </div>

            <div className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
              <div className="inline-flex items-center gap-1">
                <Trophy className="size-3 text-amber-500" />
                Best {telemetry.bestStreak}d
              </div>
              <div className="text-[10px]">Goal {telemetry.dailyGoalMinutes}m</div>
            </div>
          </div>

          {/* Today Progress */}
          <div className="flex flex-col justify-center space-y-2 sm:col-span-7 sm:pl-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                TIẾN ĐỘ HÔM NAY
              </span>
              <span
                data-testid="daily-streak-progress"
                className={cn(
                  'font-mono text-xs font-semibold tabular-nums',
                  telemetry.todayMet
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-foreground',
                )}
              >
                {telemetry.todayMinutes} / {telemetry.dailyGoalMinutes} min
              </span>
            </div>

            <Progress
              value={telemetry.todayProgressPct}
              className="h-2"
              indicatorClassName={telemetry.todayMet ? 'bg-emerald-500' : 'bg-sky-500'}
            />

            <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>
                {telemetry.todayMet
                  ? 'Đã đạt mục tiêu tối thiểu hôm nay ✓'
                  : `Còn thiếu ${remainingToGoal} min để đạt mốc`}
              </span>
              <span>{telemetry.todayProgressPct}%</span>
            </div>
          </div>
        </div>

        {/* 12-Week GitHub-Style Contribution Heatmap */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
              12 tuần gần nhất: <strong className="text-foreground">{formatMinutesHuman(telemetry.total12WeekMinutes)}</strong> ({telemetry.activeDays12Weeks} ngày hoạt động)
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

          <div
            data-testid="contribution-heatmap"
            className="overflow-x-auto pb-1"
          >
            <div className="flex min-w-[260px] flex-col gap-1">
              {/* Month Header Row — aligned identically with 12-col week grid */}
              <div className="flex items-center gap-1.5">
                <div className="w-5 shrink-0" aria-hidden="true" />
                <div className="grid flex-1 grid-cols-12 gap-1">
                  {telemetry.weeks.map((week) => (
                    <div
                      key={week.weekStartKey}
                      className="font-mono text-[10px] text-muted-foreground truncate"
                    >
                      {week.monthLabel ?? ''}
                    </div>
                  ))}
                </div>
              </div>

              {/* Grid Body: 7 day rows x 12 equal week columns */}
              <div className="flex items-start gap-1.5">
                {/* Weekday labels */}
                <div className="grid grid-rows-7 gap-1 w-5 shrink-0">
                  {ROW_LABELS.map((lbl, idx) => (
                    <span
                      key={idx}
                      className="flex h-3.5 items-center font-mono text-[9px] text-muted-foreground"
                    >
                      {lbl}
                    </span>
                  ))}
                </div>

                {/* 12 Equal Week Columns */}
                <div className="grid flex-1 grid-cols-12 gap-1">
                  {telemetry.weeks.map((week) => (
                    <div key={week.weekStartKey} className="grid grid-rows-7 gap-1">
                      {week.days.map((cell) => (
                        <div
                          key={cell.dateKey}
                          data-date={cell.dateKey}
                          data-level={cell.level}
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
                            'h-3.5 w-full rounded-[3px] border transition-colors',
                            cell.isFuture
                              ? 'border-transparent bg-muted/20 opacity-30'
                              : LEVEL_CLASSES[cell.level],
                            cell.isToday && 'ring-1 ring-foreground/80 ring-offset-1 ring-offset-card',
                          )}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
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
