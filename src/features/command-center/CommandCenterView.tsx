import * as React from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { EmptyState } from '@/components/ui/empty-state'
import type {
  Course,
  NavTab,
  PomodoroSession,
  ScratchpadNote,
  Task,
  TimeBlock,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { isTaskInFilter, PRIORITY_META, sortTasks } from '@/features/todo/taskUtils'
import { formatClock, getCountdownInfo, getTodayKey } from '@/lib/date'
import { NowNextHud } from './NowNextHud'
import { DailyBriefingBar } from './DailyBriefingBar'
import { QuickLaunchDock } from './QuickLaunchDock'
import { QuickScratchpad } from './QuickScratchpad'
import { DeskTelemetryPanel } from '@/features/analytics/DeskTelemetryPanel'
import { cn } from '@/lib/utils'

interface CommandCenterViewProps {
  tasks: Task[]
  courses: Course[]
  sessions: PomodoroSession[]
  timeBlocks: TimeBlock[]
  scratchpadNotes: ScratchpadNote[]
  onNavigate: (tab: NavTab) => void
  onOpenQuickCapture: () => void
  onStartPomodoroForTask: (task: Task) => void
}

export function CommandCenterView({
  tasks,
  courses,
  sessions,
  timeBlocks,
  scratchpadNotes,
  onNavigate,
  onOpenQuickCapture,
  onStartPomodoroForTask,
}: CommandCenterViewProps) {
  const pomodoro = usePomodoro()
  const { toggleTaskCompleted } = useData()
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

  const todayPriorityTasks = React.useMemo(() => {
    const todayTasks = tasks.filter((t) => isTaskInFilter(t, 'today', todayKey))
    const fallback = todayTasks.length > 0 ? todayTasks : tasks.filter((t) => !t.completed)
    return sortTasks(fallback).slice(0, 5)
  }, [tasks, todayKey])

  const nearestDeadlineCourse = React.useMemo(() => {
    return (
      courses
        .filter((c) => c.deadline !== null)
        .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0] ?? null
    )
  }, [courses])

  return (
    <div className="space-y-5">
      {/* 0. Daily Focus Briefing */}
      <DailyBriefingBar onNavigate={onNavigate} />

      {/* 1. Now & Next HUD */}
      <NowNextHud
        timeBlocks={timeBlocks}
        isFocusLocked={isFocusLocked}
        todayFocusMinutes={todayFocusMinutes}
      />

      {/* Main 2-Column Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Main Column */}
        <div className="space-y-5 lg:col-span-8 min-w-0">
          {/* 2. Quick Launch Dock */}
          <QuickLaunchDock
            pomodoroStatus={pomodoro.state.status}
            pomodoroPhase={pomodoro.state.phase}
          />

          {/* Compact Operational Control: Live Pomodoro Strip */}
          <Card>
            <CardContent className="p-5 sm:px-6 flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl',
                    isFocusLocked
                      ? 'bg-primary/15 text-primary'
                      : pomodoro.state.phase === 'break'
                        ? 'bg-[color-mix(in_srgb,var(--accent-secondary)_16%,transparent)] text-[var(--accent-secondary)]'
                        : 'bg-muted/70 text-muted-foreground',
                  )}
                >
                  <Timer className="size-4.5" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xl font-semibold tabular-nums leading-none">
                      {formatClock(pomodoro.displayRemainingMs)}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'font-mono text-[10px] uppercase',
                        pomodoro.state.phase === 'focus'
                          ? 'border-primary/35 text-primary'
                          : 'border-[color-mix(in_srgb,var(--accent-secondary)_40%,transparent)] text-[var(--accent-secondary)]',
                      )}
                    >
                      {pomodoro.state.phase === 'focus' ? 'Focus' : 'Break'} •{' '}
                      {pomodoro.state.status}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {pomodoro.selectedTask
                      ? pomodoro.selectedTask.title
                      : 'Chưa gắn task — chạy Focus sẽ tự khóa Break Zone'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={() => void pomodoro.toggleStartPause()}
                  className="h-8 gap-1.5 text-xs"
                  data-testid="hud-pomodoro-toggle"
                >
                  {pomodoro.state.status === 'running' ? (
                    <>
                      <Pause className="size-3.5" />
                      Tạm dừng
                    </>
                  ) : (
                    <>
                      <Play className="size-3.5" />
                      {pomodoro.state.phase === 'focus' ? 'Chạy Focus' : 'Chạy Break'}
                    </>
                  )}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void pomodoro.switchPhase(
                      pomodoro.state.phase === 'focus' ? 'break' : 'focus',
                    )
                  }
                  className="h-8 font-mono text-[11px]"
                  data-testid="hud-pomodoro-phase"
                >
                  {pomodoro.state.phase === 'focus' ? 'Sang Break' : 'Sang Focus'}
                </Button>

                {pomodoro.state.status !== 'idle' && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void pomodoro.reset()}
                    aria-label="Đặt lại Pomodoro"
                    title="Đặt lại"
                  >
                    <RotateCcw className="size-3.5" />
                  </Button>
                )}

                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => void pomodoro.setFocusMode(true)}
                  aria-label="Mở Focus Mode"
                  title="Focus Mode"
                >
                  <Maximize2 className="size-3.5" />
                </Button>

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onNavigate('pomodoro')}
                  className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Chi tiết
                  <ArrowUpRight className="size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* 3. Laptop Desk Telemetry */}
          <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />

          {/* 4. Priority Tasks (clean hairline-divided rows, no nested boxes) */}
          <Card>
            <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-muted-foreground" />
                <CardTitle>Ưu tiên hôm nay</CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={onOpenQuickCapture}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Plus className="size-3.5" />
                  Quick Capture
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onNavigate('todo')}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Mở To-do
                  <ArrowUpRight className="size-3.5" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {todayPriorityTasks.length > 0 ? (
                <div className="divide-y divide-border/60">
                  {todayPriorityTasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs first:pt-1 last:pb-1"
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                        <Checkbox
                          checked={task.completed}
                          onCheckedChange={() => void toggleTaskCompleted(task.id)}
                        />
                        <Badge
                          variant="outline"
                          className={cn(
                            'px-1.5 py-0 font-mono text-[10px]',
                            PRIORITY_META[task.priority].badgeClass,
                          )}
                        >
                          {task.priority}
                        </Badge>
                        <span className="truncate text-sm font-medium text-foreground">
                          {task.title}
                        </span>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        {task.completedPomodoros > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                            {task.completedPomodoros}p
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => onStartPomodoroForTask(task)}
                          className="h-7 px-2 font-mono text-[11px] gap-1 text-muted-foreground hover:text-primary"
                          title="Chạy Pomodoro cho task này"
                        >
                          <Timer className="size-3" />
                          Focus
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={CheckCircle2}
                  title="Không còn nhiệm vụ tồn đọng hôm nay"
                  description="Nhấn Ctrl+K để thêm nhanh công việc mới."
                />
              )}

              {nearestDeadlineCourse && (
                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarClock className="size-3.5 shrink-0 text-amber-500" />
                    <span className="truncate text-muted-foreground">
                      Deadline gần nhất:{' '}
                      <strong className="text-foreground">{nearestDeadlineCourse.name}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('study')}
                    className="shrink-0 font-mono text-[11px] font-medium text-amber-600 dark:text-amber-300 tabular-nums hover:underline cursor-pointer"
                  >
                    {getCountdownInfo(nearestDeadlineCourse.deadline).label}
                  </button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Quick Scratchpad */}
        <div className="lg:col-span-4 min-w-0">
          <QuickScratchpad notes={scratchpadNotes} />
        </div>
      </div>
    </div>
  )
}
