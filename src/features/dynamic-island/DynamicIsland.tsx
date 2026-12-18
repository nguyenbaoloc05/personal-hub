import * as React from 'react'
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  Headphones,
  Maximize2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react'
import type { CalendarEvent, NavTab, PomodoroPhase, PomodoroStatus } from '@/db/types'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { useFocusAudio } from '@/features/audio/FocusAudioContext'
import { AMBIENT_PRESETS } from '@/lib/focusAudioEngine'
import { CALENDAR_COLOR_META } from '@/features/calendar/calendarUtils'
import { formatClock } from '@/lib/date'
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
import { cn } from '@/lib/utils'

interface DynamicIslandProps {
  enabled: boolean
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
const WAVE_DELAYS = ['0ms', '160ms', '310ms', '90ms']
const WAVE_IDLE_HEIGHTS = ['h-1.5', 'h-2.5', 'h-2', 'h-1.5']

function IslandWaveBars({
  active,
  muted = false,
  size = 'sm',
}: {
  active: boolean
  muted?: boolean
  size?: 'sm' | 'md'
}) {
  const isAnimating = active && !muted
  return (
    <span
      aria-hidden="true"
      data-playing={isAnimating ? 'true' : 'false'}
      className={cn(
        'inline-flex items-end gap-[2px] shrink-0',
        size === 'md' ? 'h-4' : 'h-3',
      )}
    >
      {WAVE_DELAYS.map((delay, idx) => (
        <span
          key={idx}
          style={isAnimating ? { animationDelay: delay } : undefined}
          className={cn(
            'rounded-full transition-all duration-200',
            size === 'md' ? 'w-[3px]' : 'w-[2.5px]',
            isAnimating
              ? 'h-full island-wave-bar'
              : cn(WAVE_IDLE_HEIGHTS[idx], muted ? 'bg-zinc-500/50' : 'bg-zinc-400/55'),
          )}
        />
      ))}
    </span>
  )
}

function MiniProgressRing({
  progressRatio,
  phase,
  status,
  size = 18,
  strokeWidth = 2.4,
}: {
  progressRatio: number
  phase: PomodoroPhase
  status: PomodoroStatus
  size?: number
  strokeWidth?: number
}) {
  const gradId = React.useId()
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.min(1, Math.max(0, progressRatio))
  const dashOffset = circumference * (1 - Math.max(clamped, status === 'idle' ? 0 : 0.04))

  const strokeColor =
    status === 'paused'
      ? '#fbbf24'
      : phase === 'break'
        ? '#38bdf8'
        : `url(#${gradId})`

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      className="shrink-0 -rotate-90"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--island-accent-1)" />
          <stop offset="100%" stopColor="var(--island-accent-2)" />
        </linearGradient>
      </defs>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className="transition-[stroke-dashoffset] duration-300 ease-out"
      />
    </svg>
  )
}

function renderAlertLeadingIcon(alert: DynamicIslandAlert) {
  if (alert.kind === 'cheer' && alert.emoji) {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center text-sm leading-none">
        {alert.emoji}
      </span>
    )
  }
  switch (alert.kind) {
    case 'pomodoro':
      return (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
          <Timer className="size-3" />
        </span>
      )
    case 'calendar':
      return (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-sky-400/20 text-sky-300">
          <BellRing className="size-3" />
        </span>
      )
    case 'agent':
      return (
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-full"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--island-accent-1) 24%, transparent)',
            color: 'var(--island-accent-1)',
          }}
        >
          <Sparkles className="size-3" />
        </span>
      )
    default:
      return (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-300">
          <CheckCircle2 className="size-3" />
        </span>
      )
  }
}

export function DynamicIsland({
  enabled,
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

  const alertTimerRef = React.useRef<number | null>(null)
  const quickCaptureShortcut = React.useMemo(() => getQuickCaptureShortcutLabel(), [])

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

  // Close expanded panel cleanly when entering fullscreen Focus Mode or disabling Island
  React.useEffect(() => {
    if (!enabled || pomodoro.state.focusMode) {
      setExpanded(false)
    }
  }, [enabled, pomodoro.state.focusMode])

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

  if (!enabled || pomodoro.state.focusMode) {
    return null
  }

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
          'pointer-events-none fixed inset-x-0 top-[58px] lg:top-[8px] z-50 flex justify-center px-3 transition-[left] duration-200 ease-out',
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

              {/* MODE 6: IDLE (Ultra-compact HH:MM + Sync Dot) */}
              {compactMode === 'idle' && (
                <div className="flex items-center gap-2 animate-island-content">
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
                  className="flex items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/[0.13] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Search className="size-3.5 shrink-0 text-zinc-300" />
                    <span className="truncate">Quick Capture</span>
                  </span>
                  <kbd className="rounded border border-white/15 bg-black/40 px-1 py-0.5 font-mono text-[9px] text-zinc-300 shrink-0">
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
                  className="flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium text-white transition-all hover:brightness-115 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles
                      className="size-3.5 shrink-0"
                      style={{ color: 'var(--island-accent-1)' }}
                    />
                    <span className="truncate">AI Agent</span>
                  </span>
                  <kbd className="rounded border border-white/15 bg-black/40 px-1 py-0.5 font-mono text-[9px] text-zinc-200 shrink-0">
                    Alt+A
                  </kbd>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
