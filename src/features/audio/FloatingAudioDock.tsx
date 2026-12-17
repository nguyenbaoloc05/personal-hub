import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useFocusAudio } from './FocusAudioContext'
import { MiniWaveVisualizer } from './MiniWaveVisualizer'
import { cn } from '@/lib/utils'

interface FloatingAudioDockProps {
  visible: boolean
  onOpenAudioPanel: () => void
  hasMobileMiniTimer?: boolean
}

export function FloatingAudioDock({
  visible,
  onOpenAudioPanel,
  hasMobileMiniTimer = false,
}: FloatingAudioDockProps) {
  const audio = useFocusAudio()

  if (!visible || !audio.dockVisible) return null

  const statusText = audio.isPlaying
    ? audio.sourceMode === 'youtube'
      ? 'YouTube Audio'
      : 'Ambient Mixer'
    : audio.syncState === 'paused-for-break'
      ? 'Nghỉ Break • tự phát lại'
      : 'Đã tạm dừng'

  return (
    <div
      data-testid="floating-audio-dock"
      role="region"
      aria-label="Thanh điều khiển Focus Audio thu nhỏ"
      className={cn(
        'fixed right-3 sm:right-5 z-40 flex items-center gap-2 rounded-xl border border-border bg-card/92 px-3 py-2 shadow-lg backdrop-blur-md transition-all duration-200 max-w-[calc(100vw-1.5rem)] sm:max-w-xs',
        hasMobileMiniTimer ? 'bottom-[7.75rem] md:bottom-5' : 'bottom-[4.5rem] md:bottom-5',
      )}
    >
      <button
        type="button"
        onClick={onOpenAudioPanel}
        title="Mở bộ điều khiển Focus Audio"
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/12">
          <MiniWaveVisualizer active={audio.isPlaying && !audio.isMuted} size="sm" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-foreground">{audio.activeLabel}</p>
          <p className="truncate text-[10px] text-muted-foreground">{statusText}</p>
        </div>
      </button>

      <div className="flex items-center gap-0.5 shrink-0">
        {audio.sourceMode === 'youtube' && audio.playlists.length > 0 && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={audio.prevTrack}
              aria-label="Bài trước"
              className="size-7"
            >
              <SkipBack className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={audio.nextTrack}
              aria-label="Bài kế tiếp"
              className="size-7"
            >
              <SkipForward className="size-3.5" />
            </Button>
          </>
        )}

        <Button
          type="button"
          variant={audio.isPlaying ? 'secondary' : 'default'}
          size="icon-sm"
          onClick={audio.togglePlay}
          aria-label={audio.isPlaying ? 'Tạm dừng Focus Audio' : 'Tiếp tục Focus Audio'}
          data-testid="floating-audio-play-btn"
          className="size-7"
        >
          {audio.isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5 ml-0.5" />}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={audio.toggleMute}
          aria-label={audio.isMuted ? 'Bỏ tắt tiếng' : 'Tắt tiếng'}
          className="size-7 text-muted-foreground hover:text-foreground"
        >
          {audio.isMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={audio.stopAndDismiss}
          aria-label="Dừng và ẩn thanh phát nhạc"
          title="Dừng và ẩn"
          className="size-7 text-muted-foreground hover:text-destructive"
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}
