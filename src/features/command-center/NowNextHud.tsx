import * as React from 'react'
import { ArrowRight, Calendar, CalendarClock, Plus, Radio, SlidersHorizontal, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import type { CalendarEvent, TimeBlock } from '@/db/types'
import { useData } from '@/store/DataContext'
import {
  formatClockSeconds,
  formatFullDateVi,
  formatMinutesCountdown,
  getBlockStatus,
  parseHHMMToMinutes,
  resolveMergedNowAndNext,
  type UnifiedHudEntry,
} from './timeBlockUtils'
import { TimeBlockDialog, type TimeBlockQuickPreset } from './TimeBlockDialog'
import { CalendarEventDialog } from '@/features/calendar/CalendarEventDialog'
import { AutoScheduleDialog } from '@/features/calendar/AutoScheduleDialog'
import { cn } from '@/lib/utils'

interface NowNextHudProps {
  timeBlocks: TimeBlock[]
  calendarEvents?: CalendarEvent[]
  isFocusLocked: boolean
  todayFocusMinutes: number
}

export function NowNextHud({
  timeBlocks,
  calendarEvents = [],
  isFocusLocked,
  todayFocusMinutes,
}: NowNextHudProps) {
  const { tasks } = useData()
  const [now, setNow] = React.useState(() => new Date())
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [autoScheduleOpen, setAutoScheduleOpen] = React.useState(false)
  const [editingBlock, setEditingBlock] = React.useState<TimeBlock | null>(null)
  const [quickPreset, setQuickPreset] = React.useState<TimeBlockQuickPreset>(null)
  const [editingCalendarEvent, setEditingCalendarEvent] = React.useState<CalendarEvent | null>(null)

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const {
    todayBlocks,
    todayEntries,
    currentEntry,
    currentProgressPct,
    currentRemainingMinutes,
    nextEntry,
    minutesUntilNext,
  } = React.useMemo(
    () => resolveMergedNowAndNext(timeBlocks, calendarEvents, now),
    [timeBlocks, calendarEvents, now],
  )

  const openAddDialog = (preset: TimeBlockQuickPreset) => {
    setEditingBlock(null)
    setQuickPreset(preset)
    setDialogOpen(true)
  }

  const openEntry = (entry: UnifiedHudEntry) => {
    if (entry.source === 'calendar' && entry.calendarEvent) {
      setEditingCalendarEvent(entry.calendarEvent)
    } else if (entry.timeBlock) {
      setEditingBlock(entry.timeBlock)
      setQuickPreset(null)
      setDialogOpen(true)
    }
  }

  return (
    <section
      aria-label="Lịch trình hiện tại và kế tiếp"
      className="relative overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-all duration-150 hover:border-foreground/15 dark:hover:border-white/15"
    >
      {/* Ultra-subtle glass top highlight & top-edge specular sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-primary/[0.06] via-primary/[0.015] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-primary/35 to-transparent"
      />

      {/* Clean Minimal Top Bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.05] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              'size-2 rounded-full shrink-0',
              isFocusLocked
                ? 'bg-amber-500 animate-pulse'
                : currentEntry
                  ? 'bg-primary animate-pulse'
                  : 'bg-primary/50',
            )}
          />
          <span className="text-xs font-medium text-muted-foreground truncate">
            {isFocusLocked
              ? 'Đang trong phiên Focus'
              : currentEntry
                ? 'Đang theo lịch trình'
                : 'Nhịp làm việc hôm nay'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden sm:inline-flex items-center rounded-md bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
            Tập trung hôm nay:
            <strong className="ml-1 font-mono text-foreground">{todayFocusMinutes}p</strong>
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setAutoScheduleOpen(true)}
            data-testid="hud-auto-schedule-btn"
            className="h-9 md:h-7 gap-1 px-2.5 md:px-2 text-xs text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 hover:text-cyan-700 dark:hover:text-cyan-300"
            title="Tự động xếp task chưa xong vào khoảng trống hôm nay"
          >
            <Wand2 className="size-3.5 md:size-3" />
            <span className="hidden sm:inline">Tự xếp lịch hôm nay</span>
            <span className="sm:hidden">Xếp lịch</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => openAddDialog('now')}
            className="h-9 md:h-7 gap-1.5 px-2.5 md:px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <SlidersHorizontal className="size-3.5 md:size-3" />
            <span className="tabular-nums">Lịch ({todayEntries.length})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => openAddDialog('now')}
            aria-label="Thêm khung giờ"
            className="h-9 md:h-7 gap-1 px-2.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span className="hidden sm:inline">Thêm lịch</span>
          </Button>
        </div>
      </div>

      {/* Main 3-Panel HUD Grid with ultra-soft dividers */}
      <div className="relative grid grid-cols-1 divide-y divide-slate-200/60 dark:divide-white/[0.05] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* 1. Prominent Real-time Digital Clock */}
        <div className="flex flex-col justify-center p-4 sm:p-6 lg:col-span-4">
          <div
            data-testid="hud-clock"
            className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-foreground sm:text-5xl md:text-[3.25rem] leading-none"
          >
            {formatClockSeconds(now)}
          </div>
          <p className="mt-2 text-xs font-medium text-muted-foreground">
            {formatFullDateVi(now)}
          </p>
        </div>

        {/* 2. Current Entry (Merged TimeBlock + CalendarEvent) */}
        <div className="flex flex-col justify-between p-4 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
              <Radio className="size-3.5" />
              Đang thực hiện
            </span>
            {currentEntry && (
              <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {currentEntry.startTime} – {currentEntry.endTime}
              </span>
            )}
          </div>

          {currentEntry ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEntry(currentEntry)}
                  className="text-left text-sm font-semibold leading-snug hover:underline underline-offset-4 cursor-pointer line-clamp-2 flex items-center gap-1.5"
                >
                  {currentEntry.source === 'calendar' && (
                    <Calendar className="size-3.5 shrink-0 text-primary" />
                  )}
                  <span className="line-clamp-2">{currentEntry.title}</span>
                </button>
                <Badge
                  variant="outline"
                  className={cn('shrink-0 text-[10px]', currentEntry.badgeClass)}
                >
                  {currentEntry.badgeLabel}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <Progress
                  value={currentProgressPct}
                  className="h-1.5"
                  indicatorClassName="bg-accent-gradient"
                />
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-primary font-medium">
                    Còn {formatMinutesCountdown(currentRemainingMinutes)}
                  </span>
                  <span className="text-muted-foreground">{currentProgressPct}%</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Chưa có khung giờ nào đang diễn ra.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAddDialog('now')}
                className="h-7 shrink-0 gap-1 px-2.5 text-xs"
              >
                <Plus className="size-3" />
                Tạo ngay
              </Button>
            </div>
          )}
        </div>

        {/* 3. Next Entry (Merged TimeBlock + CalendarEvent) */}
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-secondary)]">
              <ArrowRight className="size-3.5" />
              Tiếp theo
            </span>
            {nextEntry && (
              <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {nextEntry.startTime} – {nextEntry.endTime}
              </span>
            )}
          </div>

          {nextEntry ? (
            <div className="mt-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEntry(nextEntry)}
                  className="text-left text-sm font-semibold leading-snug hover:underline underline-offset-4 cursor-pointer flex items-center gap-1.5"
                >
                  {nextEntry.source === 'calendar' && (
                    <Calendar className="size-3.5 shrink-0 text-[var(--accent-secondary)]" />
                  )}
                  <span className="line-clamp-2">{nextEntry.title}</span>
                </button>
                <Badge
                  variant="outline"
                  className={cn('shrink-0 text-[10px]', nextEntry.badgeClass)}
                >
                  {nextEntry.badgeLabel}
                </Badge>
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-[var(--accent-secondary)]">
                  <CalendarClock className="size-3" />
                  Bắt đầu sau {formatMinutesCountdown(minutesUntilNext)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Chưa có khung giờ kế tiếp trong ngày.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAddDialog('next')}
                className="h-7 shrink-0 gap-1 px-2.5 text-xs"
              >
                <Plus className="size-3" />
                Lên lịch
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Compact Interactive Day Timeline Strip (TimeBlocks + Calendar Events) */}
      {todayEntries.length > 0 && (
        <div
          aria-label="Timeline khung giờ hôm nay"
          className="relative border-t border-slate-200/60 dark:border-white/[0.05] bg-muted/15 px-5 py-2.5 sm:px-6"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {todayEntries.map((entry) => {
              const status = getBlockStatus(entry, now)
              const duration = Math.max(
                20,
                parseHHMMToMinutes(entry.endTime) - parseHHMMToMinutes(entry.startTime),
              )
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => openEntry(entry)}
                  style={{
                    flexGrow: duration,
                    flexBasis: `${Math.min(220, Math.max(104, duration * 1.4))}px`,
                  }}
                  title={`${entry.startTime}–${entry.endTime} • ${entry.title} (${entry.badgeLabel})`}
                  className={cn(
                    'group relative flex min-w-[104px] items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition-all duration-150 cursor-pointer',
                    status === 'live'
                      ? 'border-primary/45 bg-primary/10 text-foreground shadow-2xs'
                      : status === 'done'
                        ? 'border-border/50 bg-background/40 text-muted-foreground opacity-65 hover:opacity-95'
                        : 'border-border/75 bg-background/70 text-foreground hover:border-foreground/20 dark:hover:border-white/20',
                  )}
                >
                  {status === 'live' && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-gradient"
                    />
                  )}
                  <span className="flex items-center gap-1 truncate text-[11px] font-medium">
                    {entry.source === 'calendar' && (
                      <Calendar className="size-3 shrink-0 text-primary" />
                    )}
                    <span className="truncate">{entry.title}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {entry.startTime}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <TimeBlockDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        todayBlocks={todayBlocks}
        initialEditingBlock={editingBlock}
        quickPreset={quickPreset}
      />

      <CalendarEventDialog
        open={editingCalendarEvent !== null}
        onOpenChange={(open) => {
          if (!open) setEditingCalendarEvent(null)
        }}
        event={editingCalendarEvent}
      />

      <AutoScheduleDialog
        open={autoScheduleOpen}
        onOpenChange={setAutoScheduleOpen}
        tasks={tasks}
        calendarEvents={calendarEvents}
        timeBlocks={timeBlocks}
      />
    </section>
  )
}
