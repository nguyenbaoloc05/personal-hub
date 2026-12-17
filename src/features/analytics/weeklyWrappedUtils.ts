import type { Course, PomodoroSession, Task } from '@/db/types'
import { toLocalDateKey } from '@/lib/date'
import { getMondayOfWeek } from '@/features/calendar/calendarUtils'
import { computeDeskTelemetry } from './telemetryUtils'

export interface WeeklyWrappedBar {
  dayLabel: string
  dateKey: string
  minutes: number
  isToday: boolean
  ratio: number // 0..1 relative to weekly max
}

export interface WeeklyWrappedStats {
  weekStartKey: string
  weekEndKey: string
  weekRangeLabel: string
  thisWeekMinutes: number
  thisWeekHoursFormatted: string
  thisWeekSessions: number
  prevWeekMinutes: number
  deltaPercent: number | null // null when prevWeekMinutes === 0
  deltaDirection: 'up' | 'down' | 'flat' | 'new'
  deltaBadgeText: string
  peakWindowLabel: string
  peakPeriodLabel: string
  peakMinutes: number
  topFocusName: string
  topFocusKind: string
  topFocusMinutes: number
  topFocusSharePct: number
  bestStreak: number
  currentStreak: number
  activeDaysThisWeek: number
  completedTasksThisWeek: number
  dailyBars: WeeklyWrappedBar[]
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function formatDdMm(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

function getPeriodName(hour: number): string {
  if (hour >= 5 && hour < 11) return 'Buổi sáng'
  if (hour >= 11 && hour < 14) return 'Buổi trưa'
  if (hour >= 14 && hour < 18) return 'Buổi chiều'
  if (hour >= 18 && hour < 22) return 'Buổi tối'
  return 'Cú đêm'
}

export function formatMinutesToHoursText(minutes: number): string {
  if (minutes <= 0) return '0.0h'
  return `${(minutes / 60).toFixed(1)}h`
}

export function formatMinutesDetailed(minutes: number): string {
  if (minutes <= 0) return '0 phút'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} phút`
  if (m === 0) return `${h} giờ`
  return `${h}g ${m}p`
}

export function computeWeeklyWrapped(
  sessions: PomodoroSession[],
  tasks: Task[],
  courses: Course[],
  dailyGoalMinutes = 60,
  options: { weekOffset?: number; referenceDate?: Date } = {},
): WeeklyWrappedStats {
  const ref = options.referenceDate ? new Date(options.referenceDate) : new Date()
  const offsetWeeks = options.weekOffset ?? 0
  const todayKey = toLocalDateKey(ref)

  const currentMonday = getMondayOfWeek(ref)
  currentMonday.setDate(currentMonday.getDate() + offsetWeeks * 7)
  currentMonday.setHours(0, 0, 0, 0)

  const currentSunday = new Date(currentMonday)
  currentSunday.setDate(currentMonday.getDate() + 6)
  currentSunday.setHours(23, 59, 59, 999)

  const prevMonday = new Date(currentMonday)
  prevMonday.setDate(currentMonday.getDate() - 7)
  const prevSunday = new Date(currentMonday)
  prevSunday.setDate(currentMonday.getDate() - 1)

  const weekStartKey = toLocalDateKey(currentMonday)
  const weekEndKey = toLocalDateKey(currentSunday)
  const prevStartKey = toLocalDateKey(prevMonday)
  const prevEndKey = toLocalDateKey(prevSunday)

  const weekRangeLabel = `${formatDdMm(currentMonday)} – ${formatDdMm(currentSunday)}/${currentSunday.getFullYear()}`

  const focusSessions = sessions.filter((s) => s.mode === 'focus' && s.actualMinutes > 0)
  const thisWeekSessionsList = focusSessions.filter(
    (s) => s.dateKey >= weekStartKey && s.dateKey <= weekEndKey,
  )
  const prevWeekSessionsList = focusSessions.filter(
    (s) => s.dateKey >= prevStartKey && s.dateKey <= prevEndKey,
  )

  const thisWeekMinutes = thisWeekSessionsList.reduce((sum, s) => sum + s.actualMinutes, 0)
  const prevWeekMinutes = prevWeekSessionsList.reduce((sum, s) => sum + s.actualMinutes, 0)

  // Trend delta vs prior week
  let deltaPercent: number | null = null
  let deltaDirection: WeeklyWrappedStats['deltaDirection'] = 'flat'
  let deltaBadgeText = 'Bằng tuần trước'
  if (prevWeekMinutes === 0 && thisWeekMinutes > 0) {
    deltaDirection = 'new'
    deltaBadgeText = 'Khởi đầu mới tuần này'
  } else if (prevWeekMinutes > 0) {
    deltaPercent = Math.round(((thisWeekMinutes - prevWeekMinutes) / prevWeekMinutes) * 100)
    if (deltaPercent > 0) {
      deltaDirection = 'up'
      deltaBadgeText = `+${deltaPercent}% so với tuần trước`
    } else if (deltaPercent < 0) {
      deltaDirection = 'down'
      deltaBadgeText = `${deltaPercent}% so với tuần trước`
    } else {
      deltaDirection = 'flat'
      deltaBadgeText = '0% so với tuần trước'
    }
  } else {
    deltaDirection = 'flat'
    deltaBadgeText = 'Chưa có phiên Pomodoro'
  }

  // Peak 2-hour productivity window (based on session midpoint/completion hour)
  const bucketMinutes = new Array<number>(12).fill(0) // 00-02, 02-04 ... 22-24
  for (const s of thisWeekSessionsList) {
    const dt = new Date(s.completedAt)
    const hour = Number.isFinite(dt.getTime()) ? dt.getHours() : 9
    const bucket = Math.min(11, Math.max(0, Math.floor(hour / 2)))
    bucketMinutes[bucket] += s.actualMinutes
  }
  let peakBucket = -1
  let peakMinutes = 0
  for (let i = 0; i < 12; i++) {
    if (bucketMinutes[i] > peakMinutes) {
      peakMinutes = bucketMinutes[i]
      peakBucket = i
    }
  }
  const peakStartH = peakBucket >= 0 ? peakBucket * 2 : 9
  const peakEndH = peakBucket >= 0 ? (peakStartH + 2) % 24 : 11
  const peakWindowLabel =
    peakBucket >= 0
      ? `${String(peakStartH).padStart(2, '0')}:00 – ${String(peakEndH).padStart(2, '0')}:00`
      : 'Chưa đủ dữ liệu'
  const peakPeriodLabel = peakBucket >= 0 ? getPeriodName(peakStartH) : 'Chạy 1 phiên để đo'

  // Top course or category by focus minutes
  const courseMap = new Map(courses.map((c) => [c.id, c]))
  const focusBuckets = new Map<string, { name: string; kind: string; minutes: number }>()
  for (const s of thisWeekSessionsList) {
    const course = s.courseId ? courseMap.get(s.courseId) : undefined
    const key = course ? `course:${course.id}` : `cat:${s.categorySnapshot ?? 'Tập trung tự do'}`
    const name = course ? (course.code ? `${course.code} — ${course.name}` : course.name) : (s.categorySnapshot ?? 'Tập trung tự do')
    const kind = course ? course.type : 'Danh mục'
    const prev = focusBuckets.get(key)
    if (prev) {
      prev.minutes += s.actualMinutes
    } else {
      focusBuckets.set(key, { name, kind, minutes: s.actualMinutes })
    }
  }

  let topFocusName = 'Chưa có dữ liệu'
  let topFocusKind = 'Danh mục'
  let topFocusMinutes = 0
  for (const entry of focusBuckets.values()) {
    if (entry.minutes > topFocusMinutes) {
      topFocusMinutes = entry.minutes
      topFocusName = entry.name
      topFocusKind = entry.kind
    }
  }
  const topFocusSharePct =
    thisWeekMinutes > 0 ? Math.round((topFocusMinutes / thisWeekMinutes) * 100) : 0

  // 7-day bars (Mon -> Sun)
  const dayMap = new Map<string, number>()
  for (const s of thisWeekSessionsList) {
    dayMap.set(s.dateKey, (dayMap.get(s.dateKey) ?? 0) + s.actualMinutes)
  }
  const rawDays = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(currentMonday)
    d.setDate(currentMonday.getDate() + idx)
    const key = toLocalDateKey(d)
    return {
      dayLabel: WEEKDAY_LABELS[idx],
      dateKey: key,
      minutes: dayMap.get(key) ?? 0,
      isToday: key === todayKey,
    }
  })
  const maxDayMinutes = Math.max(1, ...rawDays.map((d) => d.minutes))
  const dailyBars: WeeklyWrappedBar[] = rawDays.map((d) => ({
    ...d,
    ratio: d.minutes / maxDayMinutes,
  }))
  const activeDaysThisWeek = rawDays.filter((d) => d.minutes > 0).length

  // Completed tasks this week
  const weekStartMs = currentMonday.getTime()
  const weekEndMs = currentSunday.getTime()
  const completedTasksThisWeek = tasks.filter(
    (t) =>
      t.completed &&
      t.completedAt !== null &&
      t.completedAt >= weekStartMs &&
      t.completedAt <= weekEndMs,
  ).length

  // Streaks via existing telemetry engine
  const telemetry = computeDeskTelemetry(sessions, dailyGoalMinutes, ref)

  return {
    weekStartKey,
    weekEndKey,
    weekRangeLabel,
    thisWeekMinutes,
    thisWeekHoursFormatted: formatMinutesToHoursText(thisWeekMinutes),
    thisWeekSessions: thisWeekSessionsList.length,
    prevWeekMinutes,
    deltaPercent,
    deltaDirection,
    deltaBadgeText,
    peakWindowLabel,
    peakPeriodLabel,
    peakMinutes,
    topFocusName,
    topFocusKind,
    topFocusMinutes,
    topFocusSharePct,
    bestStreak: telemetry.bestStreak,
    currentStreak: telemetry.currentStreak,
    activeDaysThisWeek,
    completedTasksThisWeek,
    dailyBars,
  }
}
