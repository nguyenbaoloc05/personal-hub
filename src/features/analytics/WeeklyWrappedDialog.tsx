import * as React from 'react'
import {
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Loader2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import {
  computeWeeklyWrapped,
  formatMinutesDetailed,
} from './weeklyWrappedUtils'
import { exportWeeklyWrappedPng } from './weeklyWrappedCanvas'
import { cn } from '@/lib/utils'

interface WeeklyWrappedDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessions: PomodoroSession[]
  tasks: Task[]
  courses: Course[]
}

export function WeeklyWrappedDialog({
  open,
  onOpenChange,
  sessions,
  tasks,
  courses,
}: WeeklyWrappedDialogProps) {
  const { username } = useAuth()
  const { settings } = useData()
  const { theme } = useTheme()
  const { toast } = useToast()

  const [weekOffset, setWeekOffset] = React.useState<0 | -1>(0)
  const [downloading, setDownloading] = React.useState(false)

  const stats = React.useMemo(
    () =>
      computeWeeklyWrapped(sessions, tasks, courses, settings.dailyFocusGoalMinutes, {
        weekOffset,
      }),
    [sessions, tasks, courses, settings.dailyFocusGoalMinutes, weekOffset],
  )

  const themeMeta = THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0]

  const handleDownloadPng = async () => {
    if (downloading) return
    setDownloading(true)
    try {
      await exportWeeklyWrappedPng(stats, theme, username)
      toast({
        title: 'Đã tải thẻ Weekly Wrapped (PNG 2x)',
        description: `Độ phân giải sắc nét 1080×1350 theo theme ${themeMeta.label}.`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Không thể tạo ảnh PNG',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" data-testid="weekly-wrapped-dialog">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              Tổng kết tuần (Weekly Wrapped)
            </DialogTitle>
            <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  weekOffset === 0
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Tuần này
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(-1)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  weekOffset === -1
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Tuần trước
              </button>
            </div>
          </div>
          <DialogDescription>
            Thẻ đồ họa khớp tự động với theme <strong>{themeMeta.label}</strong> — bấm tải PNG 2x để lưu giữ hoặc chia sẻ.
          </DialogDescription>
        </DialogHeader>

        {/* Live Theme-Matched Graphic Preview Card */}
        <div
          data-testid="weekly-wrapped-card"
          className="relative overflow-hidden rounded-2xl border border-border bg-background p-5 shadow-md space-y-4"
        >
          {/* Ambient radial glow matching active theme */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 theme-ambient-glow opacity-90"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-accent-gradient"
          />

          {/* Top Metadata */}
          <div className="relative flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              PERSONAL HUB // WRAPPED
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              @{username ?? 'engineer'} • {stats.weekRangeLabel}
            </span>
          </div>

          {/* Hero Stat */}
          <div className="relative rounded-xl border border-border/80 bg-card/90 p-4 backdrop-blur-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Tổng giờ tập trung
                </div>
                <div className="mt-1 font-mono text-4xl font-bold tracking-tight tabular-nums text-foreground">
                  {stats.thisWeekHoursFormatted}
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatMinutesDetailed(stats.thisWeekMinutes)} • {stats.thisWeekSessions} phiên •{' '}
                  {stats.activeDaysThisWeek}/7 ngày hoạt động
                </p>
              </div>

              <Badge
                variant="outline"
                className={cn(
                  'gap-1 font-mono text-[11px]',
                  stats.deltaDirection === 'down'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                    : 'border-primary/40 bg-primary/10 text-primary',
                )}
              >
                {stats.deltaDirection === 'down' ? (
                  <TrendingDown className="size-3" />
                ) : (
                  <TrendingUp className="size-3" />
                )}
                {stats.deltaBadgeText}
              </Badge>
            </div>
          </div>

          {/* 2x2 Metrics Bento */}
          <div className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-border/80 bg-card/85 p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Clock className="size-3 text-primary" />
                Khung giờ vàng
              </div>
              <div className="mt-1 font-mono text-base font-bold text-foreground tabular-nums">
                {stats.peakWindowLabel}
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {stats.peakMinutes > 0
                  ? `${stats.peakPeriodLabel} • ${stats.peakMinutes} phút`
                  : stats.peakPeriodLabel}
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/85 p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Trophy className="size-3 text-[var(--accent-secondary)]" />
                Tập trung nhiều nhất
              </div>
              <div className="mt-1 truncate text-sm font-bold text-foreground" title={stats.topFocusName}>
                {stats.topFocusName}
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {stats.topFocusMinutes > 0
                  ? `${stats.topFocusKind} • ${formatMinutesDetailed(stats.topFocusMinutes)} (${stats.topFocusSharePct}%)`
                  : 'Chưa ghi nhận phiên tập trung'}
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/85 p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Flame className="size-3 text-primary" />
                Chuỗi Streak dài nhất
              </div>
              <div className="mt-1 font-mono text-base font-bold text-foreground tabular-nums">
                {stats.bestStreak} ngày
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Hiện tại: {stats.currentStreak} ngày liên tiếp
              </p>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/85 p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <CheckCircle2 className="size-3 text-[var(--accent-secondary)]" />
                Nhiệm vụ hoàn thành
              </div>
              <div className="mt-1 font-mono text-base font-bold text-foreground tabular-nums">
                {stats.completedTasksThisWeek} task
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Hoàn tất trong tuần này
              </p>
            </div>
          </div>

          {/* 7-Day Mini Spark Bars */}
          <div className="relative rounded-xl border border-border/80 bg-card/85 p-3.5">
            <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              <span>Nhịp tập trung T2 – CN</span>
              <span>{themeMeta.label}</span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-20">
              {stats.dailyBars.map((bar) => (
                <div key={bar.dateKey} className="flex flex-col items-center gap-1 h-full justify-end">
                  {bar.minutes > 0 && (
                    <span className="font-mono text-[9px] text-muted-foreground tabular-nums">
                      {bar.minutes}p
                    </span>
                  )}
                  <div className="w-full max-w-[28px] flex-1 flex items-end rounded-md bg-muted/60 overflow-hidden">
                    {bar.minutes > 0 && (
                      <div
                        className="w-full rounded-md bg-accent-gradient transition-all duration-300"
                        style={{ height: `${Math.max(14, Math.round(bar.ratio * 100))}%` }}
                      />
                    )}
                  </div>
                  <span
                    className={cn(
                      'font-mono text-[10px]',
                      bar.isToday ? 'font-bold text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {bar.dayLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-1">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Đóng
          </Button>
          <Button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPng()}
            data-testid="weekly-wrapped-download-btn"
            className="gap-1.5"
          >
            {downloading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {downloading ? 'Đang kết xuất...' : 'Tải ảnh PNG (2x)'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
