import type { CalendarColor, CalendarRecurrence } from '@/db/types'
import { CALENDAR_COLOR_META } from './calendarUtils'

export interface ExportableCalendarEvent {
  id?: string
  title: string
  description: string
  location: string
  startAt: string // ISO string
  endAt: string // ISO string
  allDay: boolean
  color?: CalendarColor
  recurrence: CalendarRecurrence
  recurrenceDays: number[] // 0=Sun..6=Sat
  recurrenceUntil: string | null // YYYY-MM-DD
  reminders: number[] // minutes before start
}

const ICAL_WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  )
}

function formatLocalDateCompact(date: Date): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`
}

/**
 * Returns RFC 5545 exclusive end date (+1 calendar day) for all-day events.
 */
function formatAllDayExclusiveEnd(endDate: Date): string {
  const next = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() + 1)
  return formatLocalDateCompact(next)
}

/**
 * Builds an RFC 5545 RRULE string (without the `RRULE:` prefix), or `null` if non-recurring.
 */
export function buildRRuleBody(
  event: Pick<ExportableCalendarEvent, 'startAt' | 'allDay' | 'recurrence' | 'recurrenceDays' | 'recurrenceUntil'>,
): string | null {
  if (event.recurrence === 'none') return null

  const parts: string[] = []
  if (event.recurrence === 'daily') {
    parts.push('FREQ=DAILY')
  } else if (event.recurrence === 'weekly') {
    parts.push('FREQ=WEEKLY')
    const startDate = new Date(event.startAt)
    const rawDays =
      event.recurrenceDays.length > 0
        ? event.recurrenceDays
        : Number.isFinite(startDate.getTime())
          ? [startDate.getDay()]
          : [1]
    const uniqueSorted = [...new Set(rawDays)]
      .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      .sort((a, b) => a - b)
    if (uniqueSorted.length > 0) {
      parts.push(`BYDAY=${uniqueSorted.map((d) => ICAL_WEEKDAYS[d]).join(',')}`)
    }
  } else if (event.recurrence === 'monthly') {
    parts.push('FREQ=MONTHLY')
  }

  if (event.recurrenceUntil && /^\d{4}-\d{2}-\d{2}$/.test(event.recurrenceUntil)) {
    const compact = event.recurrenceUntil.replace(/-/g, '')
    parts.push(event.allDay ? `UNTIL=${compact}` : `UNTIL=${compact}T235959Z`)
  }

  return parts.join(';')
}

/**
 * Generates a "Create Event" Google Calendar template URL pre-populated with
 * title, start/end dates, location, description, and optional RRULE.
 */
export function buildGoogleCalendarUrl(event: ExportableCalendarEvent): string {
  const start = new Date(event.startAt)
  const end = new Date(event.endAt)
  const safeStart = Number.isFinite(start.getTime()) ? start : new Date()
  const safeEnd =
    Number.isFinite(end.getTime()) && end.getTime() >= safeStart.getTime()
      ? end
      : new Date(safeStart.getTime() + 3_600_000)

  const dates = event.allDay
    ? `${formatLocalDateCompact(safeStart)}/${formatAllDayExclusiveEnd(safeEnd)}`
    : `${formatUtcTimestamp(safeStart)}/${formatUtcTimestamp(safeEnd)}`

  const params = new URLSearchParams()
  params.set('action', 'TEMPLATE')
  params.set('text', event.title.trim() || 'Sự kiện mới')
  params.set('dates', dates)

  if (event.description.trim()) {
    params.set('details', event.description.trim())
  }
  if (event.location.trim()) {
    params.set('location', event.location.trim())
  }

  const rrule = buildRRuleBody(event)
  if (rrule) {
    params.set('recur', `RRULE:${rrule}`)
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

/**
 * RFC 5545 Section 3.1 line folding at 75 octets using CRLF + single space.
 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line

  const chunks: string[] = []
  let current = ''
  let currentBytes = 0
  let maxBytes = 75

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current)
      current = ` ${ch}`
      currentBytes = 1 + chBytes
      maxBytes = 75
    } else {
      current += ch
      currentBytes += chBytes
    }
  }
  if (current.length > 0) chunks.push(current)
  return chunks.join('\r\n')
}

function formatIcsAlarmTrigger(minutes: number): string {
  const mins = Math.max(0, Math.round(minutes))
  if (mins === 0) return 'PT0S'
  if (mins % 1440 === 0) return `-P${mins / 1440}D`
  if (mins % 60 === 0) return `-PT${mins / 60}H`
  return `-PT${mins}M`
}

/**
 * Generates an RFC 5545 compliant `.ics` iCalendar document including
 * `RRULE` and one `VALARM` block per configured reminder.
 */
export function generateIcsContent(
  event: ExportableCalendarEvent,
  nowDate: Date = new Date(),
): string {
  const start = new Date(event.startAt)
  const end = new Date(event.endAt)
  const safeStart = Number.isFinite(start.getTime()) ? start : nowDate
  const safeEnd =
    Number.isFinite(end.getTime()) && end.getTime() >= safeStart.getTime()
      ? end
      : new Date(safeStart.getTime() + 3_600_000)

  const uid = `${event.id || `evt-${safeStart.getTime()}`}@personalhub.app`
  const title = event.title.trim() || 'Sự kiện mới'

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Personal Hub//Calendar//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtcTimestamp(nowDate)}`,
  ]

  if (event.allDay) {
    lines.push(`DTSTART;VALUE=DATE:${formatLocalDateCompact(safeStart)}`)
    lines.push(`DTEND;VALUE=DATE:${formatAllDayExclusiveEnd(safeEnd)}`)
  } else {
    lines.push(`DTSTART:${formatUtcTimestamp(safeStart)}`)
    lines.push(`DTEND:${formatUtcTimestamp(safeEnd)}`)
  }

  lines.push(`SUMMARY:${escapeIcsText(title)}`)

  if (event.description.trim()) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description.trim())}`)
  }
  if (event.location.trim()) {
    lines.push(`LOCATION:${escapeIcsText(event.location.trim())}`)
  }
  if (event.color && CALENDAR_COLOR_META[event.color]) {
    lines.push(`CATEGORIES:${escapeIcsText(CALENDAR_COLOR_META[event.color].label)}`)
  }

  const rrule = buildRRuleBody(event)
  if (rrule) {
    lines.push(`RRULE:${rrule}`)
  }

  const uniqueReminders = [...new Set(event.reminders)]
    .filter((m) => Number.isFinite(m) && m >= 0)
    .sort((a, b) => a - b)

  for (const mins of uniqueReminders) {
    lines.push('BEGIN:VALARM')
    lines.push('ACTION:DISPLAY')
    lines.push(`DESCRIPTION:${escapeIcsText(`Nhắc lịch: ${title}`)}`)
    lines.push(`TRIGGER:${formatIcsAlarmTrigger(mins)}`)
    lines.push('END:VALARM')
  }

  lines.push('END:VEVENT')
  lines.push('END:VCALENDAR')

  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}

export function buildIcsFilename(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return `${slug || 'personal-hub-event'}.ics`
}

export function downloadIcsFile(event: ExportableCalendarEvent): void {
  const content = generateIcsContent(event)
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = buildIcsFilename(event.title)
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
