import * as React from 'react'
import {
  AlertCircle,
  Bell,
  BellOff,
  ChevronDown,
  ChevronUp,
  CloudRain,
  ExternalLink,
  Headphones,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/components/ui/toast'
import { useFocusAudio } from './FocusAudioContext'
import { MiniWaveVisualizer } from './MiniWaveVisualizer'
import {
  AMBIENT_CHANNEL_META,
  AMBIENT_PRESETS,
  type AmbientChannelId,
} from '@/lib/focusAudioEngine'
import {
  getDesktopNotificationStatus,
  requestDesktopNotificationPermission,
  type DesktopNotificationStatus,
} from '@/lib/sound'
import { cn } from '@/lib/utils'

interface FocusAudioPlayerProps {
  /** Compact mode for Clean Dashboard & Focus Mode Overlay (expandable inline) */
  compact?: boolean
  /** Show desktop notification toggle in header (useful inside PomodoroView) */
  showNotificationToggle?: boolean
  className?: string
}

const CHANNEL_ICONS: Record<AmbientChannelId, React.ComponentType<{ className?: string }>> = {
  brown: Waves,
  rain: CloudRain,
  wind: Wind,
  binaural: Headphones,
}

export function FocusAudioPlayer({
  compact = false,
  showNotificationToggle = false,
  className,
}: FocusAudioPlayerProps) {
  const audio = useFocusAudio()
  const { toast } = useToast()

  const [expanded, setExpanded] = React.useState(!compact)
  const [addFormOpen, setAddFormOpen] = React.useState(false)
  const [newTitle, setNewTitle] = React.useState('')
  const [newUrl, setNewUrl] = React.useState('')
  const [addError, setAddError] = React.useState<string | null>(null)
  const [savingTrack, setSavingTrack] = React.useState(false)

  const [notifStatus, setNotifStatus] = React.useState<DesktopNotificationStatus>(() =>
    getDesktopNotificationStatus(),
  )

  const handleRequestNotifications = async () => {
    const next = await requestDesktopNotificationPermission()
    setNotifStatus(next)
    if (next === 'granted') {
      toast({
        title: 'Đã bật thông báo trình duyệt',
        description: 'Bạn sẽ nhận thông báo khi hết phiên Pomodoro hoặc AI hồi quota.',
        variant: 'success',
      })
    } else if (next === 'denied') {
      toast({
        title: 'Trình duyệt đã chặn thông báo',
        description: 'Bạn có thể bật lại trong phần cài đặt quyền trang web của trình duyệt.',
        variant: 'error',
      })
    }
  }

  const handleAddYouTubeTrack = async (e: React.FormEvent) => {
    e.preventDefault()
    setAddError(null)
    setSavingTrack(true)
    try {
      const res = await audio.addPlaylistItem({ title: newTitle, url: newUrl })
      if (res.error) {
        setAddError(res.error)
      } else {
        setNewTitle('')
        setNewUrl('')
        setAddFormOpen(false)
        toast({
          title: 'Đã lưu nguồn nhạc YouTube',
          description: 'Danh sách nhạc học bài đã đồng bộ lên tài khoản Supabase của bạn.',
          variant: 'success',
        })
      }
    } finally {
      setSavingTrack(false)
    }
  }

  const syncBadgeLabel =
    audio.syncState === 'paused-for-break'
      ? 'Đang tạm nghỉ Break — tự phát lại khi vào Focus'
      : audio.syncState === 'synced-focus' && audio.isPlaying
        ? 'Đang đồng bộ theo Pomodoro Focus'
        : null

  return (
    <div
      data-testid={compact ? 'focus-audio-compact' : 'focus-audio-player'}
      className={cn(
        'rounded-xl border border-border/80 bg-card/75 text-left transition-colors',
        compact ? 'p-3' : 'p-4',
        className,
      )}
    >
      {/* Top Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={audio.togglePlay}
            data-testid="focus-audio-play-toggle"
            aria-label={audio.isPlaying ? 'Tạm dừng Focus Audio' : 'Phát Focus Audio'}
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg border transition-all duration-150 cursor-pointer',
              audio.isPlaying
                ? 'border-primary/40 bg-primary text-primary-foreground shadow-xs'
                : 'border-border bg-muted/60 text-foreground hover:border-primary/40 hover:bg-accent',
            )}
          >
            {audio.isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5 ml-0.5" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <MiniWaveVisualizer active={audio.isPlaying && !audio.isMuted} size="sm" />
              <span className="truncate text-xs font-semibold text-foreground">
                Focus Audio
              </span>
              <Badge
                variant="secondary"
                className="hidden sm:inline-flex max-w-[160px] truncate px-1.5 py-0 text-[10px] font-normal"
                title={audio.activeLabel}
              >
                {audio.activeLabel}
              </Badge>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              {syncBadgeLabel ??
                (audio.sourceMode === 'ambient'
                  ? 'Ambient Mixer (Web Audio 4 kênh)'
                  : audio.activeTrack?.title ?? 'YouTube Study Stream')}
            </p>
          </div>
        </div>

        {/* Right Controls: Auto-Sync + Volume + Expand (in compact) */}
        <div className="flex items-center gap-2 shrink-0">
          <label
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground cursor-pointer select-none"
            title="Tự động fade-in khi bắt đầu Focus, fade-out khi Pause hoặc sang giờ nghỉ Break"
          >
            <Switch
              checked={audio.autoSyncPomodoro}
              onCheckedChange={audio.setAutoSyncPomodoro}
              aria-label="Auto-sync Pomodoro"
              data-testid="focus-audio-autosync-switch"
              className="scale-75 origin-left"
            />
            <span className="font-medium text-foreground/90">Auto-sync</span>
          </label>

          {showNotificationToggle && notifStatus !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              disabled={notifStatus === 'granted'}
              title={
                notifStatus === 'granted'
                  ? 'Thông báo trình duyệt đã bật'
                  : 'Bật thông báo desktop khi hết giờ Pomodoro'
              }
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] transition-colors',
                notifStatus === 'granted'
                  ? 'border-primary/30 bg-primary/10 text-primary cursor-default'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer',
              )}
            >
              {notifStatus === 'granted' ? (
                <Bell className="size-3" />
              ) : (
                <BellOff className="size-3" />
              )}
              <span className="hidden sm:inline">
                {notifStatus === 'granted' ? 'Notif ON' : 'Thông báo'}
              </span>
            </button>
          )}

          {compact && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setExpanded((prev) => !prev)}
              data-testid="focus-audio-expand-btn"
              aria-label={expanded ? 'Thu gọn Focus Audio' : 'Mở rộng Focus Audio'}
              className="size-7 text-muted-foreground hover:text-foreground"
            >
              {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          )}
        </div>
      </div>

      {/* Quick Compact Controls when collapsed */}
      {compact && !expanded && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {AMBIENT_PRESETS.map((preset) => {
              const active =
                audio.sourceMode === 'ambient' && audio.activePresetId === preset.id && audio.isPlaying
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => audio.applyAmbientPreset(preset.id, true)}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-primary bg-primary/12 text-primary'
                      : 'border-border/80 bg-muted/35 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {preset.name}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => {
                audio.setSourceMode('youtube')
                setExpanded(true)
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                audio.sourceMode === 'youtube'
                  ? 'border-primary bg-primary/12 text-primary'
                  : 'border-border/80 bg-muted/35 text-muted-foreground hover:text-foreground',
              )}
            >
              <Music2 className="size-3" />
              YouTube
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={audio.toggleMute}
              aria-label={audio.isMuted ? 'Bật tiếng' : 'Tắt tiếng'}
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {audio.isMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
            </button>
            <input
              type="range"
              min={0.05}
              max={1}
              step={0.05}
              value={audio.isMuted ? 0 : audio.masterVolume}
              onChange={(e) => audio.setMasterVolume(Number(e.target.value))}
              aria-label="Âm lượng tổng"
              className="h-1.5 w-16 accent-primary cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Full Dual-Tab Player Body */}
      {expanded && (
        <div className="mt-3.5 space-y-3.5 border-t border-border/60 pt-3.5">
          {/* Source Tabs + Master Volume */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label="Nguồn âm thanh Focus"
              className="grid grid-cols-2 rounded-lg border border-border/70 bg-muted/55 p-0.5 sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={audio.sourceMode === 'ambient'}
                data-testid="focus-audio-tab-ambient"
                onClick={() => audio.setSourceMode('ambient')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  audio.sourceMode === 'ambient'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Sliders className="size-3.5 text-primary" />
                <span>Âm thanh nền</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={audio.sourceMode === 'youtube'}
                data-testid="focus-audio-tab-youtube"
                onClick={() => audio.setSourceMode('youtube')}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  audio.sourceMode === 'youtube'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Music2 className="size-3.5 text-primary" />
                <span>Nhạc học bài</span>
              </button>
            </div>

            {/* Master Volume */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={audio.toggleMute}
                aria-label={audio.isMuted ? 'Bỏ tắt tiếng' : 'Tắt tiếng'}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {audio.isMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </button>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={audio.isMuted ? 0 : audio.masterVolume}
                onChange={(e) => audio.setMasterVolume(Number(e.target.value))}
                aria-label="Âm lượng tổng Focus Audio"
                className="h-1.5 w-24 accent-primary cursor-pointer"
              />
              <span className="w-8 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
                {audio.isMuted ? '0%' : `${Math.round(audio.masterVolume * 100)}%`}
              </span>
            </div>
          </div>

          {/* TAB 1: Ambient Mixer (Pure Web Audio API, 4 independent channels) */}
          {audio.sourceMode === 'ambient' && (
            <div data-testid="ambient-mixer-panel" className="space-y-3">
              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground mr-0.5">Preset:</span>
                {AMBIENT_PRESETS.map((preset) => {
                  const isActive = audio.activePresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => audio.applyAmbientPreset(preset.id, true)}
                      data-testid={`ambient-preset-${preset.id}`}
                      title={preset.description}
                      className={cn(
                        'rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                        isActive
                          ? 'border-primary bg-primary/12 text-primary'
                          : 'border-border bg-background/60 text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                      )}
                    >
                      {preset.name}
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={audio.clearAmbientChannels}
                  className="ml-auto rounded-lg border border-border/70 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  Tắt hết
                </button>
              </div>

              {/* 4 Independent Channel Strips */}
              <div className="grid grid-cols-1 gap-2">
                {AMBIENT_CHANNEL_META.map((ch) => {
                  const Icon = CHANNEL_ICONS[ch.id]
                  const state = audio.ambientMix.channels[ch.id]
                  return (
                    <div
                      key={ch.id}
                      data-testid={`ambient-channel-${ch.id}`}
                      className={cn(
                        'rounded-lg border px-3 py-2 transition-colors',
                        state.enabled
                          ? 'border-primary/35 bg-primary/[0.04]'
                          : 'border-border/70 bg-background/40',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Switch
                            checked={state.enabled}
                            onCheckedChange={() => audio.toggleAmbientChannel(ch.id)}
                            aria-label={`Bật/tắt ${ch.label}`}
                            data-testid={`ambient-toggle-${ch.id}`}
                            className="scale-85"
                          />
                          <Icon
                            className={cn(
                              'size-3.5 shrink-0',
                              state.enabled ? 'text-primary' : 'text-muted-foreground',
                            )}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-foreground">
                              {ch.label}
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">
                              {ch.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={state.volume}
                            onChange={(e) =>
                              audio.setAmbientChannelVolume(ch.id, Number(e.target.value))
                            }
                            aria-label={`Âm lượng ${ch.label}`}
                            className={cn(
                              'h-1.5 w-20 sm:w-24 accent-primary cursor-pointer',
                              !state.enabled && 'opacity-45',
                            )}
                          />
                          <span className="w-8 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
                            {Math.round(state.volume * 100)}%
                          </span>
                        </div>
                      </div>

                      {/* Binaural Frequency Mode Selector + Headphone Note */}
                      {ch.id === 'binaural' && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
                          <div className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/50 p-0.5">
                            <button
                              type="button"
                              onClick={() => audio.setBinauralMode('gamma40')}
                              data-testid="binaural-40hz-btn"
                              className={cn(
                                'rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors cursor-pointer',
                                audio.ambientMix.binauralMode === 'gamma40'
                                  ? 'bg-card text-primary shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              40Hz Gamma
                            </button>
                            <button
                              type="button"
                              onClick={() => audio.setBinauralMode('alpha10')}
                              data-testid="binaural-10hz-btn"
                              className={cn(
                                'rounded px-2 py-0.5 font-mono text-[10px] font-medium transition-colors cursor-pointer',
                                audio.ambientMix.binauralMode === 'alpha10'
                                  ? 'bg-card text-primary shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              10Hz Alpha
                            </button>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                            <Headphones className="size-3 text-primary/80" />
                            Khuyên dùng tai nghe stereo
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* TAB 2: YouTube Audio Stream (Compact audio-only view, saved in Supabase) */}
          {audio.sourceMode === 'youtube' && (
            <div data-testid="youtube-stream-panel" className="space-y-3">
              {/* Compact Now Playing Card (video hidden offscreen) */}
              <div className="rounded-lg border border-border/80 bg-background/60 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                      {audio.ytLoading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : audio.isPlaying ? (
                        <MiniWaveVisualizer active={!audio.isMuted} size="md" />
                      ) : audio.activeTrack?.playlistId ? (
                        <ListMusic className="size-4" />
                      ) : (
                        <Radio className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p
                          className="truncate text-xs font-semibold text-foreground"
                          title={audio.ytLiveTitle || audio.activeTrack?.title}
                        >
                          {audio.ytLiveTitle ||
                            audio.activeTrack?.title ||
                            'Chưa chọn kênh YouTube'}
                        </p>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span>
                          {audio.activeTrack?.playlistId ? 'YouTube Playlist' : 'YouTube Audio Stream'}
                        </span>
                        {audio.activeTrack?.category && (
                          <>
                            <span>•</span>
                            <span>{audio.activeTrack.category}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Playback Transport */}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={audio.prevTrack}
                      disabled={audio.playlists.length === 0}
                      aria-label="Bài trước"
                      title="Bài trước"
                      className="size-7"
                    >
                      <SkipBack className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      onClick={audio.togglePlay}
                      disabled={!audio.activeTrack}
                      aria-label={audio.isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
                      className="size-8"
                    >
                      {audio.isPlaying ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5 ml-0.5" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={audio.nextTrack}
                      disabled={audio.playlists.length === 0}
                      aria-label="Bài kế tiếp"
                      title="Bài kế tiếp"
                      className="size-7"
                    >
                      <SkipForward className="size-3.5" />
                    </Button>
                    {audio.activeTrack && (
                      <a
                        href={audio.activeTrack.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Mở gốc trên YouTube"
                        aria-label="Mở gốc trên YouTube"
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                      >
                        <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>

                {audio.ytError && (
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
                    <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                    <span>{audio.ytError}</span>
                  </div>
                )}
              </div>

              {/* Saved Study Channels / Playlists */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-muted-foreground">
                    Kênh &amp; Playlist của bạn ({audio.playlists.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    {audio.playlists.length === 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => void audio.resetDefaultPlaylists()}
                        className="h-6 gap-1 px-2 text-[11px]"
                      >
                        <RotateCcw className="size-3" />
                        Nạp mặc định
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setAddFormOpen((prev) => !prev)
                        setAddError(null)
                      }}
                      data-testid="youtube-add-toggle-btn"
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <Plus className="size-3" />
                      Thêm link
                    </Button>
                  </div>
                </div>

                {/* Add Custom YouTube Link Form */}
                {addFormOpen && (
                  <form
                    onSubmit={(e) => void handleAddYouTubeTrack(e)}
                    data-testid="youtube-add-form"
                    className="space-y-2 rounded-lg border border-border bg-muted/35 p-2.5"
                  >
                    <Input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Tên kênh / playlist (tùy chọn)"
                      maxLength={90}
                      className="h-7.5 text-xs"
                    />
                    <Input
                      type="url"
                      value={newUrl}
                      onChange={(e) => setNewUrl(e.target.value)}
                      placeholder="Dán link YouTube video hoặc playlist (https://youtube.com/...)"
                      required
                      className="h-7.5 font-mono text-xs"
                    />
                    {addError && <p className="text-[11px] text-destructive">{addError}</p>}
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAddFormOpen(false)
                          setAddError(null)
                        }}
                        className="h-7 text-xs"
                      >
                        Hủy
                      </Button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={savingTrack || !newUrl.trim()}
                        className="h-7 text-xs"
                      >
                        {savingTrack ? 'Đang lưu...' : 'Lưu vào Supabase'}
                      </Button>
                    </div>
                  </form>
                )}

                {/* Track List */}
                <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                  {audio.playlists.map((track) => {
                    const selected = audio.activeTrack?.id === track.id
                    return (
                      <div
                        key={track.id}
                        className={cn(
                          'group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors',
                          selected
                            ? 'border-primary/45 bg-primary/[0.08] text-foreground'
                            : 'border-border/60 bg-background/40 text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => audio.selectTrack(track.id, true)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                        >
                          {selected && audio.isPlaying ? (
                            <MiniWaveVisualizer active={!audio.isMuted} size="sm" />
                          ) : track.playlistId ? (
                            <ListMusic className="size-3.5 shrink-0 text-primary/80" />
                          ) : (
                            <Music2 className="size-3.5 shrink-0 opacity-75" />
                          )}
                          <span className="truncate font-medium">{track.title}</span>
                          {track.category && (
                            <span className="hidden sm:inline-block shrink-0 rounded bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
                              {track.category}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void audio.removePlaylistItem(track.id)}
                          aria-label={`Xóa ${track.title}`}
                          title="Xóa khỏi danh sách"
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground/70 opacity-70 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
