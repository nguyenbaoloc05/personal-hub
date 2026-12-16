import type { PomodoroSession } from '@/db/types'
import {
  addDaysToKey,
  getStartOfWeekKey,
  parseDateKey,
  toLocalDateKey,
} from '@/lib/date'

export interface HeatmapCell {
  dateKey: string
  displayDate: string
  minutes: number
  level: 0 | 1 | 2 | 3 | 4
  isToday: boolean
  isFuture: boolean
}

export interface HeatmapWeekColumn {
  weekStartKey: string
  monthLabel: string | null
  days: HeatmapCell[] // 7 items: Mon -> Sun
}

export interface DeskTelemetryResult {
  weeks: HeatmapWeekColumn[]
  todayMinutes: number
  dailyGoalMinutes: number
  todayProgressPct: number
  todayMet: boolean
  currentStreak: number
  bestStreak: number
  total12WeekMinutes: number
  activeDays12Weeks: number
}

function getIntensityLevel(minutes: number, goal: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0
  const safeGoal = Math.max(10, goal)
  if (minutes >= safeGoal) return 4
  if (minutes >= safeGoal * 0.6) return 3
  if (minutes >= safeGoal * 0.25) return 2
  return 1
}

function formatDateVi(dateKey: string): string {
  const d = parseDateKey(dateKey)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}/${month}/${year}`
}

export function computeDeskTelemetry(
  sessions: PomodoroSession[],
  dailyGoalMinutes: number,
  today: Date = new Date(),
): DeskTelemetryResult {
  const safeGoal = Math.max(10, Math.round(dailyGoalMinutes))
  const todayKey = toLocalDateKey(today)

  // Aggregate focus minutes by local YYYY-MM-DD date key
  const minutesByDay = new Map<string, number>()
  for (const s of sessions) {
    if (s.mode !== 'focus') continue
    minutesByDay.set(s.dateKey, (minutesByDay.get(s.dateKey) ?? 0) + s.actualMinutes)
  }

  // 12-week calendar grid ending on the current Monday-first week
  const currentWeekMondayKey = getStartOfWeekKey(today)
  const gridStartKey = addDaysToKey(currentWeekMondayKey, -11 * 7)

  const weeks: HeatmapWeekColumn[] = []
  let lastMonth = -1
  let total12WeekMinutes = 0
  let activeDays12Weeks = 0

  for (let w = 0; w < 12; w++) {
    const weekStartKey = addDaysToKey(gridStartKey, w * 7)
    const startDate = parseDateKey(weekStartKey)
    const month = startDate.getMonth() + 1
    const monthLabel = month !== lastMonth ? `T${month}` : null
    lastMonth = month

    const days: HeatmapCell[] = []
    for (let d = 0; d < 7; d++) {
      const dateKey = addDaysToKey(weekStartKey, d)
      const isFuture = dateKey > todayKey
      const minutes = isFuture ? 0 : Math.round(minutesByDay.get(dateKey) ?? 0)
      if (!isFuture && minutes > 0) {
        total12WeekMinutes += minutes
        activeDays12Weeks++
      }

      days.push({
        dateKey,
        displayDate: formatDateVi(dateKey),
        minutes,
        level: isFuture ? 0 : getIntensityLevel(minutes, safeGoal),
        isToday: dateKey === todayKey,
        isFuture,
      })
    }

    weeks.push({ weekStartKey, monthLabel, days })
  }

  // Today progress & streak
  const todayMinutes = Math.round(minutesByDay.get(todayKey) ?? 0)
  const todayMet = todayMinutes >= safeGoal
  const todayProgressPct = Math.min(100, Math.round((todayMinutes / safeGoal) * 100))

  // Current streak: include today if met, otherwise preserve consecutive streak up through yesterday
  let currentStreak = 0
  let cursor = todayMet ? todayKey : addDaysToKey(todayKey, -1)
  while ((minutesByDay.get(cursor) ?? 0) >= safeGoal) {
    currentStreak++
    cursor = addDaysToKey(cursor, -1)
  }

  // Best streak across all historical days in IndexedDB
  const qualifyingDates = Array.from(minutesByDay.entries())
    .filter(([dateKey, mins]) => dateKey <= todayKey && mins >= safeGoal)
    .map(([dateKey]) => dateKey)
    .sort((a, b) => a.localeCompare(b))

  let bestStreak = 0
  let run = 0
  let prevDate: string | null = null
  for (const dk of qualifyingDates) {
    if (prevDate && addDaysToKey(prevDate, 1) === dk) {
      run++
    } else {
      run = 1
    }
    if (run > bestStreak) bestStreak = run
    prevDate = dk
  }

  return {
    weeks,
    todayMinutes,
    dailyGoalMinutes: safeGoal,
    todayProgressPct,
    todayMet,
    currentStreak,
    bestStreak,
    total12WeekMinutes,
    activeDays12Weeks,
  }
}
