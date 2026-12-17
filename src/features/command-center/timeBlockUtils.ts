import type { CalendarEvent, TimeBlock } from '@/db/types'
import { toLocalDateKey } from '@/lib/date'
import { CATEGORY_META } from '@/features/todo/taskUtils'
import {
  CALENDAR_COLOR_META,
  expandCalendarEventsForRange,
  toLocalTimeInput,
} from '@/features/calendar/calendarUtils'

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 59, Math.max(0, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatClockSeconds(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
}

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]

export function formatFullDateVi(date: Date): string {
  const weekday = WEEKDAYS_VI[date.getDay()] ?? ''
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${weekday}, ${day}/${month}/${year}`
}

export function formatMinutesCountdown(minutesFloat: number): string {
  if (minutesFloat <= 0) return '0 phút'
  if (minutesFloat < 1) return '< 1 phút'
  const rounded = Math.ceil(minutesFloat)
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hours === 0) return `${mins} phút`
  if (mins === 0) return `${hours}g`
  return `${hours}g ${mins}p`
}

export interface NowNextState {
  todayBlocks: TimeBlock[]
  currentBlock: TimeBlock | null
  currentProgressPct: number
  currentRemainingMinutes: number
  nextBlock: TimeBlock | null
  minutesUntilNext: number
}

export function resolveNowAndNext(blocks: TimeBlock[], now: Date): NowNextState {
  const todayKey = toLocalDateKey(now)
  const todayBlocks = blocks
    .filter((b) => b.dateKey === todayKey)
    .sort((a, b) => {
      const startDiff = a.startTime.localeCompare(b.startTime)
      return startDiff !== 0 ? startDiff : a.endTime.localeCompare(b.endTime)
    })

  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60

  let currentBlock: TimeBlock | null = null
  let currentProgressPct = 0
  let currentRemainingMinutes = 0

  for (const block of todayBlocks) {
    const startMin = parseHHMMToMinutes(block.startTime)
    const endMin = parseHHMMToMinutes(block.endTime)
    if (startMin <= nowMinutes && nowMinutes < endMin) {
      currentBlock = block
      const total = Math.max(1, endMin - startMin)
      const elapsed = Math.max(0, nowMinutes - startMin)
      currentProgressPct = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)))
      currentRemainingMinutes = Math.max(0, endMin - nowMinutes)
      break
    }
  }

  let nextBlock: TimeBlock | null = null
  let minutesUntilNext = 0

  for (const block of todayBlocks) {
    const startMin = parseHHMMToMinutes(block.startTime)
    if (startMin > nowMinutes) {
      nextBlock = block
      minutesUntilNext = Math.max(0, startMin - nowMinutes)
      break
    }
  }

  return {
    todayBlocks,
    currentBlock,
    currentProgressPct,
    currentRemainingMinutes,
    nextBlock,
    minutesUntilNext,
  }
}

export function getBlockStatus(
  block: Pick<TimeBlock, 'startTime' | 'endTime'>,
  now: Date,
): 'live' | 'upcoming' | 'done' {
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  const startMin = parseHHMMToMinutes(block.startTime)
  const endMin = parseHHMMToMinutes(block.endTime)
  if (nowMinutes >= startMin && nowMinutes < endMin) return 'live'
  if (nowMinutes < startMin) return 'upcoming'
  return 'done'
}

export interface UnifiedHudEntry {
  id: string
  title: string
  startTime: string // HH:mm
  endTime: string // HH:mm
  badgeLabel: string
  badgeClass: string
  source: 'timeblock' | 'calendar'
  timeBlock?: TimeBlock
  calendarEvent?: CalendarEvent
}

export interface MergedNowNextState {
  todayBlocks: TimeBlock[]
  todayEntries: UnifiedHudEntry[]
  currentEntry: UnifiedHudEntry | null
  currentProgressPct: number
  currentRemainingMinutes: number
  nextEntry: UnifiedHudEntry | null
  minutesUntilNext: number
}

/**
 * Merges today's TimeBlocks with today's timed CalendarEvents (including recurrences)
 * to drive "Đang thực hiện", "Tiếp theo", and the Day Timeline in NowNextHud.
 */
export function resolveMergedNowAndNext(
  blocks: TimeBlock[],
  calendarEvents: CalendarEvent[],
  now: Date,
): MergedNowNextState {
  const todayKey = toLocalDateKey(now)
  const todayBlocks = blocks
    .filter((b) => b.dateKey === todayKey)
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime))

  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)

  const expandedCal = expandCalendarEventsForRange(calendarEvents, dayStart, dayEnd).filter(
    (occ) => !occ.event.allDay,
  )

  const entries: UnifiedHudEntry[] = [
    ...todayBlocks.map((block): UnifiedHudEntry => ({
      id: `tb-${block.id}`,
      title: block.title,
      startTime: block.startTime,
      endTime: block.endTime,
      badgeLabel: block.category,
      badgeClass: CATEGORY_META[block.category].badgeClass,
      source: 'timeblock',
      timeBlock: block,
    })),
    ...expandedCal.map((occ): UnifiedHudEntry => {
      const clampedStart = occ.startMs < dayStart.getTime() ? dayStart : occ.start
      const clampedEnd = occ.endMs > dayEnd.getTime() ? dayEnd : occ.end
      const meta = CALENDAR_COLOR_META[occ.event.color]
      return {
        id: `cal-${occ.occurrenceKey}`,
        title: occ.event.title,
        startTime: toLocalTimeInput(clampedStart),
        endTime: toLocalTimeInput(clampedEnd),
        badgeLabel: meta.label,
        badgeClass: meta.chipClass,
        source: 'calendar',
        calendarEvent: occ.event,
      }
    }),
  ].sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime))

  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60

  let currentEntry: UnifiedHudEntry | null = null
  let currentProgressPct = 0
  let currentRemainingMinutes = 0

  for (const entry of entries) {
    const startMin = parseHHMMToMinutes(entry.startTime)
    const endMin = parseHHMMToMinutes(entry.endTime)
    if (startMin <= nowMinutes && nowMinutes < endMin) {
      currentEntry = entry
      const total = Math.max(1, endMin - startMin)
      const elapsed = Math.max(0, nowMinutes - startMin)
      currentProgressPct = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)))
      currentRemainingMinutes = Math.max(0, endMin - nowMinutes)
      break
    }
  }

  let nextEntry: UnifiedHudEntry | null = null
  let minutesUntilNext = 0

  for (const entry of entries) {
    const startMin = parseHHMMToMinutes(entry.startTime)
    if (startMin > nowMinutes) {
      nextEntry = entry
      minutesUntilNext = Math.max(0, startMin - nowMinutes)
      break
    }
  }

  return {
    todayBlocks,
    todayEntries: entries,
    currentEntry,
    currentProgressPct,
    currentRemainingMinutes,
    nextEntry,
    minutesUntilNext,
  }
}
