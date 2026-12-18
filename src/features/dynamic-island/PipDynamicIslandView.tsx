import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Headphones,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import type { PomodoroPhase, PomodoroStatus } from '@/db/types'
import { CALENDAR_COLOR_META } from '@/features/calendar/calendarUtils'
import type { DynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import {
  formatUpcomingCountdown,
  type UpcomingCalendarEventInfo,
} from './dynamicIslandUtils'
import {
  IslandWaveBars,
  MiniProgressRing,
  renderAlertLeadingIcon,
} from './IslandPrimitives'
import { cn } from '@/lib/utils'

interface PipDynamicIslandViewProps {
  expanded: boolean
  onToggleExpand: () => void
  onFocusMainWindow: () => void
  onOpenCalendarInMainWindow: () => void
  clockLabel: string
  // Pomodoro
  pomoClock: string
  pomoStatus: PomodoroStatus
  pomoPhase: PomodoroPhase
  pomoProgressRatio: number
  pomoTaskTitle: string | null
  onTogglePomodoro: () => void
  onResetPomodoro: () => void
  onSwitchPomodoroPhase: (phase: PomodoroPhase) => void
  // Focus Audio
  audioPlaying: boolean
  audioMuted: boolean
  audioVolume: number
  audioSourceMode: 'ambient' | 'youtube'
  audioLabel: string
  onToggleAudio: () => void
  onToggleMute: () => void
  onSetVolume: (vol: number) => void
  onCycleChannel: (dir: 1 | -1) => void
  // Upcoming & Live Alert
  upcomingEvent: UpcomingCalendarEventInfo | null
  activeAlert: DynamicIslandAlert | null
}

export function PipDynamicIslandView({
  expanded,
  onToggleExpand,
  onFocusMainWindow,
  onOpenCalendarInMainWindow,
  clockLabel,
  pomoClock,
  pomoStatus,
  pomoPhase,
  pomoProgressRatio,
  pomoTaskTitle,
  onTogglePomodoro,
  onResetPomodoro,
  onSwitchPomodoroPhase,
  audioPlaying,
  audioMuted,
  audioVolume,
  audioSourceMode,
  audioLabel,
  onToggleAudio,
  onToggleMute,
  onSetVolume,
  onCycleChannel,
  upcomingEvent,
  activeAlert,
}: PipDynamicIslandViewProps) {
  const isPomoRunning = pomoStatus === 'running'
  const isPomoActive = pomoStatus !== 'idle'
  const primarySubtitle =
    pomoTaskTitle ??
    (isPomoActive
      ? pomoPhase === 'focus'
        ? 'Phiên tập trung'
        : 'Nghỉ giải lao'
      : `Sẵn sàng • ${clockLabel}`)

  return (
    <div
      data-testid="pip-dynamic-island"
      data-pip-expanded={expanded ? 'true' : 'false'}
      className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#08090d] px-2.5 py-2 text-zinc-50 select-none"
    >
      {/* Subtle 6-Theme Accent Top Hairline */}
      <div
        aria-hidden="true"
        style={{
          background: 'linear-gradient(90deg, var(--island-accent-1), var(--island-accent-2))',
          opacity: isPomoRunning || audioPlaying || activeAlert ? 0.85 : 0.35,
        }}
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] transition-opacity duration-300"
      />

      {/* Row 1: Primary Always-Visible Compact Bar (Pomodoro + Audio + Resize + Return) */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Pomodoro Ring + Clock + Task */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <MiniProgressRing
            progressRatio={pomoProgressRatio}
            phase={pomoPhase}
            status={pomoStatus}
            size={28}
            strokeWidth={2.6}
          />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="pip-pomo-clock"
                className="font-mono text-sm font-bold tabular-nums tracking-tight text-white"
              >
                {pomoClock}
              </span>
              <span
                className={cn(
                  'font-mono text-[9px] font-semibold uppercase tracking-wider',
                  pomoPhase === 'break' ? 'text-sky-300' : 'text-zinc-400',
                )}
              >
                {pomoPhase === 'focus' ? 'Focus' : 'Break'}
              </span>
            </div>
            <p className="truncate text-[10px] text-zinc-400" title={primarySubtitle}>
              {primarySubtitle}
            </p>
          </div>
        </div>

        {/* Direct Pomodoro Play/Pause */}
        <button
          type="button"
          onClick={onTogglePomodoro}
          data-testid="pip-pomo-toggle-btn"
          aria-label={isPomoRunning ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
          title={isPomoRunning ? 'Tạm dừng Pomodoro' : 'Bắt đầu Pomodoro'}
          style={{
            background: isPomoRunning
              ? 'rgba(255,255,255,0.14)'
              : 'linear-gradient(135deg, var(--island-accent-1), var(--island-accent-2))',
          }}
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-lg transition-all active:scale-95 cursor-pointer',
            isPomoRunning ? 'text-white hover:bg-white/22' : 'text-zinc-950 hover:brightness-110',
          )}
        >
          {isPomoRunning ? (
            <Pause className="size-3.5" />
          ) : (
            <Play className="size-3.5 ml-0.5 fill-current" />
          )}
        </button>

        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/12" />

        {/* Direct Focus Audio Wave + Play/Pause */}
        <button
          type="button"
          onClick={onToggleAudio}
          data-testid="pip-audio-toggle-btn"
          aria-label={audioPlaying ? 'Tạm dừng Focus Audio' : 'Phát Focus Audio'}
          title={`${audioPlaying ? 'Tạm dừng' : 'Phát'} • ${audioLabel}`}
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2 transition-colors active:scale-95 cursor-pointer',
            audioPlaying
              ? 'border-white/20 bg-white/[0.12] text-white hover:bg-white/[0.18]'
              : 'border-white/10 bg-white/[0.05] text-zinc-300 hover:bg-white/[0.12] hover:text-white',
          )}
        >
          <IslandWaveBars active={audioPlaying} muted={audioMuted} size="sm" />
          {audioPlaying ? (
            <Pause className="size-3 shrink-0" />
          ) : (
            <Play className="size-3 shrink-0 fill-current" />
          )}
        </button>

        {/* Window Resize (340x84 <-> 340x180) + Focus Main Window */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpand}
            data-testid="pip-resize-toggle-btn"
            aria-label={expanded ? 'Thu gọn cửa sổ nổi' : 'Mở rộng cửa sổ nổi'}
            title={expanded ? 'Thu gọn (340×84)' : 'Mở rộng điều khiển (340×180)'}
            className="flex size-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-zinc-300 transition-colors hover:bg-white/[0.14] hover:text-white cursor-pointer"
          >
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          <button
            type="button"
            onClick={onFocusMainWindow}
            data-testid="pip-focus-main-btn"
            aria-label="Quay lại cửa sổ Orbit"
            title="Quay lại cửa sổ Orbit"
            className="flex size-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-zinc-300 transition-colors hover:bg-white/[0.14] hover:text-white cursor-pointer"
          >
            <ArrowUpRight className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Expanded Section (340x180): Pomodoro Phase/Reset + Audio Channel & Volume */}
      {expanded && (
        <div className="mt-2 space-y-1.5 animate-island-content">
          {/* Pomodoro Phase & Reset Row */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2 py-1.5">
            <div
              role="group"
              aria-label="Chuyển Focus hoặc Break"
              className="inline-flex items-center rounded-md border border-white/10 bg-black/40 p-0.5"
            >
              <button
                type="button"
                onClick={() => onSwitchPomodoroPhase('focus')}
                className={cn(
                  'rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                  pomoPhase === 'focus'
                    ? 'bg-white/18 text-white'
                    : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                Focus
              </button>
              <button
                type="button"
                onClick={() => onSwitchPomodoroPhase('break')}
                className={cn(
                  'rounded px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                  pomoPhase === 'break'
                    ? 'bg-sky-500/30 text-sky-200'
                    : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                Break
              </button>
            </div>

            <button
              type="button"
              onClick={onResetPomodoro}
              data-testid="pip-pomo-reset-btn"
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.15] hover:text-white cursor-pointer"
            >
              <RotateCcw className="size-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Focus Audio Channel & Volume Row */}
          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2 py-1.5">
            <button
              type="button"
              onClick={() => onCycleChannel(-1)}
              aria-label="Kênh trước"
              className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.07] text-zinc-300 hover:bg-white/[0.16] hover:text-white cursor-pointer"
            >
              <SkipBack className="size-3" />
            </button>
            <button
              type="button"
              onClick={() => onCycleChannel(1)}
              aria-label="Kênh kế tiếp"
              className="flex size-6 shrink-0 items-center justify-center rounded-md bg-white/[0.07] text-zinc-300 hover:bg-white/[0.16] hover:text-white cursor-pointer"
            >
              <SkipForward className="size-3" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={audioMuted ? 'Bỏ tắt tiếng' : 'Tắt tiếng'}
              className="flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              {audioMuted ? (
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
              value={audioMuted ? 0 : audioVolume}
              onChange={(e) => onSetVolume(Number(e.target.value))}
              aria-label="Âm lượng Focus Audio"
              data-testid="pip-audio-volume"
              className="h-1.5 w-full min-w-0 cursor-pointer accent-[var(--island-accent-1)]"
            />

            <span className="w-7 shrink-0 text-right font-mono text-[10px] tabular-nums text-zinc-400">
              {audioMuted ? '0%' : `${Math.round(audioVolume * 100)}%`}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Micro Status Bar (Live Alert > Upcoming Calendar Event > Audio Label) */}
      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-1 text-[10px]">
        {activeAlert ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {renderAlertLeadingIcon(activeAlert)}
            <span className="truncate font-medium text-white">
              {activeAlert.title}
              {activeAlert.subtitle ? ` — ${activeAlert.subtitle}` : ''}
            </span>
          </div>
        ) : upcomingEvent ? (
          <button
            type="button"
            onClick={onOpenCalendarInMainWindow}
            className="flex items-center justify-between gap-2 min-w-0 flex-1 text-left hover:text-white transition-colors cursor-pointer"
            title={`Mở Lịch: ${upcomingEvent.title}`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <CalendarDays
                className="size-3 shrink-0"
                style={{ color: CALENDAR_COLOR_META[upcomingEvent.color].barColor }}
              />
              <span className="truncate font-medium text-zinc-200">{upcomingEvent.title}</span>
            </span>
            <span
              className="shrink-0 font-mono text-[9.5px] font-semibold tabular-nums"
              style={{ color: 'var(--island-accent-1)' }}
            >
              {upcomingEvent.startTimeLabel} • {formatUpcomingCountdown(upcomingEvent.minutesUntil)}
            </span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 min-w-0 flex-1 text-zinc-400">
            <span className="flex items-center gap-1.5 min-w-0">
              {audioSourceMode === 'youtube' ? (
                <Radio className="size-3 shrink-0 text-zinc-400" />
              ) : (
                <Headphones className="size-3 shrink-0 text-zinc-400" />
              )}
              <span className="truncate">{audioLabel}</span>
            </span>
            <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-zinc-500">
              {clockLabel}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}
