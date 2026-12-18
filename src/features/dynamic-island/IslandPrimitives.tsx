import * as React from 'react'
import { BellRing, CheckCircle2, Sparkles, Timer } from 'lucide-react'
import type { PomodoroPhase, PomodoroStatus } from '@/db/types'
import type { DynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { cn } from '@/lib/utils'

const WAVE_DELAYS = ['0ms', '160ms', '310ms', '90ms']
const WAVE_IDLE_HEIGHTS = ['h-1.5', 'h-2.5', 'h-2', 'h-1.5']

export function IslandWaveBars({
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

export function MiniProgressRing({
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

export function renderAlertLeadingIcon(alert: DynamicIslandAlert) {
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
