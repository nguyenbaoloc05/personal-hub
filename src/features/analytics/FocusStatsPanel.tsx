import * as React from 'react'
import { Check, Clock, Copy, Flame, GraduationCap, PieChart, Timer, TrendingUp } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { TASK_CATEGORIES, type Course, type PomodoroSession, type Task, type TaskCategory } from '@/db/types'
import {
  addDaysToKey,
  formatMinutesHuman,
  formatShortDate,
  formatWeekdayShort,
  getCountdownInfo,
  getLast7DaysKeys,
  getStartOfWeekKey,
  getTodayKey,
  toLocalDateKey,
} from '@/lib/date'
import { computeCourseProgress } from '@/features/study/courseUtils'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface FocusStatsPanelProps {
  sessions: PomodoroSession[]
  courses: Course[]
  tasks: Task[]
}

const CATEGORY_BAR_COLOR: Record<TaskCategory | 'Tự do', string> = {
  'Học tập': '#6366f1',
  'Đồ án': '#8b5cf6',
  'Công việc': '#10b981',
  'Cá nhân': '#f59e0b',
  'Tự do': '#64748b',
}

export function FocusStatsPanel({ sessions, courses, tasks }: FocusStatsPanelProps) {
  const { toast } = useToast()
  const [copiedReport, setCopiedReport] = React.useState(false)
  const todayKey = getTodayKey()
  const weekStartKey = getStartOfWeekKey()
  const prevWeekStartKey = addDaysToKey(weekStartKey, -7)
  const prevWeekEndKey = addDaysToKey(weekStartKey, -1)
  const last7Keys = React.useMemo(() => getLast7DaysKeys(), [])

  const focusSessions = React.useMemo(
    () => sessions.filter((s) => s.mode === 'focus'),
    [sessions],
  )

  const todayStats = React.useMemo(() => {
    const list = focusSessions.filter((s) => s.dateKey === todayKey)
    return {
      minutes: list.reduce((sum, s) => sum + s.actualMinutes, 0),
      count: list.length,
    }
  }, [focusSessions, todayKey])

  const weekStats = React.useMemo(() => {
    const list = focusSessions.filter((s) => s.dateKey >= weekStartKey && s.dateKey <= todayKey)
    const prevList = focusSessions.filter(
      (s) => s.dateKey >= prevWeekStartKey && s.dateKey <= prevWeekEndKey,
    )
    const minutes = list.reduce((sum, s) => sum + s.actualMinutes, 0)
    const prevMinutes = prevList.reduce((sum, s) => sum + s.actualMinutes, 0)
    const deltaPct =
      prevMinutes > 0 ? Math.round(((minutes - prevMinutes) / prevMinutes) * 100) : null
    return {
      minutes,
      count: list.length,
      prevMinutes,
      deltaPct,
    }
  }, [focusSessions, weekStartKey, prevWeekStartKey, prevWeekEndKey, todayKey])

  const avgCourseProgress = React.useMemo(() => {
    if (courses.length === 0) return 0
    const total = courses.reduce((sum, course) => {
      const linked = tasks.filter((t) => t.courseId === course.id)
      return sum + computeCourseProgress(course, linked).percent
    }, 0)
    return Math.round(total / courses.length)
  }, [courses, tasks])

  const dailyBars = React.useMemo(() => {
    const byDay = new Map<string, number>()
    for (const s of focusSessions) {
      byDay.set(s.dateKey, (byDay.get(s.dateKey) ?? 0) + s.actualMinutes)
    }
    const bars = last7Keys.map((key) => ({
      dateKey: key,
      weekday: formatWeekdayShort(key),
      minutes: byDay.get(key) ?? 0,
      isToday: key === todayKey,
    }))
    const maxMinutes = Math.max(25, ...bars.map((b) => b.minutes))
    return { bars, maxMinutes }
  }, [focusSessions, last7Keys, todayKey])

  const categoryBreakdown = React.useMemo(() => {
    const totals = new Map<TaskCategory | 'Tự do', number>()
    let grandTotal = 0
    for (const s of focusSessions) {
      const key: TaskCategory | 'Tự do' =
        s.categorySnapshot && TASK_CATEGORIES.includes(s.categorySnapshot)
          ? s.categorySnapshot
          : 'Tự do'
      totals.set(key, (totals.get(key) ?? 0) + s.actualMinutes)
      grandTotal += s.actualMinutes
    }
    const items = Array.from(totals.entries())
      .filter(([, mins]) => mins > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([category, minutes]) => ({
        category,
        minutes,
        pct: grandTotal > 0 ? Math.round((minutes / grandTotal) * 100) : 0,
        color: CATEGORY_BAR_COLOR[category],
      }))
    return { items, grandTotal }
  }, [focusSessions])

  const handleCopyWeeklyReport = async () => {
    const completedThisWeek = tasks.filter(
      (t) =>
        t.completed &&
        t.completedAt !== null &&
        toLocalDateKey(new Date(t.completedAt)) >= weekStartKey,
    )
    const lines: string[] = [
      `# Báo cáo tuần (${weekStartKey} → ${todayKey})`,
      '',
      `- **Tập trung hôm nay:** ${todayStats.minutes} phút (${todayStats.count} phiên)`,
      `- **Tập trung tuần này:** ${weekStats.minutes} phút (${formatMinutesHuman(weekStats.minutes)}, ${weekStats.count} phiên)${
        weekStats.deltaPct !== null
          ? ` (${weekStats.deltaPct >= 0 ? '+' : ''}${weekStats.deltaPct}% so với tuần trước)`
          : ''
      }`,
      `- **Nhiệm vụ hoàn thành tuần này:** ${completedThisWeek.length} việc`,
      `- **Tiến độ trung bình Môn / Đồ án:** ${avgCourseProgress}% (${courses.length} mục)`,
    ]

    if (categoryBreakdown.items.length > 0) {
      lines.push('', '## Phân bổ tập trung theo danh mục')
      for (const item of categoryBreakdown.items) {
        lines.push(`- ${item.category}: ${formatMinutesHuman(item.minutes)} (${item.pct}%)`)
      }
    }

    if (courses.length > 0) {
      lines.push('', '## Tiến độ Môn học & Đồ án')
      for (const course of courses) {
        const linked = tasks.filter((t) => t.courseId === course.id)
        const prog = computeCourseProgress(course, linked).percent
        const dl = course.deadline
          ? ` — Hạn ${formatShortDate(course.deadline)} (${getCountdownInfo(course.deadline).label})`
          : ''
        lines.push(`- **${course.name}**: ${prog}%${dl}`)
      }
    }

    const md = lines.join('\n')
    try {
      await navigator.clipboard?.writeText(md)
      setCopiedReport(true)
      toast({
        title: 'Đã copy Weekly Report (Markdown)',
        description: 'Sẵn sàng dán vào Notion, Obsidian hoặc báo cáo tiến độ tuần.',
        variant: 'success',
      })
      window.setTimeout(() => setCopiedReport(false), 1800)
    } catch {
      toast({ title: 'Không thể truy cập clipboard', variant: 'error' })
    }
  }

  return (
    <div className="space-y-4">
      {/* Top 3 Stat Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tập trung hôm nay</span>
              <Clock className="size-4 text-primary" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                {todayStats.minutes} phút
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                ({todayStats.count} phiên)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tập trung tuần này</span>
              <Flame className="size-4 text-[var(--accent-secondary)]" />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                {weekStats.minutes} phút
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                ({formatMinutesHuman(weekStats.minutes)})
              </span>
              {weekStats.deltaPct !== null && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums',
                    weekStats.deltaPct >= 0
                      ? 'bg-primary/12 text-primary'
                      : 'bg-muted text-muted-foreground',
                  )}
                  title={`Tuần trước: ${weekStats.prevMinutes} phút`}
                >
                  <TrendingUp className="size-2.5" />
                  {weekStats.deltaPct >= 0 ? '+' : ''}
                  {weekStats.deltaPct}%
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tiến độ môn / đồ án</span>
              <GraduationCap className="size-4 text-primary" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums">
                  {avgCourseProgress}%
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  ({courses.length} mục)
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void handleCopyWeeklyReport()}
                className="h-7 gap-1 px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                title="Sao chép báo cáo tuần dạng Markdown"
              >
                {copiedReport ? (
                  <>
                    <Check className="size-3 text-primary" />
                    <span className="text-primary">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    <span>Report MD</span>
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 7-day Focus Bar Chart + Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className={categoryBreakdown.grandTotal > 0 ? 'lg:col-span-7' : 'lg:col-span-12'}>
          <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm flex items-center gap-2">
              <Timer className="size-4 text-muted-foreground" />
              Thời lượng tập trung 7 ngày gần nhất
            </CardTitle>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              7 ngày: {formatMinutesHuman(dailyBars.bars.reduce((sum, b) => sum + b.minutes, 0))}
            </span>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="grid grid-cols-7 gap-2 items-end h-28 pt-4">
              {dailyBars.bars.map((bar) => {
                const heightPct =
                  bar.minutes > 0
                    ? Math.max(12, Math.round((bar.minutes / dailyBars.maxMinutes) * 100))
                    : 4
                return (
                  <div
                    key={bar.dateKey}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                    title={`${bar.dateKey}: ${bar.minutes} phút`}
                  >
                    <span className="font-mono text-[10px] text-muted-foreground tabular-nums h-3.5">
                      {bar.minutes > 0 ? `${bar.minutes}p` : ''}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={cn(
                          'w-full max-w-8 rounded-t-md transition-all duration-300',
                          bar.minutes === 0
                            ? 'bg-muted/70'
                            : bar.isToday
                              ? 'bg-accent-gradient'
                              : 'bg-primary/65',
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        'text-[11px]',
                        bar.isToday ? 'font-semibold text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {bar.isToday ? 'Nay' : bar.weekday}
                    </span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {categoryBreakdown.grandTotal > 0 && (
          <Card className="lg:col-span-5">
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2">
                <PieChart className="size-4 text-muted-foreground" />
                Phân bổ theo danh mục
              </CardTitle>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {formatMinutesHuman(categoryBreakdown.grandTotal)}
              </span>
            </CardHeader>
            <CardContent className="space-y-4 pt-2">
              {/* Multi-segment stacked bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                {categoryBreakdown.items.map((item) => (
                  <div
                    key={item.category}
                    style={{
                      width: `${Math.max(4, item.pct)}%`,
                      backgroundColor: item.color,
                    }}
                    title={`${item.category}: ${formatMinutesHuman(item.minutes)} (${item.pct}%)`}
                  />
                ))}
              </div>

              {/* Clean Legend List */}
              <div className="space-y-2">
                {categoryBreakdown.items.map((item) => (
                  <div
                    key={item.category}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-foreground">{item.category}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {formatMinutesHuman(item.minutes)} • {item.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
