import * as React from 'react'
import { ArrowRight, CalendarClock, Plus, Radio, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import type { TimeBlock } from '@/db/types'
import { CATEGORY_META } from '@/features/todo/taskUtils'
import {
  formatClockSeconds,
  formatFullDateVi,
  formatMinutesCountdown,
  resolveNowAndNext,
} from './timeBlockUtils'
import { TimeBlockDialog, type TimeBlockQuickPreset } from './TimeBlockDialog'
import { cn } from '@/lib/utils'

interface NowNextHudProps {
  timeBlocks: TimeBlock[]
  isFocusLocked: boolean
  todayFocusMinutes: number
}

export function NowNextHud({
  timeBlocks,
  isFocusLocked,
  todayFocusMinutes,
}: NowNextHudProps) {
  const [now, setNow] = React.useState(() => new Date())
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [editingBlock, setEditingBlock] = React.useState<TimeBlock | null>(null)
  const [quickPreset, setQuickPreset] = React.useState<TimeBlockQuickPreset>(null)

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const {
    todayBlocks,
    currentBlock,
    currentProgressPct,
    currentRemainingMinutes,
    nextBlock,
    minutesUntilNext,
  } = React.useMemo(() => resolveNowAndNext(timeBlocks, now), [timeBlocks, now])

  const openAddDialog = (preset: TimeBlockQuickPreset) => {
    setEditingBlock(null)
    setQuickPreset(preset)
    setDialogOpen(true)
  }

  const openEditDialog = (block: TimeBlock) => {
    setEditingBlock(block)
    setQuickPreset(null)
    setDialogOpen(true)
  }

  return (
    <section
      aria-label="Now & Next HUD"
      className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
    >
      {/* Top Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'size-2 rounded-full shrink-0',
              isFocusLocked
                ? 'bg-amber-500 animate-pulse'
                : currentBlock
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-sky-500',
            )}
          />
          <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-muted-foreground truncate">
            COMMAND HUD //{' '}
            <span className="text-foreground">
              {isFocusLocked
                ? 'FOCUS LOCKED'
                : currentBlock
                  ? 'BLOCK ACTIVE'
                  : 'STANDBY'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex items-center rounded border border-border/80 bg-background/70 px-2 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
            FOCUS TODAY: <strong className="ml-1 text-foreground">{todayFocusMinutes}m</strong>
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => openAddDialog('now')}
            className="h-7 gap-1.5 px-2 font-mono text-[11px]"
          >
            <SlidersHorizontal className="size-3" />
            <span>Time-blocks ({todayBlocks.length})</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => openAddDialog('now')}
            aria-label="Thêm time-block"
            className="h-7 gap-1 px-2.5 text-xs"
          >
            <Plus className="size-3.5" />
            <span className="hidden sm:inline">Thêm block</span>
          </Button>
        </div>
      </div>

      {/* Main 3-Panel HUD Grid */}
      <div className="grid grid-cols-1 divide-y divide-border/70 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* 1. Real-time Digital Clock */}
        <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              LOCAL TIME
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">24H LIVE</span>
          </div>

          <div className="my-2">
            <div
              data-testid="hud-clock"
              className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-foreground sm:text-[2.65rem] leading-none"
            >
              {formatClockSeconds(now)}
            </div>
            <p className="mt-2 font-mono text-xs text-muted-foreground">
              {formatFullDateVi(now)}
            </p>
          </div>
        </div>

        {/* 2. CURRENT BLOCK */}
        <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              <Radio className="size-3" />
              CURRENT BLOCK
            </span>
            {currentBlock ? (
              <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {currentBlock.startTime} – {currentBlock.endTime}
              </span>
            ) : (
              <span className="font-mono text-[10px] uppercase text-muted-foreground">
                FREE WINDOW
              </span>
            )}
          </div>

          {currentBlock ? (
            <div className="mt-2.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditDialog(currentBlock)}
                  className="text-left text-sm font-semibold leading-snug hover:underline underline-offset-4 cursor-pointer line-clamp-2"
                >
                  {currentBlock.title}
                </button>
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 text-[10px]',
                    CATEGORY_META[currentBlock.category].badgeClass,
                  )}
                >
                  {currentBlock.category}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <Progress
                  value={currentProgressPct}
                  className="h-1.5"
                  indicatorClassName="bg-emerald-500"
                />
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    Còn {formatMinutesCountdown(currentRemainingMinutes)}
                  </span>
                  <span className="text-muted-foreground">{currentProgressPct}%</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Chưa có khung giờ đang diễn ra.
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

        {/* 3. NEXT UP */}
        <div className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-sky-600 dark:text-sky-400">
              <ArrowRight className="size-3" />
              NEXT UP
            </span>
            {nextBlock ? (
              <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                {nextBlock.startTime} – {nextBlock.endTime}
              </span>
            ) : (
              <span className="font-mono text-[10px] uppercase text-muted-foreground">CLEAR</span>
            )}
          </div>

          {nextBlock ? (
            <div className="mt-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditDialog(nextBlock)}
                  className="text-left text-sm font-semibold leading-snug hover:underline underline-offset-4 cursor-pointer line-clamp-2"
                >
                  {nextBlock.title}
                </button>
                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0 text-[10px]',
                    CATEGORY_META[nextBlock.category].badgeClass,
                  )}
                >
                  {nextBlock.category}
                </Badge>
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                  <CalendarClock className="size-3" />
                  Bắt đầu sau {formatMinutesCountdown(minutesUntilNext)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Chưa lên lịch việc tiếp theo trong ngày.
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

      <TimeBlockDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        todayBlocks={todayBlocks}
        initialEditingBlock={editingBlock}
        quickPreset={quickPreset}
      />
    </section>
  )
}
