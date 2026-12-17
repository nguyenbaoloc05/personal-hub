import type { CalendarColor, CalendarEvent, CalendarRecurrence } from '@/db/types'
import { parseDateKey, toLocalDateKey } from '@/lib/date'

export interface CalendarColorMeta {
  id: CalendarColor
  label: string
  dot: string
  chipClass: string
  barColor: string
}

export const CALENDAR_COLOR_META: Record<CalendarColor, CalendarColorMeta> = {
  study: {
    id: 'study',
    label: 'Học tập',
    dot: 'bg-indigo-500',
    chipClass: 'cal-ev-study',
    barColor: '#6366f1',
  },
  work: {
    id: 'work',
    label: 'Công việc',
    dot: 'bg-emerald-500',
    chipClass: 'cal-ev-work',
    barColor: '#10b981',
  },
  project: {
    id: 'project',
    label: 'Dự án',
    dot: 'bg-violet-500',
    chipClass: 'cal-ev-project',
    barColor: '#8b5cf6',
  },
  sport: {
    id: 'sport',
    label: 'Thể thao',
    dot: 'bg-amber-500',
    chipClass: 'cal-ev-sport',
    barColor: '#f59e0b',
  },
  personal: {
    id: 'personal',
    label: 'Cá nhân',
    dot: 'bg-rose-500',
    chipClass: 'cal-ev-personal',
    barColor: '#f43f5e',
  },
  auto: {
    id: 'auto',
    label: 'Tự xếp lịch',
    dot: 'bg-cyan-500',
    chipClass: 'cal-ev-auto',
    barColor: '#06b6d4',
  },
}

export const RECURRENCE_LABELS: Record<CalendarRecurrence, string> = {
  none: 'Không lặp',
  daily: 'Hằng ngày',
  weekly: 'Hằng tuần',
  monthly: 'Hằng tháng',
}

export const WEEKDAY_OPTIONS: Array<{ day: number; short: string; label: string }> = [
  { day: 1, short: 'T2', label: 'Thứ 2' },
  { day: 2, short: 'T3', label: 'Thứ 3' },
  { day: 3, short: 'T4', label: 'Thứ 4' },
  { day: 4, short: 'T5', label: 'Thứ 5' },
  { day: 5, short: 'T6', label: 'Thứ 6' },
  { day: 6, short: 'T7', label: 'Thứ 7' },
  { day: 0, short: 'CN', label: 'Chủ nhật' },
]

export const REMINDER_PRESETS: Array<{ minutes: number; label: string }> = [
  { minutes: 0, label: 'Đúng giờ' },
  { minutes: 5, label: '5 phút' },
  { minutes: 10, label: '10 phút' },
  { minutes: 15, label: '15 phút' },
  { minutes: 30, label: '30 phút' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 1440, label: '1 ngày' },
]

export function formatReminderLabel(minutes: number): string {
  if (minutes === 0) return 'Đúng giờ'
  if (minutes < 60) return `${minutes} phút trước`
  if (minutes % 1440 === 0) {
    const days = minutes / 1440
    return `${days} ngày trước`
  }
  if (minutes % 60 === 0) {
    return `${minutes / 60} giờ trước`
  }
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}g ${m}p trước`
}

export interface CalendarOccurrence {
  occurrenceKey: string
  event: CalendarEvent
  start: Date
  end: Date
  startMs: number
  endMs: number
  dateKey: string // YYYY-MM-DD local date of occurrence start
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0)
}

function endOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
}

function makeOccurrence(event: CalendarEvent, start: Date, durationMs: number): CalendarOccurrence {
  const startMs = start.getTime()
  const endMs = startMs + Math.max(0, durationMs)
  return {
    occurrenceKey: `${event.id}::${startMs}`,
    event,
    start,
    end: new Date(endMs),
    startMs,
    endMs,
    dateKey: toLocalDateKey(start),
  }
}

/**
 * Expands calendar events (including daily, weekly by weekday, and monthly recurrences)
 * that intersect `[rangeStart, rangeEnd]`.
 */
export function expandCalendarEventsForRange(
  events: CalendarEvent[],
  rangeStart: Date,
  rangeEnd: Date,
): CalendarOccurrence[] {
  const rangeStartMs = rangeStart.getTime()
  const rangeEndMs = rangeEnd.getTime()
  const out: CalendarOccurrence[] = []

  for (const event of events) {
    const baseStart = new Date(event.startAt)
    const baseEnd = new Date(event.endAt)
    if (!Number.isFinite(baseStart.getTime()) || !Number.isFinite(baseEnd.getTime())) continue

    const durationMs = Math.max(event.allDay ? 86_400_000 - 1 : 60_000, baseEnd.getTime() - baseStart.getTime())
    const untilMs = event.recurrenceUntil
      ? endOfLocalDay(parseDateKey(event.recurrenceUntil)).getTime()
      : null

    if (event.recurrence === 'none') {
      const occ = makeOccurrence(event, baseStart, durationMs)
      if (occ.endMs >= rangeStartMs && occ.startMs <= rangeEndMs) {
        out.push(occ)
      }
      continue
    }

    const baseHours = baseStart.getHours()
    const baseMinutes = baseStart.getMinutes()
    const baseSeconds = baseStart.getSeconds()
    const baseDayStart = startOfLocalDay(baseStart)

    // Effective search window start cannot precede base event's own day
    const searchStartDay = new Date(
      Math.max(baseDayStart.getTime(), startOfLocalDay(new Date(rangeStartMs - durationMs)).getTime()),
    )
    const searchEndDay = startOfLocalDay(rangeEnd)
    const effectiveEndMs = untilMs !== null ? Math.min(rangeEndMs, untilMs) : rangeEndMs
    if (effectiveEndMs < baseStart.getTime()) continue

    if (event.recurrence === 'daily') {
      const cursor = new Date(searchStartDay)
      let guard = 0
      while (cursor.getTime() <= searchEndDay.getTime() && guard < 400) {
        guard++
        const candidateStart = new Date(
          cursor.getFullYear(),
          cursor.getMonth(),
          cursor.getDate(),
          baseHours,
          baseMinutes,
          baseSeconds,
          0,
        )
        const candMs = candidateStart.getTime()
        if (candMs >= baseStart.getTime() && candMs <= effectiveEndMs) {
          const occ = makeOccurrence(event, candidateStart, durationMs)
          if (occ.endMs >= rangeStartMs && occ.startMs <= rangeEndMs) {
            out.push(occ)
          }
        }
        cursor.setDate(cursor.getDate() + 1)
      }
    } else if (event.recurrence === 'weekly') {
      const targetDays =
        event.recurrenceDays.length > 0 ? new Set(event.recurrenceDays) : new Set([baseStart.getDay()])
      const cursor = new Date(searchStartDay)
      let guard = 0
      while (cursor.getTime() <= searchEndDay.getTime() && guard < 400) {
        guard++
        if (targetDays.has(cursor.getDay())) {
          const candidateStart = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate(),
            baseHours,
            baseMinutes,
            baseSeconds,
            0,
          )
          const candMs = candidateStart.getTime()
          if (candMs >= baseStart.getTime() && candMs <= effectiveEndMs) {
            const occ = makeOccurrence(event, candidateStart, durationMs)
            if (occ.endMs >= rangeStartMs && occ.startMs <= rangeEndMs) {
              out.push(occ)
            }
          }
        }
        cursor.setDate(cursor.getDate() + 1)
      }
    } else if (event.recurrence === 'monthly') {
      const targetDom = baseStart.getDate()
      let y = searchStartDay.getFullYear()
      let m = searchStartDay.getMonth()
      const endY = searchEndDay.getFullYear()
      const endM = searchEndDay.getMonth()
      let guard = 0
      while ((y < endY || (y === endY && m <= endM)) && guard < 60) {
        guard++
        const daysInMonth = new Date(y, m + 1, 0).getDate()
        const clampedDay = Math.min(targetDom, daysInMonth)
        const candidateStart = new Date(y, m, clampedDay, baseHours, baseMinutes, baseSeconds, 0)
        const candMs = candidateStart.getTime()
        if (candMs >= baseStart.getTime() && candMs <= effectiveEndMs) {
          const occ = makeOccurrence(event, candidateStart, durationMs)
          if (occ.endMs >= rangeStartMs && occ.startMs <= rangeEndMs) {
            out.push(occ)
          }
        }
        m += 1
        if (m > 11) {
          m = 0
          y += 1
        }
      }
    }
  }

  return out.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
}

export interface PositionedOccurrence {
  occurrence: CalendarOccurrence
  topPct: number
  heightPct: number
  col: number
  totalCols: number
}

/**
 * Packs overlapping timed events for a single local day into non-overlapping columns
 * similar to Google Calendar's Week/Day view.
 */
export function layoutDayTimedOccurrences(
  occurrences: CalendarOccurrence[],
  dayDate: Date,
): PositionedOccurrence[] {
  const dayStartMs = startOfLocalDay(dayDate).getTime()
  const dayEndMs = dayStartMs + 86_400_000

  const timed = occurrences
    .filter((o) => !o.event.allDay && o.endMs > dayStartMs && o.startMs < dayEndMs)
    .map((o) => {
      const clampedStart = Math.max(dayStartMs, o.startMs)
      const clampedEnd = Math.min(dayEndMs, Math.max(clampedStart + 20 * 60_000, o.endMs))
      return { occ: o, start: clampedStart, end: clampedEnd }
    })
    .sort((a, b) => a.start - b.start || b.end - a.end)

  if (timed.length === 0) return []

  // Partition into overlap clusters so width expands nicely when no collision exists
  const clusters: Array<typeof timed> = []
  let currentCluster: typeof timed = []
  let clusterEnd = -1

  for (const item of timed) {
    if (currentCluster.length === 0 || item.start < clusterEnd) {
      currentCluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.end)
    } else {
      clusters.push(currentCluster)
      currentCluster = [item]
      clusterEnd = item.end
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster)

  const positioned: PositionedOccurrence[] = []

  for (const cluster of clusters) {
    const colEnds: number[] = []
    const assigned: Array<{ item: (typeof timed)[number]; col: number }> = []

    for (const item of cluster) {
      let colIdx = colEnds.findIndex((endTime) => endTime <= item.start)
      if (colIdx === -1) {
        colIdx = colEnds.length
        colEnds.push(item.end)
      } else {
        colEnds[colIdx] = item.end
      }
      assigned.push({ item, col: colIdx })
    }

    const totalCols = Math.max(1, colEnds.length)
    for (const { item, col } of assigned) {
      const topPct = ((item.start - dayStartMs) / 86_400_000) * 100
      const heightPct = Math.max(2.2, ((item.end - item.start) / 86_400_000) * 100)
      positioned.push({
        occurrence: item.occ,
        topPct,
        heightPct,
        col,
        totalCols,
      })
    }
  }

  return positioned
}

export function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return d
}

export function getWeekDays(anchor: Date): Date[] {
  const mon = getMondayOfWeek(anchor)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon)
    d.setDate(mon.getDate() + i)
    return d
  })
}

export function getMonthGridDays(anchor: Date): Date[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const gridStart = getMondayOfWeek(firstOfMonth)
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart)
    d.setDate(gridStart.getDate() + i)
    return d
  })
}

export function formatTimeRange(start: Date, end: Date, allDay: boolean): string {
  if (allDay) return 'Cả ngày'
  const fmt = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${fmt(start)} – ${fmt(end)}`
}

export function toLocalDateInput(date: Date): string {
  return toLocalDateKey(date)
}

export function toLocalTimeInput(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function combineLocalDateTime(dateKey: string, hhmm: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  const [hh, mm] = hhmm.split(':').map(Number)
  return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0)
}
