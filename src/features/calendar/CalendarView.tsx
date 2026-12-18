import * as React from 'react'
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  List,
  Loader2,
  MapPin,
  Plus,
  Repeat,
  Smartphone,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import type { CalendarEvent } from '@/db/types'
import { toLocalDateKey } from '@/lib/date'
import {
  getDesktopNotificationStatus,
  requestDesktopNotificationPermission,
  type DesktopNotificationStatus,
} from '@/lib/sound'
import {
  getCurrentDevicePushState,
  sendTestWebPush,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
  type DevicePushStatus,
} from '@/lib/pushNotifications'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import {
  CALENDAR_COLOR_META,
  expandCalendarEventsForRange,
  formatReminderLabel,
  formatTimeRange,
  getMonthGridDays,
  getWeekDays,
  layoutDayTimedOccurrences,
  RECURRENCE_LABELS,
  type CalendarOccurrence,
} from './calendarUtils'
import { CalendarEventDialog, type CalendarSlotPrefill } from './CalendarEventDialog'
import { AutoScheduleDialog } from './AutoScheduleDialog'
import { cn } from '@/lib/utils'

export type CalendarViewMode = 'week' | 'month' | 'agenda'

interface CalendarViewProps {
  events: CalendarEvent[]
  onTriggerTestReminder: () => void
}

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const HOUR_HEIGHT_PX = 56
const WEEKDAY_SHORT_MON_FIRST = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

function readDefaultViewMode(): CalendarViewMode {
  if (typeof window !== 'undefined' && window.innerWidth < 768) return 'agenda'
  return 'week'
}

export function CalendarView({ events, onTriggerTestReminder }: CalendarViewProps) {
  const { user } = useAuth()
  const { tasks, timeBlocks } = useData()
  const { toast } = useToast()
  const [viewMode, setViewMode] = React.useState<CalendarViewMode>(() => readDefaultViewMode())
  const [anchorDate, setAnchorDate] = React.useState<Date>(() => new Date())
  const [now, setNow] = React.useState<Date>(() => new Date())
  const [notifStatus, setNotifStatus] = React.useState<DesktopNotificationStatus>(() =>
    getDesktopNotificationStatus(),
  )
  const [pushStatus, setPushStatus] = React.useState<DevicePushStatus | null>(null)
  const [pushBusy, setPushBusy] = React.useState(false)
  const [testPushBusy, setTestPushBusy] = React.useState(false)
  const [autoScheduleOpen, setAutoScheduleOpen] = React.useState(false)

  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingEvent, setEditingEvent] = React.useState<CalendarEvent | null>(null)
  const [slotPrefill, setSlotPrefill] = React.useState<CalendarSlotPrefill | null>(null)

  const weekScrollRef = React.useRef<HTMLDivElement>(null)

  // Hydrate current device's Web Push subscription state from browser + Supabase
  React.useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void getCurrentDevicePushState(user.id).then((status) => {
      if (!cancelled) {
        setPushStatus(status)
        setNotifStatus(getDesktopNotificationStatus())
      }
    })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  // Live current time tick every 30s for the red indicator bar
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  // Auto-scroll Week grid to ~07:00 or 2h before current hour
  React.useEffect(() => {
    if (viewMode === 'week' && weekScrollRef.current) {
      const targetHour = Math.max(0, Math.min(18, new Date().getHours() - 2))
      weekScrollRef.current.scrollTop = targetHour * HOUR_HEIGHT_PX
    }
  }, [viewMode])

  const todayKey = toLocalDateKey(now)
  const weekDays = React.useMemo(() => getWeekDays(anchorDate), [anchorDate])
  const monthDays = React.useMemo(() => getMonthGridDays(anchorDate), [anchorDate])

  // Compute query range based on active view
  const { rangeStart, rangeEnd } = React.useMemo(() => {
    if (viewMode === 'week') {
      const start = new Date(weekDays[0])
      start.setHours(0, 0, 0, 0)
      const end = new Date(weekDays[6])
      end.setHours(23, 59, 59, 999)
      return { rangeStart: start, rangeEnd: end }
    }
    if (viewMode === 'month') {
      const start = new Date(monthDays[0])
      start.setHours(0, 0, 0, 0)
      const end = new Date(monthDays[monthDays.length - 1])
      end.setHours(23, 59, 59, 999)
      return { rangeStart: start, rangeEnd: end }
    }
    // Agenda: selected day + next 13 days (2 weeks ahead)
    const start = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate(), 0, 0, 0, 0)
    const end = new Date(start)
    end.setDate(start.getDate() + 13)
    end.setHours(23, 59, 59, 999)
    return { rangeStart: start, rangeEnd: end }
  }, [viewMode, weekDays, monthDays, anchorDate])

  const occurrences = React.useMemo(
    () => expandCalendarEventsForRange(events, rangeStart, rangeEnd),
    [events, rangeStart, rangeEnd],
  )

  const openCreateAtSlot = (dateKey: string, hour?: number, allDay = false) => {
    setEditingEvent(null)
    if (typeof hour === 'number') {
      const startH = String(hour).padStart(2, '0')
      const endH = String(Math.min(23, hour + 1)).padStart(2, '0')
      setSlotPrefill({
        dateKey,
        startTime: `${startH}:00`,
        endTime: hour === 23 ? '23:55' : `${endH}:00`,
        allDay: false,
      })
    } else {
      setSlotPrefill({ dateKey, allDay })
    }
    setDialogOpen(true)
  }

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEvent(ev)
    setSlotPrefill(null)
    setDialogOpen(true)
  }

  const handleNavigateRange = (delta: -1 | 1) => {
    setAnchorDate((prev) => {
      const next = new Date(prev)
      if (viewMode === 'week') next.setDate(prev.getDate() + delta * 7)
      else if (viewMode === 'month') next.setMonth(prev.getMonth() + delta)
      else next.setDate(prev.getDate() + delta * 7)
      return next
    })
  }

  const handleEnablePush = async () => {
    if (!user?.id) return
    setPushBusy(true)
    try {
      const updated = await subscribeDeviceToPush(user.id)
      setPushStatus(updated)
      setNotifStatus(getDesktopNotificationStatus())
      toast({
        title: 'Đã bật thông báo đẩy cho thiết bị này',
        description: 'Bạn sẽ nhận nhắc lịch ngay cả khi tắt trình duyệt hoặc khóa màn hình.',
        variant: 'success',
      })
    } catch (err) {
      // Fallback to basic desktop permission check if browser lacks PushManager
      if (!pushStatus?.supported) {
        const perm = await requestDesktopNotificationPermission()
        setNotifStatus(perm)
      }
      toast({
        title: 'Chưa thể bật thông báo đẩy',
        description:
          err instanceof Error
            ? err.message
            : 'Kiểm tra quyền thông báo trên trình duyệt hoặc thêm ứng dụng vào Màn hình chính.',
      })
    } finally {
      setPushBusy(false)
    }
  }

  const handleDisablePush = async () => {
    if (!user?.id) return
    setPushBusy(true)
    try {
      const updated = await unsubscribeDeviceFromPush(user.id)
      setPushStatus(updated)
      toast({
        title: 'Đã tắt thông báo đẩy trên thiết bị này',
        description: 'Bạn vẫn nhận được thẻ nhắc & âm thanh khi đang mở Personal Hub.',
      })
    } finally {
      setPushBusy(false)
    }
  }

  const handleTestReminder = async () => {
    onTriggerTestReminder()
    if (!pushStatus?.subscribed) return
    setTestPushBusy(true)
    try {
      const res = await sendTestWebPush(pushStatus.endpoint)
      if (res.ok) {
        toast({
          title: 'Đã gửi Web Push thử nghiệm',
          description: `Đã bắn thông báo đẩy thật tới ${res.sent} thiết bị đã đăng ký.`,
          variant: 'success',
        })
      } else if (res.message) {
        toast({
          title: 'Không thể gửi Web Push thử nghiệm',
          description: res.message,
        })
      }
    } finally {
      setTestPushBusy(false)
    }
  }

  const headerRangeLabel = React.useMemo(() => {
    if (viewMode === 'month') {
      return `Tháng ${anchorDate.getMonth() + 1}, ${anchorDate.getFullYear()}`
    }
    if (viewMode === 'week') {
      const first = weekDays[0]
      const last = weekDays[6]
      const fStr = `${String(first.getDate()).padStart(2, '0')}/${String(first.getMonth() + 1).padStart(2, '0')}`
      const lStr = `${String(last.getDate()).padStart(2, '0')}/${String(last.getMonth() + 1).padStart(2, '0')}/${last.getFullYear()}`
      return `${fStr} – ${lStr}`
    }
    const end = new Date(anchorDate)
    end.setDate(anchorDate.getDate() + 13)
    return `Lịch trình ${String(anchorDate.getDate()).padStart(2, '0')}/${String(anchorDate.getMonth() + 1).padStart(2, '0')} – ${String(end.getDate()).padStart(2, '0')}/${String(end.getMonth() + 1).padStart(2, '0')}`
  }, [viewMode, anchorDate, weekDays])

  const nowMinutesPct = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100

  // Group occurrences by local dateKey for Month and Agenda views
  const occurrencesByDay = React.useMemo(() => {
    const map = new Map<string, CalendarOccurrence[]>()
    for (const occ of occurrences) {
      const list = map.get(occ.dateKey) ?? []
      list.push(occ)
      map.set(occ.dateKey, list)
    }
    return map
  }, [occurrences])

  const agendaDays = React.useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate() + i)
      const key = toLocalDateKey(d)
      return { date: d, key, items: occurrencesByDay.get(key) ?? [] }
    }).filter((entry, idx) => idx === 0 || entry.items.length > 0)
  }, [anchorDate, occurrencesByDay])

  return (
    <div className="space-y-4">
      {/* Top Calendar Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAnchorDate(new Date())}
            className="h-10 md:h-8 px-3 text-xs"
          >
            Hôm nay
          </Button>
          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => handleNavigateRange(-1)}
              aria-label="Kỳ trước"
              className="size-9 md:size-7"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => handleNavigateRange(1)}
              aria-label="Kỳ sau"
              className="size-9 md:size-7"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <h1 className="font-heading text-base font-semibold tracking-tight sm:text-xl tabular-nums">
            {headerRangeLabel}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Switcher */}
          <div
            role="group"
            aria-label="Chế độ xem lịch"
            className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5"
          >
            {(
              [
                { id: 'agenda', label: 'Ngày' },
                { id: 'week', label: 'Tuần' },
                { id: 'month', label: 'Tháng' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`calendar-view-${m.id}`}
                onClick={() => setViewMode(m.id)}
                className={cn(
                  'min-h-[36px] md:min-h-0 rounded-md px-3 md:px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                  viewMode === m.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Push Notification Enable / Status Toggle */}
          <Button
            type="button"
            size="sm"
            variant={pushStatus?.subscribed ? 'outline' : 'outline'}
            disabled={pushBusy}
            onClick={() => void handleEnablePush()}
            data-testid="calendar-enable-notif-btn"
            className={cn(
              'h-10 md:h-8 gap-1.5 text-xs',
              pushStatus?.subscribed &&
                'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15',
            )}
          >
            {pushBusy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : pushStatus?.subscribed ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <BellRing
                className={cn(
                  'size-3.5',
                  notifStatus === 'granted' ? 'text-primary' : 'text-muted-foreground',
                )}
              />
            )}
            <span>
              {pushStatus?.subscribed ? 'Thông báo đẩy: Bật' : 'Bật thông báo'}
            </span>
          </Button>

          {/* Test Notification Trigger */}
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={testPushBusy}
            onClick={() => void handleTestReminder()}
            data-testid="calendar-test-notif-btn"
            className="h-10 md:h-8 gap-1.5 text-xs"
          >
            {testPushBusy ? (
              <Loader2 className="size-3.5 animate-spin text-primary" />
            ) : (
              <Bell className="size-3.5 text-primary" />
            )}
            <span>Test thông báo</span>
          </Button>

          {/* Smart Auto-Scheduler Trigger */}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAutoScheduleOpen(true)}
            data-testid="calendar-auto-schedule-btn"
            className="h-10 md:h-8 gap-1.5 text-xs border-cyan-500/35 bg-cyan-500/[0.08] text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15"
          >
            <Wand2 className="size-3.5" />
            <span>Tự xếp lịch hôm nay</span>
          </Button>

          {/* Create Event CTA */}
          <Button
            type="button"
            size="sm"
            onClick={() => openCreateAtSlot(todayKey)}
            data-testid="calendar-create-btn"
            className="h-10 md:h-8 gap-1.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span>Tạo sự kiện</span>
          </Button>
        </div>
      </div>

      {/* Mobile Push Status & iPhone PWA Guidance Strip */}
      <div
        data-testid="calendar-push-status-bar"
        className={cn(
          'flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between',
          pushStatus?.subscribed
            ? 'border-emerald-500/30 bg-emerald-500/[0.06]'
            : pushStatus?.needsIosInstall
              ? 'border-amber-500/35 bg-amber-500/[0.07]'
              : 'border-slate-200/70 dark:border-white/[0.06] bg-card/70',
        )}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          {pushStatus?.subscribed ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
          ) : (
            <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" />
          )}
          <div className="space-y-0.5 leading-relaxed">
            {pushStatus?.subscribed ? (
              <p className="font-medium text-foreground">
                Đã bật thông báo đẩy cho thiết bị này
                {pushStatus.deviceCount > 1 && (
                  <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                    ({pushStatus.deviceCount} thiết bị đang đồng bộ)
                  </span>
                )}
              </p>
            ) : pushStatus?.needsIosInstall ? (
              <p className="font-medium text-foreground">
                Trên iPhone: bấm <strong>Chia sẻ (Share) → Thêm vào MH chính</strong>, sau đó mở Orbit từ màn hình chính để bật thông báo đẩy khóa màn hình.
              </p>
            ) : (
              <p className="text-muted-foreground">
                Bấm <strong className="text-foreground">Bật thông báo</strong> để nhận nhắc lịch đẩy trên điện thoại ngay cả khi khóa màn hình.
              </p>
            )}
            {!pushStatus?.needsIosInstall && (
              <p className="text-[11px] text-muted-foreground">
                Mẹo iPhone: mở bằng Safari → bấm <strong>Chia sẻ → Thêm vào MH chính</strong> để nhận thông báo đẩy như ứng dụng gốc.
              </p>
            )}
          </div>
        </div>

        {pushStatus?.subscribed && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pushBusy}
            onClick={() => void handleDisablePush()}
            className="h-7 shrink-0 gap-1.5 self-end text-[11px] text-muted-foreground hover:text-destructive sm:self-center"
          >
            <BellOff className="size-3.5" />
            Tắt thiết bị này
          </Button>
        )}
      </div>

      {/* ================================================================
          VIEW 1: WEEK GRID (7 Days x 24 Hours + Red Current-Time Line)
         ================================================================ */}
      {viewMode === 'week' && (
        <Card className="overflow-hidden" data-testid="calendar-week-grid">
          {/* Sticky Weekday Header + All-Day Row */}
          <div className="overflow-x-auto">
            <div className="min-w-[740px]">
              {/* Day Headers */}
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-slate-200/60 dark:border-white/[0.06] bg-muted/20">
                <div className="flex items-center justify-center border-r border-slate-200/60 dark:border-white/[0.05] font-mono text-[10px] text-muted-foreground">
                  GMT+7
                </div>
                {weekDays.map((day, idx) => {
                  const dk = toLocalDateKey(day)
                  const isToday = dk === todayKey
                  return (
                    <div
                      key={dk}
                      className={cn(
                        'flex flex-col items-center justify-center py-2.5 border-r last:border-r-0 border-slate-200/60 dark:border-white/[0.05]',
                        isToday && 'bg-primary/[0.06]',
                      )}
                    >
                      <span
                        className={cn(
                          'font-mono text-[10px] uppercase tracking-wider',
                          isToday ? 'font-semibold text-primary' : 'text-muted-foreground',
                        )}
                      >
                        {WEEKDAY_SHORT_MON_FIRST[idx]}
                      </span>
                      <span
                        className={cn(
                          'mt-1 flex size-7 items-center justify-center rounded-full font-mono text-sm font-semibold tabular-nums',
                          isToday ? 'bg-primary text-primary-foreground' : 'text-foreground',
                        )}
                      >
                        {day.getDate()}
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* All-day Events Row */}
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-slate-200/60 dark:border-white/[0.06] bg-muted/10 min-h-[34px]">
                <div className="flex items-center justify-center border-r border-slate-200/60 dark:border-white/[0.05] text-[10px] text-muted-foreground">
                  Cả ngày
                </div>
                {weekDays.map((day) => {
                  const dk = toLocalDateKey(day)
                  const allDayItems = occurrences.filter(
                    (o) => o.event.allDay && o.dateKey === dk,
                  )
                  return (
                    <div
                      key={dk}
                      onClick={() => openCreateAtSlot(dk, undefined, true)}
                      className="flex flex-col gap-1 border-r last:border-r-0 border-slate-200/60 dark:border-white/[0.05] p-1 cursor-pointer hover:bg-accent/30 transition-colors"
                    >
                      {allDayItems.map((occ) => (
                        <button
                          key={occ.occurrenceKey}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openEditEvent(occ.event)
                          }}
                          className={cn(
                            'w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-90',
                            CALENDAR_COLOR_META[occ.event.color].chipClass,
                          )}
                        >
                          {occ.event.title}
                        </button>
                      ))}
                    </div>
                  )
                })}
              </div>

              {/* Scrollable 24-Hour Time Grid */}
              <div
                ref={weekScrollRef}
                className="relative max-h-[620px] overflow-y-auto"
              >
                <div
                  className="grid grid-cols-[56px_repeat(7,1fr)] relative"
                  style={{ height: `${24 * HOUR_HEIGHT_PX}px` }}
                >
                  {/* Hour Labels Column */}
                  <div className="relative border-r border-slate-200/60 dark:border-white/[0.05]">
                    {HOURS.map((h) => (
                      <div
                        key={h}
                        style={{ height: `${HOUR_HEIGHT_PX}px` }}
                        className="relative pr-2 text-right"
                      >
                        <span className="relative -top-2 font-mono text-[10px] text-muted-foreground/80 tabular-nums">
                          {h === 0 ? '' : `${String(h).padStart(2, '0')}:00`}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* 7 Day Columns */}
                  {weekDays.map((day) => {
                    const dk = toLocalDateKey(day)
                    const isToday = dk === todayKey
                    const positioned = layoutDayTimedOccurrences(occurrences, day)

                    return (
                      <div
                        key={dk}
                        className={cn(
                          'relative border-r last:border-r-0 border-slate-200/60 dark:border-white/[0.05]',
                          isToday && 'bg-primary/[0.025]',
                        )}
                      >
                        {/* 24 Clickable Hour Cells */}
                        {HOURS.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => openCreateAtSlot(dk, h)}
                            aria-label={`Tạo sự kiện ${dk} lúc ${String(h).padStart(2, '0')}:00`}
                            style={{ height: `${HOUR_HEIGHT_PX}px` }}
                            className="block w-full border-b border-slate-200/50 dark:border-white/[0.04] hover:bg-primary/[0.06] transition-colors duration-100 cursor-pointer"
                          />
                        ))}

                        {/* Red Current-Time Line */}
                        {isToday && (
                          <div
                            data-testid="calendar-now-line"
                            style={{ top: `${nowMinutesPct}%` }}
                            className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                          >
                            <span className="-ml-1 size-2 rounded-full bg-rose-500 shadow-sm" />
                            <span className="h-[1.5px] flex-1 bg-rose-500" />
                          </div>
                        )}

                        {/* Positioned Timed Events */}
                        {positioned.map((item) => {
                          const { occurrence, topPct, heightPct, col, totalCols } = item
                          const ev = occurrence.event
                          const widthPct = 100 / totalCols
                          const leftPct = col * widthPct
                          const meta = CALENDAR_COLOR_META[ev.color]
                          return (
                            <button
                              key={occurrence.occurrenceKey}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                openEditEvent(ev)
                              }}
                              style={{
                                top: `${topPct}%`,
                                height: `${heightPct}%`,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 4px)`,
                              }}
                              title={`${ev.title} (${formatTimeRange(occurrence.start, occurrence.end, false)})${ev.location ? ` • ${ev.location}` : ''}`}
                              className={cn(
                                'absolute z-10 overflow-hidden rounded-lg border px-1.5 py-1 text-left shadow-2xs transition-all duration-150 hover:z-30 hover:brightness-105 cursor-pointer',
                                meta.chipClass,
                              )}
                            >
                              <div className="flex items-center gap-1 leading-tight">
                                <span className="truncate text-[11px] font-semibold">
                                  {ev.title}
                                </span>
                                {ev.recurrence !== 'none' && (
                                  <Repeat className="size-2.5 shrink-0 opacity-75" />
                                )}
                              </div>
                              <div className="mt-0.5 truncate font-mono text-[9.5px] opacity-80 tabular-nums">
                                {formatTimeRange(occurrence.start, occurrence.end, false)}
                              </div>
                              {ev.location && heightPct > 5.5 && (
                                <div className="mt-0.5 truncate text-[9.5px] opacity-75">
                                  {ev.location}
                                </div>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ================================================================
          VIEW 2: MONTH GRID
         ================================================================ */}
      {viewMode === 'month' && (
        <Card className="overflow-hidden" data-testid="calendar-month-grid">
          <div className="grid grid-cols-7 border-b border-slate-200/60 dark:border-white/[0.06] bg-muted/20">
            {WEEKDAY_SHORT_MON_FIRST.map((lbl) => (
              <div
                key={lbl}
                className="py-2 text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {lbl}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/60 dark:divide-white/[0.05]">
            {monthDays.map((day) => {
              const dk = toLocalDateKey(day)
              const isCurrentMonth = day.getMonth() === anchorDate.getMonth()
              const isToday = dk === todayKey
              const dayItems = occurrencesByDay.get(dk) ?? []

              return (
                <div
                  key={dk}
                  onClick={() => openCreateAtSlot(dk, 9)}
                  className={cn(
                    'min-h-[96px] sm:min-h-[112px] p-1.5 transition-colors duration-150 hover:bg-accent/35 cursor-pointer',
                    !isCurrentMonth && 'opacity-45 bg-muted/15',
                    isToday && 'bg-primary/[0.05]',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        'inline-flex size-6 items-center justify-center rounded-full font-mono text-xs font-medium tabular-nums',
                        isToday ? 'bg-primary text-primary-foreground font-semibold' : 'text-foreground',
                      )}
                    >
                      {day.getDate()}
                    </span>
                  </div>

                  <div className="mt-1 space-y-1">
                    {dayItems.slice(0, 3).map((occ) => (
                      <button
                        key={occ.occurrenceKey}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditEvent(occ.event)
                        }}
                        className={cn(
                          'flex w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-left text-[10.5px] font-medium transition-opacity hover:opacity-90 cursor-pointer',
                          CALENDAR_COLOR_META[occ.event.color].chipClass,
                        )}
                      >
                        {!occ.event.allDay && (
                          <span className="shrink-0 font-mono text-[9.5px] opacity-80 tabular-nums">
                            {String(occ.start.getHours()).padStart(2, '0')}:
                            {String(occ.start.getMinutes()).padStart(2, '0')}
                          </span>
                        )}
                        <span className="truncate">{occ.event.title}</span>
                      </button>
                    ))}
                    {dayItems.length > 3 && (
                      <div className="px-1 font-mono text-[10px] text-muted-foreground">
                        +{dayItems.length - 3} sự kiện
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* ================================================================
          VIEW 3: DAY / AGENDA LIST (Mobile-first crisp schedule)
         ================================================================ */}
      {viewMode === 'agenda' && (
        <div className="space-y-3" data-testid="calendar-agenda-view">
          {agendaDays.some((d) => d.items.length > 0) ? (
            agendaDays.map((dayEntry) => {
              const isToday = dayEntry.key === todayKey
              const weekdayLabel = dayEntry.date.toLocaleDateString('vi-VN', {
                weekday: 'long',
                day: '2-digit',
                month: '2-digit',
              })
              return (
                <Card key={dayEntry.key} className="overflow-hidden">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.05] bg-muted/20 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'text-xs font-semibold capitalize',
                          isToday ? 'text-primary' : 'text-foreground',
                        )}
                      >
                        {isToday ? `Hôm nay — ${weekdayLabel}` : weekdayLabel}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openCreateAtSlot(dayEntry.key, 9)}
                      className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="size-3" />
                      Thêm
                    </Button>
                  </div>

                  {dayEntry.items.length > 0 ? (
                    <div className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                      {dayEntry.items.map((occ) => {
                        const ev = occ.event
                        const meta = CALENDAR_COLOR_META[ev.color]
                        const hasUrl = /^https?:\/\//i.test(ev.location.trim())
                        return (
                          <div
                            key={occ.occurrenceKey}
                            onClick={() => openEditEvent(ev)}
                            className="flex items-start gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/40 cursor-pointer"
                          >
                            <span
                              className="mt-1 h-9 w-1 rounded-full shrink-0"
                              style={{ backgroundColor: meta.barColor }}
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-foreground break-words">
                                  {ev.title}
                                </span>
                                <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums shrink-0">
                                  {formatTimeRange(occ.start, occ.end, ev.allDay)}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                <Badge variant="outline" className={cn('px-1.5 py-0 text-[10px]', meta.chipClass)}>
                                  {meta.label}
                                </Badge>
                                {ev.recurrence !== 'none' && (
                                  <span className="inline-flex items-center gap-1">
                                    <Repeat className="size-3" />
                                    {RECURRENCE_LABELS[ev.recurrence]}
                                  </span>
                                )}
                                {ev.reminders.length > 0 && (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                                    <Bell className="size-3 text-primary" />
                                    {ev.reminders.map(formatReminderLabel).join(', ')}
                                  </span>
                                )}
                              </div>

                              {ev.location && (
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                  <MapPin className="size-3 shrink-0" />
                                  {hasUrl ? (
                                    <a
                                      href={ev.location.trim()}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 text-primary hover:underline truncate"
                                    >
                                      <span className="truncate">{ev.location}</span>
                                      <ExternalLink className="size-3 shrink-0" />
                                    </a>
                                  ) : (
                                    <span className="truncate">{ev.location}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="px-4 py-3 text-xs text-muted-foreground">
                      Không có sự kiện nào trong ngày này.
                    </p>
                  )}
                </Card>
              )
            })
          ) : (
            <EmptyState
              icon={List}
              title="Chưa có sự kiện nào trong 2 tuần tới"
              description="Bấm Tạo sự kiện để lên lịch học tập, đồ án hoặc lịch lặp hằng tuần kèm nhắc nhở."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openCreateAtSlot(todayKey, 9)}
                  className="gap-1.5"
                >
                  <Sparkles className="size-3.5" />
                  Tạo sự kiện đầu tiên
                </Button>
              }
            />
          )}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      <CalendarEventDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editingEvent}
        prefill={slotPrefill}
      />

      {/* Smart Auto-Scheduler Preview Modal */}
      <AutoScheduleDialog
        open={autoScheduleOpen}
        onOpenChange={setAutoScheduleOpen}
        tasks={tasks}
        calendarEvents={events}
        timeBlocks={timeBlocks}
      />
    </div>
  )
}
