import * as React from 'react'
import { Clock, Flame, GraduationCap, Timer } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { Course, PomodoroSession, Task } from '@/db/types'
import {
  formatMinutesHuman,
  formatWeekdayShort,
  getLast7DaysKeys,
  getStartOfWeekKey,
  getTodayKey,
} from '@/lib/date'
import { computeCourseProgress } from '@/features/study/courseUtils'
import { cn } from '@/lib/utils'

interface FocusStatsPanelProps {
  sessions: PomodoroSession[]
  courses: Course[]
  tasks: Task[]
}

export function FocusStatsPanel({ sessions, courses, tasks }: FocusStatsPanelProps) {
  const todayKey = getTodayKey()
  const weekStartKey = getStartOfWeekKey()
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
    return {
      minutes: list.reduce((sum, s) => sum + s.actualMinutes, 0),
      count: list.length,
    }
  }, [focusSessions, weekStartKey, todayKey])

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

  return (
    <div className="space-y-4">
      {/* Top 3 Stat Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tập trung hôm nay</span>
              <Clock className="size-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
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
              <Flame className="size-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
                {weekStats.minutes} phút
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                ({formatMinutesHuman(weekStats.minutes)} • {weekStats.count} phiên)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Tiến độ môn / đồ án</span>
              <GraduationCap className="size-4 text-indigo-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold tracking-tight tabular-nums">
                {avgCourseProgress}%
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                trung bình ({courses.length} mục)
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Minimal 7-day Bar Chart */}
      <Card>
        <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm flex items-center gap-2">
            <Timer className="size-4 text-muted-foreground" />
            Thời lượng tập trung 7 ngày gần nhất
          </CardTitle>
          <span className="text-xs text-muted-foreground tabular-nums">
            Tổng 7 ngày:{' '}
            {formatMinutesHuman(dailyBars.bars.reduce((sum, b) => sum + b.minutes, 0))}
          </span>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="grid grid-cols-7 gap-2 items-end h-28 pt-4">
            {dailyBars.bars.map((bar) => {
              const heightPct =
                bar.minutes > 0 ? Math.max(12, Math.round((bar.minutes / dailyBars.maxMinutes) * 100)) : 4
              return (
                <div
                  key={bar.dateKey}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                  title={`${bar.dateKey}: ${bar.minutes} phút`}
                >
                  <span className="text-[10px] text-muted-foreground tabular-nums h-3.5">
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
                            ? 'bg-emerald-500'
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
    </div>
  )
}
