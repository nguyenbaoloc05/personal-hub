import type { CalendarColor, CalendarEvent, PomodoroStatus } from '@/db/types'
import { expandCalendarEventsForRange } from '@/features/calendar/calendarUtils'

export type IslandCompactMode = 'alert' | 'split' | 'pomodoro' | 'audio' | 'upcoming' | 'idle'

export interface UpcomingCalendarEventInfo {
  occurrenceKey: string
  eventId: string
  title: string
  color: CalendarColor
  startMs: number
  endMs: number
  minutesUntil: number
  startTimeLabel: string
}

export function formatTimeHHMM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function formatUpcomingCountdown(minutesUntil: number): string {
  if (minutesUntil <= 0) return 'Sắp bắt đầu'
  return `còn ${minutesUntil}p`
}

/**
 * Finds the soonest non-all-day calendar event starting within the next `windowMinutes`
 * (including recurring daily/weekly/monthly events).
 */
export function findUpcomingCalendarEvent(
  events: CalendarEvent[],
  nowMs: number,
  windowMinutes = 30,
): UpcomingCalendarEventInfo | null {
  if (!events || events.length === 0) return null

  const gracePastMs = 60_000
  const windowMs = Math.max(1, windowMinutes) * 60_000
  const rangeStart = new Date(nowMs - gracePastMs)
  const rangeEnd = new Date(nowMs + windowMs + 60_000)

  const occurrences = expandCalendarEventsForRange(events, rangeStart, rangeEnd)
    .filter((occ) => !occ.event.allDay)
    .filter((occ) => occ.startMs >= nowMs - gracePastMs && occ.startMs <= nowMs + windowMs)
    .sort((a, b) => a.startMs - b.startMs)

  const next = occurrences[0]
  if (!next) return null

  const minutesUntil = Math.max(0, Math.ceil((next.startMs - nowMs) / 60_000))
  return {
    occurrenceKey: next.occurrenceKey,
    eventId: next.event.id,
    title: next.event.title,
    color: next.event.color,
    startMs: next.startMs,
    endMs: next.endMs,
    minutesUntil,
    startTimeLabel: formatTimeHHMM(next.start),
  }
}

/**
 * Priority resolver for Dynamic Island's collapsed state:
 * alert > split (pomodoro + audio) > pomodoro > audio > upcoming (<=30m) > idle.
 */
export function resolveIslandCompactMode(input: {
  hasAlert: boolean
  pomodoroStatus: PomodoroStatus
  audioPlaying: boolean
  hasUpcomingEvent: boolean
}): IslandCompactMode {
  if (input.hasAlert) return 'alert'
  const pomoActive = input.pomodoroStatus !== 'idle'
  if (pomoActive && input.audioPlaying) return 'split'
  if (pomoActive) return 'pomodoro'
  if (input.audioPlaying) return 'audio'
  if (input.hasUpcomingEvent) return 'upcoming'
  return 'idle'
}

/**
 * Cycles through Ambient preset IDs cleanly for Prev/Next channel controls in Ambient mode.
 */
export function cycleAmbientPresetId(
  currentPresetId: string | null,
  presetIds: readonly string[],
  direction: 1 | -1,
): string | null {
  if (presetIds.length === 0) return null
  const idx = currentPresetId ? presetIds.indexOf(currentPresetId) : -1
  if (idx === -1) {
    return direction === 1 ? presetIds[0] : presetIds[presetIds.length - 1]
  }
  const nextIdx = (idx + direction + presetIds.length) % presetIds.length
  return presetIds[nextIdx]
}
