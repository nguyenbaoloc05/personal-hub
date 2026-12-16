import * as React from 'react'
import {
  CheckCircle2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { usePomodoro } from './PomodoroContext'
import { useTheme } from '@/components/layout/ThemeProvider'
import { formatClock } from '@/lib/date'
import { cn } from '@/lib/utils'

export function FocusModeOverlay() {
  const {
    state,
    displayRemainingMs,
    progressRatio,
    selectedTask,
    toggleStartPause,
    reset,
    completeNow,
    setFocusMode,
  } = usePomodoro()
  const { settings, patchSettings } = useTheme()

  React.useEffect(() => {
    if (!state.focusMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        void setFocusMode(false)
      } else if (e.code === 'Space') {
        e.preventDefault()
        void toggleStartPause()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state.focusMode, setFocusMode, toggleStartPause])

  if (!state.focusMode) return null

  const radius = 136
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference * (1 - progressRatio)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus Mode"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-background p-5 sm:p-8"
    >
      {/* Top Minimal Header */}
      <div className="flex items-center justify-between">
        <Badge
          variant="outline"
          className={cn(
            'px-2.5 py-1 text-xs',
            state.phase === 'focus'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-300',
          )}
        >
          Focus Mode • {state.phase === 'focus' ? 'Tập trung' : 'Nghỉ giải lao'}
        </Badge>

        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="ghost"
            onClick={() => void patchSettings({ soundEnabled: !settings.soundEnabled })}
            aria-label={settings.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
          >
            {settings.soundEnabled ? (
              <Volume2 className="size-4" />
            ) : (
              <VolumeX className="size-4 text-muted-foreground" />
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void setFocusMode(false)}
            className="gap-1.5"
          >
            <Minimize2 className="size-3.5" />
            Thoát (Esc)
          </Button>
        </div>
      </div>

      {/* Center Sanctuary Clock */}
      <div className="flex flex-col items-center justify-center text-center">
        <div className="relative flex items-center justify-center">
          <svg className="size-72 -rotate-90 sm:size-80" viewBox="0 0 300 300">
            <circle
              cx="150"
              cy="150"
              r={radius}
              stroke="currentColor"
              strokeWidth="4"
              fill="none"
              className="text-muted/50"
            />
            <circle
              cx="150"
              cy="150"
              r={radius}
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className={cn(
                'transition-[stroke-dashoffset] duration-300',
                state.phase === 'focus' ? 'text-emerald-500' : 'text-sky-500',
              )}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
            <span className="font-mono text-6xl font-semibold tracking-tight tabular-nums sm:text-7xl">
              {formatClock(displayRemainingMs)}
            </span>
          </div>
        </div>

        <div className="mt-6 max-w-md space-y-1.5">
          <p className="text-base font-medium sm:text-lg">
            {selectedTask ? selectedTask.title : 'Phiên tập trung không gián đoạn'}
          </p>
          {selectedTask && (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
              <Timer className="size-3.5 text-amber-500" />
              Đã hoàn thành {selectedTask.completedPomodoros} phiên cho task này
            </p>
          )}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={() => void toggleStartPause()} className="min-w-36 gap-2">
            {state.status === 'running' ? (
              <>
                <Pause className="size-4" />
                Tạm dừng
              </>
            ) : (
              <>
                <Play className="size-4" />
                {state.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}
              </>
            )}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={() => void reset()}
            disabled={state.status === 'idle'}
          >
            <RotateCcw className="size-4" />
          </Button>
          {state.status !== 'idle' && (
            <Button size="lg" variant="secondary" onClick={() => void completeNow()} className="gap-1.5">
              <CheckCircle2 className="size-4" />
              {state.phase === 'focus' ? 'Hoàn tất phiên' : 'Xong nghỉ'}
            </Button>
          )}
        </div>
      </div>

      {/* Bottom Keyboard Hint */}
      <div className="text-center text-xs text-muted-foreground">
        Nhấn <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Space</kbd> để
        chạy/tạm dừng • <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Esc</kbd>{' '}
        để thoát Focus Mode
      </div>
    </div>
  )
}
