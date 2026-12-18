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
import { PomodoroRing } from './PomodoroRing'
import { FocusAudioPlayer } from '@/features/audio/FocusAudioPlayer'
import { useData } from '@/store/DataContext'
import { cn } from '@/lib/utils'

export function FocusModeOverlay() {
  const {
    state,
    displayRemainingMs,
    progressRatio,
    selectedTask,
    toggleStartPause,
    reset,
    extendMinutes,
    completeNow,
    setFocusMode,
  } = usePomodoro()
  const { settings, patchSettings } = useData()

  React.useEffect(() => {
    if (!state.focusMode) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        void setFocusMode(false)
      } else if (e.code === 'Space') {
        const target = e.target as HTMLElement | null
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return
        }
        e.preventDefault()
        void toggleStartPause()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state.focusMode, setFocusMode, toggleStartPause])

  if (!state.focusMode) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus Mode"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-background/95 backdrop-blur-xl p-5 sm:p-8 animate-overlay-in"
    >
      {/* Top Minimal Header */}
      <div className="flex items-center justify-between">
        <Badge
          variant="outline"
          className={cn(
            'px-2.5 py-1 font-mono text-[11px]',
            state.phase === 'focus'
              ? 'border-primary/35 bg-primary/10 text-primary'
              : 'border-[color-mix(in_srgb,var(--accent-secondary)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent-secondary)_12%,transparent)] text-[var(--accent-secondary)]',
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
        <PomodoroRing
          remainingMs={displayRemainingMs}
          progressRatio={progressRatio}
          phase={state.phase}
          status={state.status}
          size="lg"
        />

        <div className="mt-6 max-w-md space-y-1.5">
          <p className="text-base font-medium sm:text-lg">
            {selectedTask ? selectedTask.title : 'Phiên tập trung không gián đoạn'}
          </p>
          {selectedTask && (
            <p className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
              <Timer className="size-3.5 text-primary" />
              Đã hoàn thành {selectedTask.completedPomodoros} phiên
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
            <>
              <Button
                size="lg"
                variant="outline"
                onClick={() => void extendMinutes(5)}
                className="font-mono text-xs"
                title="Gia hạn thêm 5 phút"
              >
                +5p
              </Button>
              <Button
                size="lg"
                variant="secondary"
                onClick={() => void completeNow()}
                className="gap-1.5"
              >
                <CheckCircle2 className="size-4" />
                {state.phase === 'focus' ? 'Hoàn tất phiên' : 'Xong nghỉ'}
              </Button>
            </>
          )}
        </div>

        <div className="mt-7 w-full max-w-lg max-h-[42vh] overflow-y-auto">
          <FocusAudioPlayer
            compact
            showNotificationToggle={false}
            className="bg-card/80 backdrop-blur-md"
          />
        </div>
      </div>

      {/* Bottom Keyboard Hint (Desktop only) */}
      <div className="hidden md:block text-center text-xs text-muted-foreground">
        Nhấn <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Space</kbd> để
        chạy/tạm dừng •{' '}
        <kbd className="rounded border border-border px-1.5 py-0.5 font-mono">Esc</kbd> để thoát
        Focus Mode
      </div>
    </div>
  )
}
