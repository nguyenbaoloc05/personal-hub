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
    const fallback =
      todayTasks.length > 0 ? todayTasks : tasks.filter((t) => !t.completed)
    return sortTasks(fallback).slice(0, 5)
  }, [tasks, todayKey])

  const nearestDeadlineCourse = React.useMemo(() => {
    return courses
      .filter((c) => c.deadline !== null)
      .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0] ?? null
  }, [courses])

  return (
    <div className="space-y-5">
      {/* 1. Now & Next HUD — Top Full-Width Strip */}
      <NowNextHud
        timeBlocks={timeBlocks}
        isFocusLocked={isFocusLocked}
        todayFocusMinutes={todayFocusMinutes}
      />

      {/* Main 2-Column Command Grid (Left: Dock + Operational Controls, Right: Quick Scratchpad) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Main Column */}
        <div className="space-y-5 lg:col-span-8 min-w-0">
          {/* 2. Quick Launch Dock (Work Alt+1..4 & Break Zone) */}
          <QuickLaunchDock
            pomodoroStatus={pomodoro.state.status}
            pomodoroPhase={pomodoro.state.phase}
          />

          {/* Compact Operational Control: Live Pomodoro Strip */}
          <Card>
            <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-lg border font-mono',
                    isFocusLocked
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                      : pomodoro.state.phase === 'break'
                        ? 'border-sky-500/40 bg-sky-500/10 text-sky-500'
                        : 'border-border bg-muted/40 text-muted-foreground',
                  )}
                >
                  <Timer className="size-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg font-semibold tabular-nums leading-none">
                      {formatClock(pomodoro.displayRemainingMs)}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        'font-mono text-[10px] uppercase',
                        pomodoro.state.phase === 'focus'
                          ? 'border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                          : 'border-sky-500/35 text-sky-600 dark:text-sky-400',
                      )}
                    >
                      {pomodoro.state.phase === 'focus' ? 'FOCUS' : 'BREAK'} •{' '}
                      {pomodoro.state.status.toUpperCase()}
                    </Badge>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {pomodoro.selectedTask
                      ? `Task: ${pomodoro.selectedTask.title}`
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

          {/* Laptop Desk Telemetry (12-Week Heatmap + Daily Minimum Streak) */}
          <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />

          {/* Compact Priority Tasks & Nearest Study Deadline */}
          <Card>
            <CardHeader className="pb-2.5 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-muted-foreground" />
                <CardTitle className="text-sm">Ưu tiên hôm nay</CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onOpenQuickCapture}
                  className="h-7 gap-1 px-2 text-xs"
                >
                  <Plus className="size-3" />
                  Quick Capture
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onNavigate('todo')}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Mở To-do
                  <ArrowUpRight className="size-3" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-2">
              {todayPriorityTasks.length > 0 ? (
                todayPriorityTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-border/75 bg-background/50 px-3 py-2 text-xs"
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
                      <span className="truncate font-medium text-foreground">{task.title}</span>
                    </label>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {task.completedPomodoros > 0 && (
                        <span className="font-mono text-[10px] text-amber-600 dark:text-amber-300 tabular-nums">
                          {task.completedPomodoros}p
                        </span>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onStartPomodoroForTask(task)}
                        className="h-6 px-2 font-mono text-[10px] gap-1"
                        title="Chạy Pomodoro cho task này"
                      >
                        <Timer className="size-3" />
                        Focus
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  Không có nhiệm vụ tồn đọng hôm nay. Nhấn{' '}
                  <kbd className="rounded border border-border px-1 font-mono">Ctrl+K</kbd> để thêm
                  nhanh.
                </p>
              )}

              {nearestDeadlineCourse && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/25 px-3 py-2 text-xs">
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
                    className="shrink-0 font-mono text-[11px] font-medium text-amber-600 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    {getCountdownInfo(nearestDeadlineCourse.deadline).label}
                  </button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 3. Right Column: Quick Scratchpad */}
        <div className="lg:col-span-4 min-w-0">
          <QuickScratchpad notes={scratchpadNotes} />
        </div>
      </div>
    </div>
  )
}
