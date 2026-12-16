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
  getBlockStatus,
  parseHHMMToMinutes,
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
                  ? 'bg-primary animate-pulse'
                  : 'bg-muted-foreground/50',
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
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-4">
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
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
              <Radio className="size-3" />
              Current Block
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
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--accent-secondary)]">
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
                <span className="inline-flex items-center gap-1 text-[var(--accent-secondary)]">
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

      {/* Compact Interactive Day Timeline Strip */}
      {todayBlocks.length > 0 && (
        <div
          aria-label="Timeline khung giờ hôm nay"
          className="border-t border-border/70 bg-muted/20 px-4 py-2.5"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {todayBlocks.map((block) => {
              const status = getBlockStatus(block, now)
              const duration = Math.max(
                20,
                parseHHMMToMinutes(block.endTime) - parseHHMMToMinutes(block.startTime),
              )
              return (
                <button
                  key={block.id}
                  type="button"
                  onClick={() => openEditDialog(block)}
                  style={{ flexGrow: duration, flexBasis: `${Math.min(220, Math.max(104, duration * 1.4))}px` }}
                  title={`${block.startTime}–${block.endTime} • ${block.title} (${block.category})`}
                  className={cn(
                    'group relative flex min-w-[104px] items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition-all cursor-pointer',
                    status === 'live'
                      ? 'border-primary/50 bg-primary/10 text-foreground shadow-2xs'
                      : status === 'done'
                        ? 'border-border/60 bg-background/40 text-muted-foreground opacity-65 hover:opacity-95'
                        : 'border-border/80 bg-background/75 text-foreground hover:border-ring/50',
                  )}
                >
                  {status === 'live' && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-gradient"
                    />
                  )}
                  <span className="truncate text-[11px] font-medium">{block.title}</span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {block.startTime}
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
    </section>
  )
}
