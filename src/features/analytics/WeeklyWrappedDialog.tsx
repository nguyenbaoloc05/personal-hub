import * as React from 'react'
import { Download, Loader2, Sparkles } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { THEME_OPTIONS, useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import { computeWeeklyWrapped } from './weeklyWrappedUtils'
import { exportWeeklyWrappedPng } from './weeklyWrappedCanvas'
import { WeeklyWrappedContent } from './WeeklyWrappedContent'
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
        title: 'Đã tải thẻ Tổng kết tuần (PNG 2x)',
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
            Thẻ đồ họa khớp tự động với theme <strong>{themeMeta.label}</strong> — bấm tải PNG 2x để
            lưu giữ hoặc chia sẻ.
          </DialogDescription>
        </DialogHeader>

        <WeeklyWrappedContent
          sessions={sessions}
          tasks={tasks}
          courses={courses}
          weekOffset={weekOffset}
          onWeekOffsetChange={setWeekOffset}
        />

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
