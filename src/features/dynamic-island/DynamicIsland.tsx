import * as React from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays,
  Headphones,
  Maximize2,
  Pause,
  Pin,
  PinOff,
  Play,
  Radio,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react'
import type { CalendarEvent, NavTab } from '@/db/types'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { useFocusAudio } from '@/features/audio/FocusAudioContext'
import { AMBIENT_PRESETS } from '@/lib/focusAudioEngine'
import { CALENDAR_COLOR_META } from '@/features/calendar/calendarUtils'
import { formatClock } from '@/lib/date'
import {
  copyDocumentStylesToPip,
  isDocumentPipSupported,
  observeThemeSyncToPip,
  PIP_COMPACT_SIZE,
  PIP_EXPANDED_SIZE,
  resizePipWindow,
} from '@/lib/documentPip'
import { getQuickCaptureShortcutLabel } from '@/lib/platform'
import {
  subscribeDynamicIslandAlerts,
  type DynamicIslandAlert,
} from '@/lib/dynamicIslandBridge'
import {
  cycleAmbientPresetId,
  findUpcomingCalendarEvent,
  formatTimeHHMM,
  formatUpcomingCountdown,
  resolveIslandCompactMode,
} from './dynamicIslandUtils'
import {
  IslandWaveBars,
  MiniProgressRing,
  renderAlertLeadingIcon,
} from './IslandPrimitives'
import { PipDynamicIslandView } from './PipDynamicIslandView'
import { cn } from '@/lib/utils'

interface DynamicIslandProps {
  enabled: boolean
  suppressed?: boolean
  sidebarCollapsed: boolean
  calendarEvents: CalendarEvent[]
  isOnline: boolean
  isSyncing: boolean
  onOpenQuickCapture: () => void
  onOpenAgent: () => void
  onNavigate: (tab: NavTab) => void
  onOpenPomodoroTab: () => void
}

const AMBIENT_PRESET_IDS = AMBIENT_PRESETS.map((p) => p.id)

export function DynamicIsland({
  enabled,
  suppressed = false,
  sidebarCollapsed,
  calendarEvents,
  isOnline,
  isSyncing,
  onOpenQuickCapture,
  onOpenAgent,
  onNavigate,
  onOpenPomodoroTab,
}: DynamicIslandProps) {
  const pomodoro = usePomodoro()
  const audio = useFocusAudio()

  const [expanded, setExpanded] = React.useState(false)
  const [nowMs, setNowMs] = React.useState(() => Date.now())
  const [activeAlert, setActiveAlert] = React.useState<DynamicIslandAlert | null>(null)

  // Always-on-Top Desktop Document Picture-in-Picture state (Chrome / Edge Desktop)
  const pipSupported = React.useMemo(() => isDocumentPipSupported(), [])
  const [pipState, setPipState] = React.useState<{ win: Window; container: HTMLElement } | null>(
    null,
  )
  const [pipExpanded, setPipExpanded] = React.useState(false)
  const [pipOpening, setPipOpening] = React.useState(false)
  const pipWindowRef = React.useRef<Window | null>(null)
  const pipCleanupRef = React.useRef<(() => void) | null>(null)

  const alertTimerRef = React.useRef<number | null>(null)
  const quickCaptureShortcut = React.useMemo(() => getQuickCaptureShortcutLabel(), [])

  const closeDesktopPip = React.useCallback(() => {
    const win = pipWindowRef.current
    pipCleanupRef.current?.()
    pipCleanupRef.current = null
    pipWindowRef.current = null
    setPipState(null)
    setPipExpanded(false)
    if (win && !win.closed) {
      try {
        win.close()
      } catch {
        // Ignore window close restrictions
      }
    }
  }, [])

  const openDesktopPip = React.useCallback(async () => {
    if (!isDocumentPipSupported() || pipOpening) return
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.focus()
      setExpanded(false)
      return
    }

    setPipOpening(true)
    try {
      const pipWin = await window.documentPictureInPicture!.requestWindow({
        width: PIP_COMPACT_SIZE.width,
        height: PIP_COMPACT_SIZE.height,
      })

      pipWin.document.title = 'Orbit • Dynamic Island'
      copyDocumentStylesToPip(document, pipWin.document)
      const stopThemeSync = observeThemeSyncToPip(document, pipWin.document)

      const container = pipWin.document.createElement('div')
      container.id = 'orbit-pip-root'
      pipWin.document.body.innerHTML = ''
      pipWin.document.body.appendChild(container)

      const onClosed = () => {
        stopThemeSync()
        pipCleanupRef.current = null
        pipWindowRef.current = null
        setPipState(null)
        setPipExpanded(false)
      }

      pipWin.addEventListener('pagehide', onClosed, { once: true })
      pipWin.addEventListener('unload', onClosed, { once: true })

      pipCleanupRef.current = () => {
        pipWin.removeEventListener('pagehide', onClosed)
        pipWin.removeEventListener('unload', onClosed)
        stopThemeSync()
      }
      pipWindowRef.current = pipWin
      setPipExpanded(false)
      setPipState({ win: pipWin, container })
      setExpanded(false)
    } catch {
      // User cancelled PiP prompt or browser rejected outside gesture
    } finally {
      setPipOpening(false)
    }
  }, [pipOpening])

  const handleTogglePipExpand = React.useCallback(() => {
    const win = pipWindowRef.current
    if (!win || win.closed) return
    setPipExpanded((prev) => {
      const next = !prev
      resizePipWindow(win, next ? PIP_EXPANDED_SIZE : PIP_COMPACT_SIZE)
      return next
    })
  }, [])

  const handleFocusMainWindow = React.useCallback(() => {
    try {
      window.focus()
    } catch {
      // Ignore focus restrictions
    }
  }, [])

  const handleOpenCalendarInMainWindow = React.useCallback(() => {
    onNavigate('calendar')
    handleFocusMainWindow()
  }, [onNavigate, handleFocusMainWindow])

  // Close PiP cleanly if user disables Dynamic Island or component unmounts
  React.useEffect(() => {
    if (!enabled) {
      closeDesktopPip()
    }
  }, [enabled, closeDesktopPip])

  React.useEffect(() => {
    return () => {
      closeDesktopPip()
    }
  }, [closeDesktopPip])

  // Keep live HH:MM clock and 30-minute upcoming calendar countdown accurate
  React.useEffect(() => {
    if (!enabled) return
    setNowMs(Date.now())
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [enabled])

  // Subscribe to global Live Alerts (Pomodoro end, Calendar reminders, AI Agent actions, Study Room cheers)
  React.useEffect(() => {
    if (!enabled) return
    return subscribeDynamicIslandAlerts((alert) => {
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current)
      }
      setActiveAlert(alert)
      alertTimerRef.current = window.setTimeout(() => {
        alertTimerRef.current = null
        setActiveAlert((curr) => (curr?.id === alert.id ? null : curr))
      }, alert.durationMs)
    })
  }, [enabled])

  React.useEffect(() => {
    return () => {
      if (alertTimerRef.current !== null) {
        window.clearTimeout(alertTimerRef.current)
      }
    }
  }, [])

  // Close expanded panel cleanly when entering fullscreen Focus Mode, suppressing, or disabling Island
  React.useEffect(() => {
    if (!enabled || suppressed || pomodoro.state.focusMode) {
      setExpanded(false)
    }
  }, [enabled, suppressed, pomodoro.state.focusMode])

  // Close expanded panel on Esc key
  React.useEffect(() => {
    if (!expanded) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setExpanded(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [expanded])

  const upcomingEvent = React.useMemo(
    () => findUpcomingCalendarEvent(calendarEvents, nowMs, 30),
    [calendarEvents, nowMs],
  )

  const compactMode = resolveIslandCompactMode({
    hasAlert: Boolean(activeAlert),
    pomodoroStatus: pomodoro.state.status,
    audioPlaying: audio.isPlaying,
    hasUpcomingEvent: Boolean(upcomingEvent),
  })

  if (!enabled) {
    return null
  }

  const showInWebIsland = !pomodoro.state.focusMode && !suppressed

  const clockLabel = formatTimeHHMM(new Date(nowMs))
  const pomoClock = formatClock(pomodoro.displayRemainingMs)
  const pomoLabel =
    pomodoro.selectedTask?.title ??
    (pomodoro.state.phase === 'focus'
      ? pomodoro.state.status === 'paused'
        ? 'Tạm dừng Focus'
        : 'Đang tập trung'
      : 'Nghỉ giải lao')

  const hasActiveGlow =
    expanded ||
    compactMode === 'alert' ||
    compactMode === 'split' ||
    compactMode === 'pomodoro' ||
    compactMode === 'audio'

  const handleCycleChannel = (direction: 1 | -1) => {
    if (audio.sourceMode === 'youtube') {
      if (direction === 1) {
        audio.nextTrack()
      } else {
        audio.prevTrack()
      }
      return
    }
    const nextPresetId = cycleAmbientPresetId(audio.activePresetId, AMBIENT_PRESET_IDS, direction)
    if (nextPresetId) {
      audio.applyAmbientPreset(nextPresetId, true)
    }
  }

  const handleOpenQuickCaptureFromIsland = () => {
    setExpanded(false)
    onOpenQuickCapture()
  }

  const handleOpenAgentFromIsland = () => {
    setExpanded(false)
    onOpenAgent()
  }

  const handleOpenCalendarFromIsland = () => {
    setExpanded(false)
    onNavigate('calendar')
  }

  const handleOpenPomodoroFromIsland = () => {
    setExpanded(false)
    onOpenPomodoroTab()
  }

  const handleEnterFocusModeFromIsland = () => {
    setExpanded(false)
    void pomodoro.setFocusMode(true)
  }

  const dismissAlertNow = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (alertTimerRef.current !== null) {
      window.clearTimeout(alertTimerRef.current)
      alertTimerRef.current = null
    }
    setActiveAlert(null)
  }

  return (
    <>
      {showInWebIsland && (
        <>
          {/* Click-away Backdrop when Expanded */}
          {expanded && (
        <div
          aria-hidden="true"
          data-testid="dynamic-island-backdrop"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-40 bg-black/18 backdrop-blur-[1px] animate-overlay-in"
        />
      )}

      {/* Top-Center Floating Host aligned to Main Column */}
      <div
        data-testid="dynamic-island-host"
        className={cn(
          'pointer-events-none fixed inset-x-0 top-[calc(3.65rem+env(safe-area-inset-top))] lg:top-[8px] z-50 flex justify-center px-3 transition-[left] duration-200 ease-out',
          sidebarCollapsed ? 'md:left-[64px]' : 'md:left-[220px]',
        )}
      >
        <div
          data-testid="dynamic-island"
          data-mode={expanded ? 'expanded' : compactMode}
          data-expanded={expanded ? 'true' : 'false'}
          data-active-glow={hasActiveGlow ? 'true' : 'false'}
          className={cn(
            'pointer-events-auto relative overflow-hidden text-zinc-50 dynamic-island-surface',
            'transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            expanded
              ? 'w-[min(384px,calc(100vw-1.5rem))] rounded-[26px] p-3.5'
              : compactMode === 'alert'
                ? 'min-h-9 lg:min-h-10 max-w-[min(340px,calc(100vw-1.5rem))] lg:max-w-[280px] xl:max-w-[360px] rounded-[22px]'
                : compactMode === 'idle'
                  ? 'h-8 lg:h-9 rounded-full'
                  : 'h-8 lg:h-9 max-w-[min(276px,calc(100vw-1.5rem))] lg:max-w-[216px] xl:max-w-[296px] rounded-full',
          )}
        >
          {!expanded ? (
            /* ================================================================
               COLLAPSED LIVE ACTIVITY / ALERT PILL
               ================================================================ */
            compactMode === 'alert' && activeAlert ? (
              <div
                data-testid="dynamic-island-pill"
                className="relative flex h-full w-full items-center gap-1.5 px-3 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  aria-expanded={false}
                  aria-label="Mở bảng điều khiển Dynamic Island"
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg cursor-pointer animate-island-content"
                >
                  {renderAlertLeadingIcon(activeAlert)}
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-xs font-semibold text-white">
                      {activeAlert.title}
                    </p>
                    {activeAlert.subtitle && (
                      <p className="truncate text-[10px] text-zinc-300/90">
                        {activeAlert.subtitle}
                      </p>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={dismissAlertNow}
                  aria-label="Ẩn thông báo"
                  className="flex size-5 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="size-3" />
                </button>
                <span
                  key={activeAlert.id}
                  aria-hidden="true"
                  style={
                    { '--island-alert-ms': `${activeAlert.durationMs}ms` } as React.CSSProperties
                  }
                  className="island-alert-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px]"
                />
              </div>
            ) : (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              data-testid="dynamic-island-pill"
              aria-expanded={false}
              aria-label="Mở bảng điều khiển Dynamic Island"
              className={cn(
                'relative flex h-full w-full items-center justify-center text-left transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 cursor-pointer',
                compactMode === 'idle' ? 'gap-2 px-3.5' : 'gap-2 px-3',
              )}
            >
              {/* MODE 2: SPLIT PILL (Pomodoro + Focus Audio both active) */}
              {compactMode === 'split' && (
                <div className="flex items-center gap-2.5 min-w-0 animate-island-content">
                  <span className="flex items-center gap-1.5 shrink-0">
                    <MiniProgressRing
                      progressRatio={pomodoro.progressRatio}
                      phase={pomodoro.state.phase}
                      status={pomodoro.state.status}
                    />
                    <span className="font-mono text-xs font-semibold tabular-nums tracking-tight text-white">
                      {pomoClock}
                    </span>
                  </span>

                  <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-white/18" />

                  <span className="flex items-center gap-1.5 min-w-0">
                    <IslandWaveBars active={audio.isPlaying} muted={audio.isMuted} size="sm" />
                    <span className="hidden xl:inline max-w-[96px] truncate text-[11px] font-medium text-zinc-300">
                      {audio.activeLabel}
                    </span>
                  </span>
                </div>
              )}

              {/* MODE 3: POMODORO ONLY */}
              {compactMode === 'pomodoro' && (
                <div className="flex items-center gap-2 min-w-0 animate-island-content">
                  <MiniProgressRing
                    progressRatio={pomodoro.progressRatio}
                    phase={pomodoro.state.phase}
                    status={pomodoro.state.status}
                  />
                  <span className="font-mono text-xs font-semibold tabular-nums tracking-tight text-white shrink-0">
                    {pomoClock}
                  </span>
                  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-white/15" />
                  <span className="truncate text-[11px] font-medium text-zinc-300">
                    {pomoLabel}
                  </span>
                </div>
              )}

              {/* MODE 4: FOCUS AUDIO ONLY */}
              {compactMode === 'audio' && (
                <div className="flex items-center gap-2 min-w-0 animate-island-content">
                  <IslandWaveBars active={audio.isPlaying} muted={audio.isMuted} size="sm" />
                  <span className="truncate text-[11px] font-medium text-zinc-100">
                    {audio.activeLabel}
                  </span>
                </div>
              )}

              {/* MODE 5: UPCOMING CALENDAR EVENT (<= 30 min) */}
              {compactMode === 'upcoming' && upcomingEvent && (
                <div className="flex items-center gap-2 min-w-0 animate-island-content">
                  <span className="relative flex items-center justify-center shrink-0">
                    <CalendarDays
                      className="size-3.5"
                      style={{ color: CALENDAR_COLOR_META[upcomingEvent.color].barColor }}
                    />
                  </span>
                  <span className="truncate text-[11px] font-medium text-zinc-100">
                    {upcomingEvent.title}
                  </span>
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--island-accent-1) 20%, transparent)',
                      color: 'var(--island-accent-1)',
                    }}
                  >
                    {formatUpcomingCountdown(upcomingEvent.minutesUntil)}
                  </span>
                </div>
              )}

              {/* MODE 6: IDLE (Ultra-compact HH:MM + Sync Dot, or Pinned Desktop badge) */}
              {compactMode === 'idle' && (
                <div className="flex items-center gap-2 animate-island-content">
                  {pipState ? (
                    <>
                      <Pin
                        className="size-3 shrink-0"
                        style={{ color: 'var(--island-accent-1)' }}
                      />
                      <span className="text-[11px] font-medium text-zinc-200">Desktop</span>
                      <span aria-hidden="true" className="h-3 w-px bg-white/15" />
                    </>
                  ) : (
                    <span
                      className={cn(
                        'size-2 rounded-full shrink-0',
                        !isOnline
                          ? 'bg-amber-400'
                          : isSyncing
                            ? 'bg-cyan-400 animate-pulse'
                            : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]',
                      )}
                    />
                  )}
                  <span
                    data-testid="dynamic-island-clock"
                    className="font-mono text-xs font-semibold tabular-nums tracking-tight text-zinc-100"
                  >
                    {clockLabel}
                  </span>
                </div>
              )}
            </button>
            )
          ) : (
            /* ================================================================
               EXPANDED CONTROL PANEL (~380px)
               ================================================================ */
            <div
              role="dialog"
              aria-label="Bảng điều khiển Dynamic Island"
              data-testid="dynamic-island-expanded"
              className="space-y-3 animate-island-content"
            >
              {/* Top Bar: Time + Sync Status + Close */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-xs font-semibold tabular-nums text-white">
                    {clockLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    {!isOnline ? (
                      <>
                        <WifiOff className="size-2.5 text-amber-400" />
                        <span className="text-amber-300">Ngoại tuyến</span>
                      </>
                    ) : (
                      <>
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            isSyncing ? 'bg-cyan-400 animate-pulse' : 'bg-emerald-400',
                          )}
                        />
                        <span>{isSyncing ? 'Đang lưu...' : 'Đã đồng bộ'}</span>
                      </>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {pipSupported && (
                    <button
                      type="button"
                      disabled={pipOpening}
                      onClick={() => (pipState ? closeDesktopPip() : void openDesktopPip())}
                      data-testid="island-pin-desktop-btn"
                      title={
                        pipState
                          ? 'Đóng cửa sổ nổi và đưa về trình duyệt'
                          : 'Ghim Dynamic Island nổi trên mọi cửa sổ Desktop (Picture-in-Picture)'
                      }
                      style={
                        pipState
                          ? {
                              borderColor:
                                'color-mix(in srgb, var(--island-accent-1) 45%, rgba(255,255,255,0.12))',
                              backgroundColor:
                                'color-mix(in srgb, var(--island-accent-1) 18%, rgba(255,255,255,0.05))',
                              color: 'var(--island-accent-1)',
                            }
                          : undefined
                      }
                      className={cn(
                        'inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[10px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                        !pipState &&
                          'border-white/12 bg-white/[0.07] text-zinc-200 hover:bg-white/[0.16] hover:text-white',
                      )}
                    >
                      {pipState ? (
                        <>
                          <PinOff className="size-3 shrink-0" />
                          <span>Thu về web</span>
                        </>
                      ) : (
                        <>
                          <Pin className="size-3 shrink-0" />
                          <span>Ghim ra Desktop</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    data-testid="dynamic-island-close-btn"
                    aria-label="Thu gọn Dynamic Island"
                    title="Đóng (Esc)"
                    className="flex size-6 items-center justify-center rounded-full bg-white/[0.08] text-zinc-300 transition-colors hover:bg-white/[0.16] hover:text-white cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Active Alert Preview inside Expanded Panel (if any) */}
              {activeAlert && (
                <div className="relative overflow-hidden flex items-center gap-2.5 rounded-2xl border border-white/12 bg-white/[0.07] px-3 py-2">
                  {renderAlertLeadingIcon(activeAlert)}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">{activeAlert.title}</p>
                    {activeAlert.subtitle && (
                      <p className="truncate text-[10px] text-zinc-300">{activeAlert.subtitle}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={dismissAlertNow}
                    aria-label="Ẩn thông báo"
                    className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )}

              {/* Section 1: Instant Pomodoro Controls */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.05] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleOpenPomodoroFromIsland}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                    title="Mở trang Tập trung"
                  >
                    <MiniProgressRing
                      progressRatio={pomodoro.progressRatio}
                      phase={pomodoro.state.phase}
                      status={pomodoro.state.status}
                      size={32}
                      strokeWidth={3}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span
                          data-testid="island-pomodoro-clock"
                          className="font-mono text-lg font-bold tabular-nums leading-none tracking-tight text-white"
                        >
                          {pomoClock}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                          {pomodoro.state.phase === 'focus' ? 'Focus' : 'Break'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-zinc-300 group-hover:text-white transition-colors">
                        {pomodoro.selectedTask?.title ?? 'Phiên tập trung tự do'}
                      </p>
                    </div>
                  </button>

                  {/* Phase Segmented Switch: Focus / Break */}
                  <div
                    role="group"
                    aria-label="Chuyển chế độ Focus hoặc Break"
                    className="inline-flex shrink-0 items-center rounded-lg border border-white/10 bg-black/35 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => void pomodoro.switchPhase('focus')}
                      data-testid="island-phase-focus-btn"
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                        pomodoro.state.phase === 'focus'
                          ? 'bg-white/18 text-white'
                          : 'text-zinc-400 hover:text-zinc-200',
                      )}
                    >
                      Focus
                    </button>
                    <button
                      type="button"
                      onClick={() => void pomodoro.switchPhase('break')}
                      data-testid="island-phase-break-btn"
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                        pomodoro.state.phase === 'break'
                          ? 'bg-sky-500/30 text-sky-200'
                          : 'text-zinc-400 hover:text-zinc-200',
                      )}
                    >
                      Break
                    </button>
                  </div>
                </div>

                {/* Pomodoro Action Buttons */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void pomodoro.toggleStartPause()}
                    data-testid="island-pomodoro-toggle-btn"
                    style={{
                      background:
                        pomodoro.state.status === 'running'
                          ? 'rgba(255,255,255,0.14)'
                          : 'linear-gradient(135deg, var(--island-accent-1), var(--island-accent-2))',
                    }}
                    className={cn(
                      'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer',
                      pomodoro.state.status === 'running'
                        ? 'text-white hover:bg-white/20'
                        : 'text-zinc-950 hover:brightness-110',
                    )}
                  >
                    {pomodoro.state.status === 'running' ? (
                      <>
                        <Pause className="size-3.5" />
                        <span>Tạm dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="size-3.5 fill-current" />
                        <span>{pomodoro.state.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void pomodoro.reset()}
                    data-testid="island-pomodoro-reset-btn"
                    aria-label="Đặt lại đồng hồ Pomodoro"
                    title="Đặt lại (Reset)"
                    className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.14] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleEnterFocusModeFromIsland}
                    aria-label="Mở Focus Mode toàn màn hình"
                    title="Focus Mode"
                    className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-zinc-300 transition-colors hover:bg-white/[0.14] hover:text-white cursor-pointer"
                  >
                    <Maximize2 className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Section 2: Focus Audio Mini Controls */}
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.05] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.08]">
                      <IslandWaveBars active={audio.isPlaying} muted={audio.isMuted} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-white">
                        {audio.activeLabel}
                      </p>
                      <p className="truncate text-[10px] text-zinc-400">
                        {audio.isPlaying
                          ? audio.sourceMode === 'youtube'
                            ? 'Đang phát • YouTube Audio'
                            : 'Đang phát • Ambient Mixer'
                          : audio.syncState === 'paused-for-break'
                            ? 'Tạm nghỉ Break • tự phát lại'
                            : 'Focus Audio sẵn sàng'}
                      </p>
                    </div>
                  </div>

                  {/* Ambient / YouTube Source Switch */}
                  <div
                    role="group"
                    aria-label="Chọn nguồn Focus Audio"
                    className="inline-flex shrink-0 items-center rounded-lg border border-white/10 bg-black/35 p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => audio.setSourceMode('ambient')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer',
                        audio.sourceMode === 'ambient'
                          ? 'bg-white/18 text-white'
                          : 'text-zinc-400 hover:text-zinc-200',
                      )}
                    >
                      <Headphones className="size-2.5" />
                      <span>Ambient</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => audio.setSourceMode('youtube')}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer',
                        audio.sourceMode === 'youtube'
                          ? 'bg-white/18 text-white'
                          : 'text-zinc-400 hover:text-zinc-200',
                      )}
                    >
                      <Radio className="size-2.5" />
                      <span>YT</span>
                    </button>
                  </div>
                </div>

                {/* Audio Transport + Volume Row */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCycleChannel(-1)}
                      aria-label="Kênh trước"
                      title={audio.sourceMode === 'youtube' ? 'Bài trước' : 'Preset trước'}
                      className="flex size-7 items-center justify-center rounded-lg bg-white/[0.07] text-zinc-300 transition-colors hover:bg-white/[0.15] hover:text-white cursor-pointer"
                    >
                      <SkipBack className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={audio.togglePlay}
                      data-testid="island-audio-toggle-btn"
                      aria-label={audio.isPlaying ? 'Tạm dừng âm thanh' : 'Phát âm thanh'}
                      className={cn(
                        'flex size-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                        audio.isPlaying
                          ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                          : 'bg-white/[0.14] text-white hover:bg-white/[0.22]',
                      )}
                    >
                      {audio.isPlaying ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5 ml-0.5 fill-current" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCycleChannel(1)}
                      aria-label="Kênh tiếp theo"
                      title={audio.sourceMode === 'youtube' ? 'Bài kế tiếp' : 'Preset kế tiếp'}
                      className="flex size-7 items-center justify-center rounded-lg bg-white/[0.07] text-zinc-300 transition-colors hover:bg-white/[0.15] hover:text-white cursor-pointer"
                    >
                      <SkipForward className="size-3.5" />
                    </button>
                  </div>

                  {/* Volume Slider */}
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={audio.toggleMute}
                      aria-label={audio.isMuted ? 'Bỏ tắt tiếng' : 'Tắt tiếng'}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      {audio.isMuted ? (
                        <VolumeX className="size-3.5 text-zinc-500" />
                      ) : (
                        <Volume2 className="size-3.5" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={audio.isMuted ? 0 : audio.masterVolume}
                      onChange={(e) => audio.setMasterVolume(Number(e.target.value))}
                      aria-label="Âm lượng Focus Audio"
                      data-testid="island-audio-volume"
                      className="h-1.5 w-full min-w-0 cursor-pointer accent-[var(--island-accent-1)]"
                    />
                    <span className="w-7 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-400">
                      {audio.isMuted ? '0%' : `${Math.round(audio.masterVolume * 100)}%`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional Upcoming Calendar Event Strip (<= 30m) */}
              {upcomingEvent && (
                <button
                  type="button"
                  onClick={handleOpenCalendarFromIsland}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-left transition-colors hover:bg-white/[0.09] cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CalendarDays
                      className="size-3.5 shrink-0"
                      style={{ color: CALENDAR_COLOR_META[upcomingEvent.color].barColor }}
                    />
                    <span className="truncate text-[11px] font-medium text-zinc-100">
                      {upcomingEvent.title}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-300">
                    {upcomingEvent.startTimeLabel} • {formatUpcomingCountdown(upcomingEvent.minutesUntil)}
                  </span>
                </button>
              )}

              {/* Section 3: 2 Quick Action Buttons — Quick Capture & AI Agent */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenQuickCaptureFromIsland}
                  data-testid="island-quick-capture-btn"
                  className="flex min-h-[42px] md:min-h-0 items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.13] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Search className="size-3.5 shrink-0 text-zinc-300" />
                    <span className="truncate">Quick Capture</span>
                  </span>
                  <kbd className="hidden md:inline-flex rounded border border-white/15 bg-black/40 px-1 py-0.5 font-mono text-[9px] text-zinc-300 shrink-0">
                    {quickCaptureShortcut}
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={handleOpenAgentFromIsland}
                  data-testid="island-ai-agent-btn"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--island-accent-1) 35%, rgba(255,255,255,0.1))',
                    backgroundColor: 'color-mix(in srgb, var(--island-accent-1) 14%, rgba(255,255,255,0.04))',
                  }}
                  className="flex min-h-[42px] md:min-h-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium text-white transition-all hover:brightness-115 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles
                      className="size-3.5 shrink-0"
                      style={{ color: 'var(--island-accent-1)' }}
                    />
                    <span className="truncate">AI Agent</span>
                  </span>
                  <kbd className="hidden md:inline-flex rounded border border-white/15 bg-black/40 px-1 py-0.5 font-mono text-[9px] text-zinc-200 shrink-0">
                    Alt+A
                  </kbd>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
        </>
      )}

      {/* Always-on-Top Desktop Document Picture-in-Picture Portal */}
      {pipState &&
        createPortal(
          <PipDynamicIslandView
            expanded={pipExpanded}
            onToggleExpand={handleTogglePipExpand}
            onFocusMainWindow={handleFocusMainWindow}
            onOpenCalendarInMainWindow={handleOpenCalendarInMainWindow}
            clockLabel={clockLabel}
            pomoClock={pomoClock}
            pomoStatus={pomodoro.state.status}
            pomoPhase={pomodoro.state.phase}
            pomoProgressRatio={pomodoro.progressRatio}
            pomoTaskTitle={pomodoro.selectedTask?.title ?? null}
            onTogglePomodoro={() => void pomodoro.toggleStartPause()}
            onResetPomodoro={() => void pomodoro.reset()}
            onSwitchPomodoroPhase={(phase) => void pomodoro.switchPhase(phase)}
            audioPlaying={audio.isPlaying}
            audioMuted={audio.isMuted}
            audioVolume={audio.masterVolume}
            audioSourceMode={audio.sourceMode}
            audioLabel={audio.activeLabel}
            onToggleAudio={audio.togglePlay}
            onToggleMute={audio.toggleMute}
            onSetVolume={audio.setMasterVolume}
            onCycleChannel={handleCycleChannel}
            upcomingEvent={upcomingEvent}
            activeAlert={activeAlert}
          />,
          pipState.container,
        )}
    </>
  )
}
