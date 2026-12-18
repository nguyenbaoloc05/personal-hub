import * as React from 'react'
import { BellRing, Check, Clock, MapPin, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { CalendarColor, CalendarEvent } from '@/db/types'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { playChime, sendDesktopNotification, unlockAudio } from '@/lib/sound'
import {
  CALENDAR_COLOR_META,
  expandCalendarEventsForRange,
  formatReminderLabel,
  formatTimeRange,
} from './calendarUtils'
import { cn, createId } from '@/lib/utils'

export interface ActiveReminderAlert {
  id: string
  eventId: string | null
  title: string
  timeRange: string
  location: string
  reminderText: string
  color: CalendarColor
  isTest?: boolean
}

interface SnoozedReminder {
  dueAt: number
  alert: ActiveReminderAlert
}

const FIRED_STORAGE_KEY = 'pph-calendar-fired-reminders'

function loadFiredKeys(): Set<string> {
  try {
    const raw = sessionStorage.getItem(FIRED_STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function saveFiredKeys(set: Set<string>): void {
  try {
    const recent = Array.from(set).slice(-300)
    sessionStorage.setItem(FIRED_STORAGE_KEY, JSON.stringify(recent))
  } catch {
    // Ignore storage errors
  }
}

/**
 * Pure helper computing reminder triggers within `[nowMs - lookbackMs, nowMs + lookaheadMs]`.
 */
export function findDueCalendarReminders(
  events: CalendarEvent[],
  nowMs: number,
  firedKeys: ReadonlySet<string>,
  lookbackMs = 75_000,
  lookaheadMs = 15_000,
): Array<{ fireKey: string; alert: ActiveReminderAlert }> {
  if (events.length === 0) return []
  const rangeStart = new Date(nowMs - 60_000)
  const rangeEnd = new Date(nowMs + 48 * 3_600_000)
  const occurrences = expandCalendarEventsForRange(events, rangeStart, rangeEnd)
  const due: Array<{ fireKey: string; alert: ActiveReminderAlert }> = []

  for (const occ of occurrences) {
    const reminders = occ.event.reminders
    if (!reminders || reminders.length === 0) continue

    for (const mins of reminders) {
      const triggerMs = occ.startMs - mins * 60_000
      if (nowMs >= triggerMs - lookaheadMs && nowMs <= triggerMs + lookbackMs) {
        const fireKey = `${occ.occurrenceKey}::${mins}`
        if (firedKeys.has(fireKey)) continue

        due.push({
          fireKey,
          alert: {
            id: createId(),
            eventId: occ.event.id,
            title: occ.event.title,
            timeRange: formatTimeRange(occ.start, occ.end, occ.event.allDay),
            location: occ.event.location,
            reminderText: formatReminderLabel(mins),
            color: occ.event.color,
          },
        })
      }
    }
  }

  return due
}

export function useCalendarReminderEngine(events: CalendarEvent[], soundEnabled: boolean) {
  const [alerts, setAlerts] = React.useState<ActiveReminderAlert[]>([])
  const firedKeysRef = React.useRef<Set<string>>(loadFiredKeys())
  const snoozedRef = React.useRef<SnoozedReminder[]>([])

  const fireAlertEffects = React.useCallback(
    (alert: ActiveReminderAlert) => {
      if (soundEnabled) {
        playChime('reminder')
      }
      const bodyParts = [alert.reminderText, alert.timeRange]
      if (alert.location) bodyParts.push(alert.location)
      emitDynamicIslandAlert({
        kind: 'calendar',
        title: alert.title,
        subtitle: `${alert.reminderText} • ${alert.timeRange}`,
        actionTab: 'calendar',
      })
      sendDesktopNotification(alert.title, bodyParts.join(' • '))
    },
    [soundEnabled],
  )

  React.useEffect(() => {
    const checkDue = () => {
      const nowMs = Date.now()
      const newlyTriggered: ActiveReminderAlert[] = []

      // 1. Check scheduled calendar event reminders
      const due = findDueCalendarReminders(events, nowMs, firedKeysRef.current)
      if (due.length > 0) {
        for (const item of due) {
          firedKeysRef.current.add(item.fireKey)
          newlyTriggered.push(item.alert)
        }
        saveFiredKeys(firedKeysRef.current)
      }

      // 2. Check snoozed alerts
      if (snoozedRef.current.length > 0) {
        const stillWaiting: SnoozedReminder[] = []
        for (const s of snoozedRef.current) {
          if (nowMs >= s.dueAt) {
            newlyTriggered.push({
              ...s.alert,
              id: createId(),
              reminderText: 'Nhắc lại sau 5 phút',
            })
          } else {
            stillWaiting.push(s)
          }
        }
        snoozedRef.current = stillWaiting
      }

      if (newlyTriggered.length > 0) {
        for (const alert of newlyTriggered) {
          fireAlertEffects(alert)
        }
        setAlerts((prev) => [...newlyTriggered, ...prev].slice(0, 4))
      }
    }

    checkDue()
    const id = window.setInterval(checkDue, 15_000)
    return () => window.clearInterval(id)
  }, [events, fireAlertEffects])

  const dismissAlert = React.useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id))
  }, [])

  const snoozeAlert5m = React.useCallback((alert: ActiveReminderAlert) => {
    setAlerts((prev) => prev.filter((a) => a.id !== alert.id))
    snoozedRef.current.push({
      dueAt: Date.now() + 5 * 60_000,
      alert,
    })
  }, [])

  const triggerTestReminder = React.useCallback(() => {
    unlockAudio()
    const now = new Date()
    const end = new Date(now.getTime() + 45 * 60_000)
    const testAlert: ActiveReminderAlert = {
      id: createId(),
      eventId: null,
      title: 'Nhắc lịch thử nghiệm — Personal Hub',
      timeRange: formatTimeRange(now, end, false),
      location: 'Hệ thống thông báo đang hoạt động',
      reminderText: 'Đúng giờ',
      color: 'study',
      isTest: true,
    }
    fireAlertEffects(testAlert)
    setAlerts((prev) => [testAlert, ...prev].slice(0, 4))
  }, [fireAlertEffects])

  return {
    alerts,
    dismissAlert,
    snoozeAlert5m,
    triggerTestReminder,
  }
}

interface ReminderBannerStackProps {
  alerts: ActiveReminderAlert[]
  onDismiss: (id: string) => void
  onSnooze5m: (alert: ActiveReminderAlert) => void
}

export function ReminderBannerStack({
  alerts,
  onDismiss,
  onSnooze5m,
}: ReminderBannerStackProps) {
  if (alerts.length === 0) return null

  return (
    <div
      data-testid="calendar-reminder-stack"
      aria-live="assertive"
      className="fixed right-4 top-16 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
    >
      {alerts.map((alert) => {
        const meta = CALENDAR_COLOR_META[alert.color]
        return (
          <div
            key={alert.id}
            data-testid="calendar-reminder-banner"
            className="overflow-hidden rounded-xl border border-border bg-card/95 p-3.5 shadow-2xl backdrop-blur-xl animate-popover-in"
          >
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border',
                  meta.chipClass,
                )}
              >
                <BellRing className="size-4" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                    {alert.reminderText}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismiss(alert.id)}
                    aria-label="Đóng thông báo"
                    className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <p className="text-sm font-semibold leading-snug text-foreground">
                  {alert.title}
                </p>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="size-3" />
                    {alert.timeRange}
                  </span>
                  {alert.location && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="size-3 shrink-0" />
                      <span className="truncate">{alert.location}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onDismiss(alert.id)}
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Check className="size-3" />
                    Đã xem
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onSnooze5m(alert)}
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Clock className="size-3" />
                    Báo lại sau 5p
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
