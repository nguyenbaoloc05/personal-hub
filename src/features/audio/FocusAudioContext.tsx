import * as React from 'react'
import type { FocusPlaylistItem } from '@/db/types'
import { useData } from '@/store/DataContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import {
  AMBIENT_PRESETS,
  ambientMixerEngine,
  cloneAmbientMix,
  DEFAULT_AMBIENT_MIX,
  detectActiveAmbientPreset,
  hasAnyAmbientChannelEnabled,
  type AmbientChannelId,
  type AmbientMixState,
  type BinauralBeatMode,
} from '@/lib/focusAudioEngine'
import { subscribePomodoroStartGesture } from '@/lib/focusAudioBridge'
import { unlockAudio } from '@/lib/sound'
import { DEFAULT_FOCUS_PLAYLISTS, parseYouTubeSource } from '@/lib/youtubeUtils'
import { createId } from '@/lib/utils'

export type FocusAudioSourceMode = 'ambient' | 'youtube'
export type AudioSyncBannerState = 'idle' | 'synced-focus' | 'paused-for-break' | 'paused-by-timer'

interface StoredAudioPrefs {
  sourceMode: FocusAudioSourceMode
  autoSyncPomodoro: boolean
  masterVolume: number
  ambientMix: AmbientMixState
  activeTrackId: string | null
}

const PREFS_STORAGE_KEY = 'pph-focus-audio-prefs-v1'

function loadStoredPrefs(): StoredAudioPrefs {
  const fallback: StoredAudioPrefs = {
    sourceMode: 'ambient',
    autoSyncPomodoro: true,
    masterVolume: 0.72,
    ambientMix: cloneAmbientMix(DEFAULT_AMBIENT_MIX),
    activeTrackId: DEFAULT_FOCUS_PLAYLISTS[0]?.id ?? null,
  }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>
    const sourceMode: FocusAudioSourceMode =
      parsed.sourceMode === 'youtube' ? 'youtube' : 'ambient'
    const autoSyncPomodoro =
      typeof parsed.autoSyncPomodoro === 'boolean' ? parsed.autoSyncPomodoro : true
    const masterVolume =
      typeof parsed.masterVolume === 'number' && Number.isFinite(parsed.masterVolume)
        ? Math.min(1, Math.max(0.05, parsed.masterVolume))
        : 0.72

    const mix = cloneAmbientMix(DEFAULT_AMBIENT_MIX)
    if (parsed.ambientMix && typeof parsed.ambientMix === 'object') {
      if (parsed.ambientMix.binauralMode === 'alpha10' || parsed.ambientMix.binauralMode === 'gamma40') {
        mix.binauralMode = parsed.ambientMix.binauralMode
      }
      const chs = parsed.ambientMix.channels as Partial<AmbientMixState['channels']> | undefined
      if (chs && typeof chs === 'object') {
        for (const id of ['brown', 'rain', 'wind', 'binaural'] as AmbientChannelId[]) {
          const item = chs[id]
          if (item && typeof item === 'object') {
            mix.channels[id] = {
              enabled: Boolean(item.enabled),
              volume:
                typeof item.volume === 'number' && Number.isFinite(item.volume)
                  ? Math.min(1, Math.max(0.05, item.volume))
                  : mix.channels[id].volume,
            }
          }
        }
      }
    }

    return {
      sourceMode,
      autoSyncPomodoro,
      masterVolume,
      ambientMix: mix,
      activeTrackId: typeof parsed.activeTrackId === 'string' ? parsed.activeTrackId : fallback.activeTrackId,
    }
  } catch {
    return fallback
  }
}

function saveStoredPrefs(prefs: StoredAudioPrefs): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota / private mode issues
  }
}

// Minimal YouTube IFrame API typings (lazy-loaded on demand)
interface YTPlayer {
  playVideo: () => void
  pauseVideo: () => void
  stopVideo: () => void
  setVolume: (vol: number) => void
  getVolume: () => number
  mute: () => void
  unMute: () => void
  loadVideoById: (videoId: string) => void
  cueVideoById: (videoId: string) => void
  loadPlaylist: (opts: { list: string; listType: 'playlist'; index?: number }) => void
  cuePlaylist: (opts: { list: string; listType: 'playlist'; index?: number }) => void
  nextVideo: () => void
  previousVideo: () => void
  getVideoData: () => { title?: string; video_id?: string }
  getPlayerState: () => number
  destroy: () => void
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      height?: string | number
      width?: string | number
      videoId?: string
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (ev: { target: YTPlayer }) => void
        onStateChange?: (ev: { data: number; target: YTPlayer }) => void
        onError?: (ev: { data: number }) => void
      }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytScriptPromise: Promise<YTNamespace> | null = null

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'))
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT)
  }
  if (ytScriptPromise) {
    return ytScriptPromise
  }

  ytScriptPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady
    const timeoutId = window.setTimeout(() => {
      ytScriptPromise = null
      reject(new Error('Không thể tải YouTube Player (kiểm tra kết nối mạng).'))
    }, 15_000)

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId)
      if (typeof prevReady === 'function') {
        try {
          prevReady()
        } catch {
          // Ignore third-party callback error
        }
      }
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        ytScriptPromise = null
        reject(new Error('YouTube Player API không khả dụng.'))
      }
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    )
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        window.clearTimeout(timeoutId)
        ytScriptPromise = null
        reject(new Error('Không thể kết nối YouTube để phát nhạc.'))
      }
      document.head.appendChild(script)
    }
  })

  return ytScriptPromise
}

function describeYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return 'Mã video/playlist YouTube không hợp lệ.'
    case 5:
      return 'Trình duyệt gặp lỗi giải mã luồng HTML5 YouTube.'
    case 100:
      return 'Video YouTube đã bị xóa hoặc ở chế độ riêng tư.'
    case 101:
    case 150:
      return 'Chủ kênh không cho phép phát nhúng video này — hãy chọn kênh khác.'
    default:
      return 'Không thể phát luồng YouTube này lúc này.'
  }
}

export interface FocusAudioContextValue {
  sourceMode: FocusAudioSourceMode
  setSourceMode: (mode: FocusAudioSourceMode) => void
  isPlaying: boolean
  isMuted: boolean
  masterVolume: number
  autoSyncPomodoro: boolean
  syncState: AudioSyncBannerState
  dockVisible: boolean
  activeLabel: string
  // Controls
  play: (fadeInSec?: number) => void
  pause: (fadeOutSec?: number) => void
  togglePlay: () => void
  stopAndDismiss: () => void
  setMasterVolume: (vol: number) => void
  toggleMute: () => void
  setAutoSyncPomodoro: (enabled: boolean) => void
  // Ambient Mixer
  ambientMix: AmbientMixState
  activePresetId: string | null
  toggleAmbientChannel: (id: AmbientChannelId) => void
  setAmbientChannelVolume: (id: AmbientChannelId, volume: number) => void
  setBinauralMode: (mode: BinauralBeatMode) => void
  applyAmbientPreset: (presetId: string, autoPlay?: boolean) => void
  clearAmbientChannels: () => void
  // YouTube Stream
  playlists: FocusPlaylistItem[]
  activeTrack: FocusPlaylistItem | null
  ytLoading: boolean
  ytReady: boolean
  ytError: string | null
  ytLiveTitle: string | null
  selectTrack: (trackId: string, autoPlay?: boolean) => void
  nextTrack: () => void
  prevTrack: () => void
  addPlaylistItem: (input: { title?: string; url: string }) => Promise<{ error: string | null }>
  removePlaylistItem: (id: string) => Promise<void>
  resetDefaultPlaylists: () => Promise<void>
}

const FocusAudioContext = React.createContext<FocusAudioContextValue | null>(null)

export function FocusAudioProvider({ children }: { children: React.ReactNode }) {
  const { settings, patchSettings } = useData()
  const pomodoro = usePomodoro()

  const initialPrefs = React.useMemo(() => loadStoredPrefs(), [])

  const [sourceMode, setSourceModeState] = React.useState<FocusAudioSourceMode>(
    initialPrefs.sourceMode,
  )
  const [autoSyncPomodoro, setAutoSyncState] = React.useState<boolean>(
    initialPrefs.autoSyncPomodoro,
  )
  const [masterVolume, setMasterVolumeState] = React.useState<number>(initialPrefs.masterVolume)
  const [isMuted, setIsMuted] = React.useState(false)
  const [ambientMix, setAmbientMix] = React.useState<AmbientMixState>(initialPrefs.ambientMix)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [dockEngaged, setDockEngaged] = React.useState(false)
  const [syncState, setSyncState] = React.useState<AudioSyncBannerState>('idle')

  const playlists = settings.focusPlaylists
  const [activeTrackId, setActiveTrackId] = React.useState<string | null>(
    initialPrefs.activeTrackId,
  )
  const [ytLoading, setYtLoading] = React.useState(false)
  const [ytReady, setYtReady] = React.useState(false)
  const [ytError, setYtError] = React.useState<string | null>(null)
  const [ytLiveTitle, setYtLiveTitle] = React.useState<string | null>(null)

  // Keep activeTrackId valid if playlists update from Supabase
  const activeTrack = React.useMemo<FocusPlaylistItem | null>(() => {
    if (playlists.length === 0) return null
    const found = activeTrackId ? playlists.find((p) => p.id === activeTrackId) : null
    return found ?? playlists[0]
  }, [playlists, activeTrackId])

  React.useEffect(() => {
    if (activeTrack && activeTrack.id !== activeTrackId) {
      setActiveTrackId(activeTrack.id)
    }
  }, [activeTrack, activeTrackId])

  // Persist local audio preferences
  React.useEffect(() => {
    saveStoredPrefs({
      sourceMode,
      autoSyncPomodoro,
      masterVolume,
      ambientMix,
      activeTrackId: activeTrack?.id ?? null,
    })
  }, [sourceMode, autoSyncPomodoro, masterVolume, ambientMix, activeTrack?.id])

  // Refs for synchronous access in event handlers & animation loops
  const sourceModeRef = React.useRef(sourceMode)
  sourceModeRef.current = sourceMode
  const autoSyncRef = React.useRef(autoSyncPomodoro)
  autoSyncRef.current = autoSyncPomodoro
  const isPlayingRef = React.useRef(isPlaying)
  isPlayingRef.current = isPlaying
  const masterVolumeRef = React.useRef(masterVolume)
  masterVolumeRef.current = masterVolume
  const isMutedRef = React.useRef(isMuted)
  isMutedRef.current = isMuted
  const ambientMixRef = React.useRef(ambientMix)
  ambientMixRef.current = ambientMix
  const activeTrackRef = React.useRef(activeTrack)
  activeTrackRef.current = activeTrack

  // YouTube player host refs
  const ytContainerRef = React.useRef<HTMLDivElement | null>(null)
  const ytPlayerRef = React.useRef<YTPlayer | null>(null)
  const ytLoadedTrackKeyRef = React.useRef<string | null>(null)
  const ytFadeRafRef = React.useRef<number | null>(null)
  const ytPendingPlayRef = React.useRef<{ fadeInSec: number } | null>(null)
  const ytCurrentVolumeRef = React.useRef<number>(0)
  const breakResumeTimerRef = React.useRef<number | null>(null)
  const pausedForBreakRef = React.useRef<boolean>(false)

  const getEffectiveVolume = React.useCallback(
    () => (isMutedRef.current ? 0 : masterVolumeRef.current),
    [],
  )

  const cancelYtFade = React.useCallback(() => {
    if (ytFadeRafRef.current !== null) {
      window.cancelAnimationFrame(ytFadeRafRef.current)
      ytFadeRafRef.current = null
    }
  }, [])

  const rampYtVolume = React.useCallback(
    (fromPct: number, toPct: number, durationSec: number, onComplete?: () => void) => {
      cancelYtFade()
      const player = ytPlayerRef.current
      if (!player) {
        onComplete?.()
        return
      }
      if (durationSec <= 0.05) {
        ytCurrentVolumeRef.current = toPct
        try {
          player.setVolume(Math.round(toPct))
        } catch {
          // Ignore player volume error
        }
        onComplete?.()
        return
      }

      const start = performance.now()
      const durationMs = durationSec * 1000
      const step = (ts: number) => {
        const progress = Math.min(1, (ts - start) / durationMs)
        const current = fromPct + (toPct - fromPct) * progress
        ytCurrentVolumeRef.current = current
        try {
          ytPlayerRef.current?.setVolume(Math.round(current))
        } catch {
          // Ignore
        }
        if (progress < 1) {
          ytFadeRafRef.current = window.requestAnimationFrame(step)
        } else {
          ytFadeRafRef.current = null
          onComplete?.()
        }
      }
      ytFadeRafRef.current = window.requestAnimationFrame(step)
    },
    [cancelYtFade],
  )

  const trackKeyOf = (track: FocusPlaylistItem | null): string | null =>
    track ? `${track.videoId ?? ''}|${track.playlistId ?? ''}` : null

  const startYtPlaybackNow = React.useCallback(
    (player: YTPlayer, track: FocusPlaylistItem, fadeInSec: number) => {
      const key = trackKeyOf(track)
      const targetPct = Math.round(getEffectiveVolume() * 100)
      setYtError(null)
      try {
        if (isMutedRef.current) {
          player.mute()
        } else {
          player.unMute()
        }
        player.setVolume(0)
        ytCurrentVolumeRef.current = 0

        if (ytLoadedTrackKeyRef.current !== key) {
          ytLoadedTrackKeyRef.current = key
          if (track.playlistId && !track.videoId) {
            player.loadPlaylist({ list: track.playlistId, listType: 'playlist', index: 0 })
          } else if (track.videoId && track.playlistId) {
            player.loadPlaylist({ list: track.playlistId, listType: 'playlist', index: 0 })
          } else if (track.videoId) {
            player.loadVideoById(track.videoId)
          }
        } else {
          player.playVideo()
        }
        rampYtVolume(0, targetPct, fadeInSec)
      } catch {
        setYtError('Không thể bắt đầu phát YouTube — hãy thử bấm Phát lại.')
      }
    },
    [getEffectiveVolume, rampYtVolume],
  )

  const ensureYouTubePlayer = React.useCallback(async () => {
    if (ytPlayerRef.current) return ytPlayerRef.current
    if (!ytContainerRef.current) return null

    setYtLoading(true)
    setYtError(null)

    try {
      const YT = await loadYouTubeIframeApi()
      if (ytPlayerRef.current) {
        setYtLoading(false)
        return ytPlayerRef.current
      }
      if (!ytContainerRef.current) {
        setYtLoading(false)
        return null
      }

      // Create fresh child mount node for YouTube to replace with iframe
      ytContainerRef.current.innerHTML = ''
      const targetEl = document.createElement('div')
      ytContainerRef.current.appendChild(targetEl)

      const initialTrack = activeTrackRef.current
      const playerVars: Record<string, string | number> = {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        origin: window.location.origin,
      }
      if (initialTrack?.playlistId) {
        playerVars.listType = 'playlist'
        playerVars.list = initialTrack.playlistId
      }

      const player = new YT.Player(targetEl, {
        width: 1,
        height: 1,
        videoId: initialTrack?.videoId ?? undefined,
        playerVars,
        events: {
          onReady: (ev) => {
            ytPlayerRef.current = ev.target
            ytLoadedTrackKeyRef.current = trackKeyOf(initialTrack)
            setYtReady(true)
            setYtLoading(false)
            const pending = ytPendingPlayRef.current
            if (pending && sourceModeRef.current === 'youtube') {
              ytPendingPlayRef.current = null
              const currentTrack = activeTrackRef.current
              if (currentTrack) {
                startYtPlaybackNow(ev.target, currentTrack, pending.fadeInSec)
              }
            }
          },
          onStateChange: (ev) => {
            // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
            if (ev.data === 1) {
              setYtError(null)
              try {
                const data = ev.target.getVideoData()
                if (data?.title) {
                  setYtLiveTitle(data.title)
                }
              } catch {
                // Ignore
              }
            } else if (ev.data === 0 && sourceModeRef.current === 'youtube' && isPlayingRef.current) {
              // Auto-loop single video seamlessly so focus audio never abruptly dies mid-session
              const t = activeTrackRef.current
              if (t && !t.playlistId) {
                try {
                  ev.target.playVideo()
                } catch {
                  // Ignore
                }
              }
            }
          },
          onError: (ev) => {
            setYtError(describeYouTubeError(ev.data))
            setIsPlaying(false)
          },
        },
      })

      ytPlayerRef.current = player
      return player
    } catch (err) {
      setYtLoading(false)
      setYtError(err instanceof Error ? err.message : 'Không thể tải YouTube Player.')
      return null
    }
  }, [startYtPlaybackNow])

  // Pre-initialize YouTube player lazily when user switches to YouTube tab
  React.useEffect(() => {
    if (sourceMode === 'youtube' && !ytPlayerRef.current) {
      void ensureYouTubePlayer()
    }
  }, [sourceMode, ensureYouTubePlayer])

  // Pause YouTube smoothly
  const pauseYouTube = React.useCallback(
    (fadeOutSec = 1.4) => {
      ytPendingPlayRef.current = null
      const player = ytPlayerRef.current
      if (!player) return
      const startVol = ytCurrentVolumeRef.current || Math.round(getEffectiveVolume() * 100)
      rampYtVolume(startVol, 0, fadeOutSec, () => {
        try {
          ytPlayerRef.current?.pauseVideo()
        } catch {
          // Ignore
        }
      })
    },
    [getEffectiveVolume, rampYtVolume],
  )

  const playCore = React.useCallback(
    (fadeInSec = 1.8, opts?: { mode?: FocusAudioSourceMode; track?: FocusPlaylistItem | null }) => {
      if (breakResumeTimerRef.current !== null) {
        window.clearTimeout(breakResumeTimerRef.current)
        breakResumeTimerRef.current = null
      }
      pausedForBreakRef.current = false

      const mode = opts?.mode ?? sourceModeRef.current
      unlockAudio()
      setDockEngaged(true)

      if (mode === 'ambient') {
        pauseYouTube(0.2)
        let mixToPlay = ambientMixRef.current
        if (!hasAnyAmbientChannelEnabled(mixToPlay)) {
          mixToPlay = cloneAmbientMix(DEFAULT_AMBIENT_MIX)
          ambientMixRef.current = mixToPlay
          setAmbientMix(mixToPlay)
        }
        ambientMixerEngine.start(mixToPlay, getEffectiveVolume(), fadeInSec)
        setIsPlaying(true)
        return
      }

      // YouTube Stream mode
      ambientMixerEngine.stop(0.25)
      const track = opts?.track ?? activeTrackRef.current
      if (!track) {
        setYtError('Chưa có kênh YouTube nào — hãy thêm link YouTube để phát.')
        setIsPlaying(false)
        return
      }

      setIsPlaying(true)
      if (ytPlayerRef.current && ytReady) {
        startYtPlaybackNow(ytPlayerRef.current, track, fadeInSec)
      } else {
        ytPendingPlayRef.current = { fadeInSec }
        void ensureYouTubePlayer()
      }
    },
    [ensureYouTubePlayer, getEffectiveVolume, pauseYouTube, startYtPlaybackNow, ytReady],
  )

  const pauseCore = React.useCallback(
    (fadeOutSec = 1.4) => {
      if (breakResumeTimerRef.current !== null) {
        window.clearTimeout(breakResumeTimerRef.current)
        breakResumeTimerRef.current = null
      }
      ambientMixerEngine.stop(fadeOutSec)
      pauseYouTube(fadeOutSec)
      setIsPlaying(false)
    },
    [pauseYouTube],
  )

  // Public playback actions
  const play = React.useCallback(
    (fadeInSec = 1.6) => {
      setSyncState('idle')
      playCore(fadeInSec)
    },
    [playCore],
  )

  const pause = React.useCallback(
    (fadeOutSec = 1.2) => {
      pausedForBreakRef.current = false
      setSyncState('idle')
      pauseCore(fadeOutSec)
    },
    [pauseCore],
  )

  const togglePlay = React.useCallback(() => {
    if (isPlayingRef.current) {
      pause(1.0)
    } else {
      play(1.6)
    }
  }, [pause, play])

  const stopAndDismiss = React.useCallback(() => {
    pausedForBreakRef.current = false
    setSyncState('idle')
    pauseCore(0.5)
    setDockEngaged(false)
  }, [pauseCore])

  const setSourceMode = React.useCallback(
    (nextMode: FocusAudioSourceMode) => {
      if (nextMode === sourceModeRef.current) return
      const wasPlaying = isPlayingRef.current
      setSourceModeState(nextMode)
      sourceModeRef.current = nextMode
      setYtError(null)
      if (wasPlaying) {
        playCore(1.2, { mode: nextMode })
      }
    },
    [playCore],
  )

  const setMasterVolume = React.useCallback(
    (vol: number) => {
      const clamped = Math.min(1, Math.max(0.05, vol))
      setMasterVolumeState(clamped)
      masterVolumeRef.current = clamped
      if (isMutedRef.current) {
        setIsMuted(false)
        isMutedRef.current = false
      }
      if (isPlayingRef.current) {
        if (sourceModeRef.current === 'ambient') {
          ambientMixerEngine.applyMix(ambientMixRef.current, clamped, 0.08)
        } else if (ytPlayerRef.current) {
          cancelYtFade()
          const pct = Math.round(clamped * 100)
          ytCurrentVolumeRef.current = pct
          try {
            ytPlayerRef.current.unMute()
            ytPlayerRef.current.setVolume(pct)
          } catch {
            // Ignore
          }
        }
      }
    },
    [cancelYtFade],
  )

  const toggleMute = React.useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev
      isMutedRef.current = next
      const effective = next ? 0 : masterVolumeRef.current
      if (isPlayingRef.current) {
        if (sourceModeRef.current === 'ambient') {
          ambientMixerEngine.applyMix(ambientMixRef.current, effective, 0.08)
        } else if (ytPlayerRef.current) {
          cancelYtFade()
          try {
            if (next) {
              ytPlayerRef.current.mute()
            } else {
              ytPlayerRef.current.unMute()
              const pct = Math.round(masterVolumeRef.current * 100)
              ytCurrentVolumeRef.current = pct
              ytPlayerRef.current.setVolume(pct)
            }
          } catch {
            // Ignore
          }
        }
      }
      return next
    })
  }, [cancelYtFade])

  const setAutoSyncPomodoro = React.useCallback((enabled: boolean) => {
    setAutoSyncState(enabled)
    autoSyncRef.current = enabled
    if (!enabled) {
      pausedForBreakRef.current = false
      setSyncState('idle')
    }
  }, [])

  // Ambient Mixer mutations
  const commitAmbientMix = React.useCallback(
    (nextMix: AmbientMixState, autoStartIfPlaying = false) => {
      ambientMixRef.current = nextMix
      setAmbientMix(nextMix)
      if (!hasAnyAmbientChannelEnabled(nextMix)) {
        if (sourceModeRef.current === 'ambient' && isPlayingRef.current) {
          ambientMixerEngine.stop(0.6)
          setIsPlaying(false)
        }
        return
      }
      if (sourceModeRef.current === 'ambient') {
        if (isPlayingRef.current) {
          ambientMixerEngine.applyMix(nextMix, getEffectiveVolume(), 0.08)
        } else if (autoStartIfPlaying) {
          playCore(1.4, { mode: 'ambient' })
        }
      }
    },
    [getEffectiveVolume, playCore],
  )

  const toggleAmbientChannel = React.useCallback(
    (id: AmbientChannelId) => {
      const prev = ambientMixRef.current
      const next = cloneAmbientMix(prev)
      next.channels[id].enabled = !next.channels[id].enabled
      commitAmbientMix(next, next.channels[id].enabled)
    },
    [commitAmbientMix],
  )

  const setAmbientChannelVolume = React.useCallback(
    (id: AmbientChannelId, volume: number) => {
      const clamped = Math.min(1, Math.max(0, volume))
      const prev = ambientMixRef.current
      const next = cloneAmbientMix(prev)
      next.channels[id].volume = clamped
      if (clamped > 0 && !next.channels[id].enabled) {
        next.channels[id].enabled = true
      }
      commitAmbientMix(next, false)
    },
    [commitAmbientMix],
  )

  const setBinauralMode = React.useCallback(
    (mode: BinauralBeatMode) => {
      const next = cloneAmbientMix(ambientMixRef.current)
      next.binauralMode = mode
      commitAmbientMix(next, false)
    },
    [commitAmbientMix],
  )

  const applyAmbientPreset = React.useCallback(
    (presetId: string, autoPlay = true) => {
      const found = AMBIENT_PRESETS.find((p) => p.id === presetId)
      if (!found) return
      const next = cloneAmbientMix(found.mix)
      setSourceModeState('ambient')
      sourceModeRef.current = 'ambient'
      commitAmbientMix(next, autoPlay)
    },
    [commitAmbientMix],
  )

  const clearAmbientChannels = React.useCallback(() => {
    const next = cloneAmbientMix(ambientMixRef.current)
    next.channels.brown.enabled = false
    next.channels.rain.enabled = false
    next.channels.wind.enabled = false
    next.channels.binaural.enabled = false
    commitAmbientMix(next, false)
  }, [commitAmbientMix])

  // YouTube track navigation & Supabase playlist persistence
  const selectTrack = React.useCallback(
    (trackId: string, autoPlay = true) => {
      const target = playlists.find((p) => p.id === trackId)
      if (!target) return
      setActiveTrackId(target.id)
      activeTrackRef.current = target
      setYtLiveTitle(null)
      setYtError(null)
      if (autoPlay || (sourceModeRef.current === 'youtube' && isPlayingRef.current)) {
        setSourceModeState('youtube')
        sourceModeRef.current = 'youtube'
        playCore(1.2, { mode: 'youtube', track: target })
      }
    },
    [playlists, playCore],
  )

  const nextTrack = React.useCallback(() => {
    if (playlists.length === 0) return
    const current = activeTrackRef.current
    if (playlists.length === 1 && current?.playlistId && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.nextVideo()
      } catch {
        // Ignore
      }
      return
    }
    const idx = current ? playlists.findIndex((p) => p.id === current.id) : -1
    const next = playlists[(idx + 1) % playlists.length]
    selectTrack(next.id, true)
  }, [playlists, selectTrack])

  const prevTrack = React.useCallback(() => {
    if (playlists.length === 0) return
    const current = activeTrackRef.current
    if (playlists.length === 1 && current?.playlistId && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.previousVideo()
      } catch {
        // Ignore
      }
      return
    }
    const idx = current ? playlists.findIndex((p) => p.id === current.id) : 0
    const prev = playlists[(idx - 1 + playlists.length) % playlists.length]
    selectTrack(prev.id, true)
  }, [playlists, selectTrack])

  const addPlaylistItem = React.useCallback(
    async (input: { title?: string; url: string }): Promise<{ error: string | null }> => {
      const parsed = parseYouTubeSource(input.url)
      if (!parsed.valid) {
        return { error: parsed.error }
      }
      const title =
        input.title?.trim() ||
        (parsed.kind === 'playlist'
          ? `Playlist YouTube #${playlists.length + 1}`
          : `Nhạc học bài #${playlists.length + 1}`)

      const item: FocusPlaylistItem = {
        id: `yt-${createId().slice(0, 8)}`,
        title: title.slice(0, 90),
        url: parsed.normalizedUrl,
        videoId: parsed.videoId,
        playlistId: parsed.playlistId,
        category: parsed.kind === 'playlist' ? 'Playlist' : 'Custom',
      }

      const nextList = [...playlists, item]
      await patchSettings({ focusPlaylists: nextList })
      setActiveTrackId(item.id)
      activeTrackRef.current = item
      return { error: null }
    },
    [playlists, patchSettings],
  )

  const removePlaylistItem = React.useCallback(
    async (id: string) => {
      const nextList = playlists.filter((p) => p.id !== id)
      await patchSettings({ focusPlaylists: nextList })
      if (activeTrackRef.current?.id === id) {
        const fallback = nextList[0] ?? null
        setActiveTrackId(fallback?.id ?? null)
        activeTrackRef.current = fallback
        setYtLiveTitle(null)
        if (!fallback && sourceModeRef.current === 'youtube' && isPlayingRef.current) {
          pauseCore(0.5)
        }
      }
    },
    [playlists, patchSettings, pauseCore],
  )

  const resetDefaultPlaylists = React.useCallback(async () => {
    const defaults = DEFAULT_FOCUS_PLAYLISTS.map((item) => ({ ...item }))
    await patchSettings({ focusPlaylists: defaults })
    setActiveTrackId(defaults[0]?.id ?? null)
    activeTrackRef.current = defaults[0] ?? null
    setYtError(null)
  }, [patchSettings])

  // ---------------------------------------------------------------------------
  // Synchronous Pomodoro User-Gesture Autoplay Unlock Bridge
  // ---------------------------------------------------------------------------
  React.useEffect(() => {
    return subscribePomodoroStartGesture((phase) => {
      unlockAudio()
      if (!autoSyncRef.current) return
      if (phase === 'focus' && !isPlayingRef.current) {
        setSyncState('synced-focus')
        playCore(1.8)
      }
    })
  }, [playCore])

  // ---------------------------------------------------------------------------
  // Automatic Pomodoro Phase & Status Synchronization
  // ---------------------------------------------------------------------------
  const prevPomoRef = React.useRef({
    status: pomodoro.state.status,
    phase: pomodoro.state.phase,
  })

  React.useEffect(() => {
    const prev = prevPomoRef.current
    const curr = {
      status: pomodoro.state.status,
      phase: pomodoro.state.phase,
    }
    prevPomoRef.current = curr

    if (prev.status === curr.status && prev.phase === curr.phase) return
    if (!autoSyncRef.current) return

    // 1. Focus session starts or resumes -> smooth 1.8s fade-in
    if (curr.phase === 'focus' && curr.status === 'running') {
      pausedForBreakRef.current = false
      setSyncState('synced-focus')
      if (!isPlayingRef.current) {
        playCore(1.8)
      }
      return
    }

    // 2. Entered Break (Focus finished or switched to Break) -> smooth fade-out so chime plays clearly
    if (curr.phase === 'break') {
      const wasFocusActive =
        (prev.phase === 'focus' && prev.status === 'running') || isPlayingRef.current
      if (wasFocusActive) {
        pausedForBreakRef.current = true
        setSyncState('paused-for-break')
        setDockEngaged(true)
        pauseCore(1.2)
      }
      return
    }

    // 3. Break completed -> transitioned back to Focus: auto-resume smoothly after break-complete chime
    if (prev.phase === 'break' && curr.phase === 'focus') {
      if (pausedForBreakRef.current && prev.status === 'running') {
        if (breakResumeTimerRef.current !== null) {
          window.clearTimeout(breakResumeTimerRef.current)
        }
        breakResumeTimerRef.current = window.setTimeout(() => {
          breakResumeTimerRef.current = null
          if (autoSyncRef.current && pausedForBreakRef.current && !isPlayingRef.current) {
            setSyncState('synced-focus')
            playCore(1.8)
          }
        }, 900)
      }
      return
    }

    // 4. Focus paused or reset -> smooth 1.4s fade-out and pause
    if (
      curr.phase === 'focus' &&
      prev.status === 'running' &&
      (curr.status === 'paused' || curr.status === 'idle')
    ) {
      if (isPlayingRef.current) {
        setSyncState('paused-by-timer')
        pauseCore(1.4)
      }
    }
  }, [pomodoro.state.status, pomodoro.state.phase, playCore, pauseCore])

  // Cleanup everything cleanly on sign-out / unmount
  React.useEffect(() => {
    return () => {
      if (breakResumeTimerRef.current !== null) {
        window.clearTimeout(breakResumeTimerRef.current)
      }
      cancelYtFade()
      ambientMixerEngine.stopImmediate()
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy()
        } catch {
          // Ignore
        }
        ytPlayerRef.current = null
      }
    }
  }, [cancelYtFade])

  const activePresetId = React.useMemo(() => detectActiveAmbientPreset(ambientMix), [ambientMix])

  const activeLabel = React.useMemo(() => {
    if (sourceMode === 'youtube') {
      return ytLiveTitle || activeTrack?.title || 'YouTube Study Stream'
    }
    if (activePresetId) {
      const preset = AMBIENT_PRESETS.find((p) => p.id === activePresetId)
      if (preset) return preset.name
    }
    const enabledNames: string[] = []
    if (ambientMix.channels.brown.enabled) enabledNames.push('Brown')
    if (ambientMix.channels.rain.enabled) enabledNames.push('Mưa')
    if (ambientMix.channels.wind.enabled) enabledNames.push('Gió')
    if (ambientMix.channels.binaural.enabled) {
      enabledNames.push(ambientMix.binauralMode === 'gamma40' ? '40Hz' : '10Hz')
    }
    return enabledNames.length > 0 ? enabledNames.join(' + ') : 'Ambient Mixer'
  }, [sourceMode, ytLiveTitle, activeTrack?.title, activePresetId, ambientMix])

  const dockVisible =
    isPlaying ||
    (dockEngaged && (syncState === 'paused-for-break' || syncState === 'paused-by-timer'))

  const value = React.useMemo<FocusAudioContextValue>(
    () => ({
      sourceMode,
      setSourceMode,
      isPlaying,
      isMuted,
      masterVolume,
      autoSyncPomodoro,
      syncState,
      dockVisible,
      activeLabel,
      play,
      pause,
      togglePlay,
      stopAndDismiss,
      setMasterVolume,
      toggleMute,
      setAutoSyncPomodoro,
      ambientMix,
      activePresetId,
      toggleAmbientChannel,
      setAmbientChannelVolume,
      setBinauralMode,
      applyAmbientPreset,
      clearAmbientChannels,
      playlists,
      activeTrack,
      ytLoading,
      ytReady,
      ytError,
      ytLiveTitle,
      selectTrack,
      nextTrack,
      prevTrack,
      addPlaylistItem,
      removePlaylistItem,
      resetDefaultPlaylists,
    }),
    [
      sourceMode,
      setSourceMode,
      isPlaying,
      isMuted,
      masterVolume,
      autoSyncPomodoro,
      syncState,
      dockVisible,
      activeLabel,
      play,
      pause,
      togglePlay,
      stopAndDismiss,
      setMasterVolume,
      toggleMute,
      setAutoSyncPomodoro,
      ambientMix,
      activePresetId,
      toggleAmbientChannel,
      setAmbientChannelVolume,
      setBinauralMode,
      applyAmbientPreset,
      clearAmbientChannels,
      playlists,
      activeTrack,
      ytLoading,
      ytReady,
      ytError,
      ytLiveTitle,
      selectTrack,
      nextTrack,
      prevTrack,
      addPlaylistItem,
      removePlaylistItem,
      resetDefaultPlaylists,
    ],
  )

  return (
    <FocusAudioContext.Provider value={value}>
      {children}
      {/* Persistent offscreen YouTube IFrame container (never display:none so audio never throttles) */}
      <div
        aria-hidden="true"
        data-testid="youtube-hidden-player-host"
        className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0"
      >
        <div ref={ytContainerRef} />
      </div>
    </FocusAudioContext.Provider>
  )
}

export function useFocusAudio(): FocusAudioContextValue {
  const ctx = React.useContext(FocusAudioContext)
  if (!ctx) {
    throw new Error('useFocusAudio must be used within FocusAudioProvider')
  }
  return ctx
}
