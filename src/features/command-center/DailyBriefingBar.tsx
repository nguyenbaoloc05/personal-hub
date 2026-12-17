import * as React from 'react'
import { AlertTriangle, CheckCircle2, Cpu, Flame, Sparkles, Sun, Sunset, Moon } from 'lucide-react'
import type { NavTab } from '@/db/types'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { computeDeskTelemetry } from '@/features/analytics/telemetryUtils'
import { getTodayKey, toLocalDateKey } from '@/lib/date'
import { cn } from '@/lib/utils'

interface DailyBriefingBarProps {
  onNavigate?: (tab: NavTab) => void
  onOpenWeeklyWrapped?: () => void
}

function getGreetingInfo(hour: number) {
  if (hour >= 5 && hour < 12) return { text: 'Chào buổi sáng', icon: Sun }
  if (hour >= 12 && hour < 18) return { text: 'Chào buổi chiều', icon: Sunset }
  return { text: 'Chào buổi tối', icon: Moon }
}

export function DailyBriefingBar({ onNavigate, onOpenWeeklyWrapped }: DailyBriefingBarProps) {
  const { username } = useAuth()
  const { tasks, sessions, aiTools, settings } = useData()
  const todayKey = getTodayKey()
  const nowDate = new Date()
  const isWeekend = nowDate.getDay() === 0 || nowDate.getDay() === 6
  const greeting = getGreetingInfo(nowDate.getHours())
  const GreetingIcon = greeting.icon

  const stats = React.useMemo(() => {
    const overdue = tasks.filter(
      (t) => !t.completed && t.dueDate !== null && t.dueDate < todayKey,
    ).length
    const dueToday = tasks.filter(
      (t) => !t.completed && t.dueDate !== null && t.dueDate === todayKey,
    ).length
    const doneToday = tasks.filter(
      (t) =>
        t.completed &&
        t.completedAt !== null &&
        toLocalDateKey(new Date(t.completedAt)) === todayKey,
    ).length
    const readyAi = aiTools.filter((a) => a.status === 'ready').length
    const telemetry = computeDeskTelemetry(sessions, settings.dailyFocusGoalMinutes)

    return {
      overdue,
      dueToday,
      doneToday,
      readyAi,
      totalAi: aiTools.length,
      todayMinutes: telemetry.todayMinutes,
      dailyGoal: telemetry.dailyGoalMinutes,
      streak: telemetry.currentStreak,
      todayMet: telemetry.todayMet,
    }
  }, [tasks, sessions, aiTools, settings.dailyFocusGoalMinutes, todayKey])

  return (
    <div
      data-testid="daily-briefing-bar"
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
          <GreetingIcon className="size-4" />
        </span>
        <div className="min-w-0">
          <h1 className="font-heading truncate text-lg font-semibold tracking-tight sm:text-xl">
            {greeting.text},{' '}
            <span className="text-primary">@{username ?? 'engineer'}</span>
          </h1>
          <p className="truncate text-xs text-muted-foreground">
            {stats.dueToday > 0
              ? `Hôm nay còn ${stats.dueToday} việc cần xử lý${stats.doneToday > 0 ? ` • đã xong ${stats.doneToday} việc` : ''}.`
              : stats.doneToday > 0
                ? `Tuyệt vời — bạn đã hoàn thành ${stats.doneToday} nhiệm vụ hôm nay.`
                : 'Lịch hôm nay đang gọn gàng. Nhấn Ctrl+K để ghi nhanh mục tiêu.'}
          </p>
        </div>
      </div>

      {/* Crisp Signal Pills */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isWeekend && onOpenWeeklyWrapped && (
          <button
            type="button"
            onClick={onOpenWeeklyWrapped}
            className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/12 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/20 cursor-pointer"
          >
            <Sparkles className="size-3" />
            <span>Tổng kết tuần</span>
          </button>
        )}

        {stats.overdue > 0 ? (
          <button
            type="button"
            onClick={() => onNavigate?.('todo')}
            className="badge-prio-p1 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium transition-opacity hover:opacity-90 cursor-pointer tabular-nums"
            title="Mở danh sách nhiệm vụ để xử lý hoặc dời hạn sang hôm nay"
          >
            <AlertTriangle className="size-3" />
            <span>{stats.overdue} quá hạn</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/80 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
            <CheckCircle2 className="size-3 text-primary" />
            <span>0 quá hạn</span>
          </span>
        )}

        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] tabular-nums',
            stats.todayMet
              ? 'border-primary/35 bg-primary/10 text-primary font-medium'
              : 'border-border bg-card/80 text-foreground',
          )}
          title={`Streak hiện tại: ${stats.streak} ngày liên tiếp`}
        >
          <Flame className={cn('size-3', stats.streak > 0 ? 'text-primary' : 'text-muted-foreground')} />
          <span>
            {stats.todayMinutes}/{stats.dailyGoal}m • {stats.streak}d
          </span>
        </span>

        {stats.totalAi > 0 && (
          <button
            type="button"
            onClick={() => onNavigate?.('ai')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/80 px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-ring/50 hover:text-foreground cursor-pointer tabular-nums"
            title="Mở AI Workbench"
          >
            <Cpu className="size-3 text-[var(--accent-secondary)]" />
            <span>
              AI {stats.readyAi}/{stats.totalAi}
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
