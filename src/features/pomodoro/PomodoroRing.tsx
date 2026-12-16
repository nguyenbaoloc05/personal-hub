import * as React from 'react'
import { formatClock } from '@/lib/date'
import type { PomodoroPhase, PomodoroStatus } from '@/db/types'
import { cn } from '@/lib/utils'

interface PomodoroRingProps {
  remainingMs: number
  progressRatio: number
  phase: PomodoroPhase
  status: PomodoroStatus
  subtitle?: string | null
  size?: 'sm' | 'md' | 'lg'
}

const RING_DIMENSIONS = {
  sm: { box: 204, center: 102, radius: 90, stroke: 5.5, timeClass: 'text-4xl' },
  md: { box: 256, center: 128, radius: 114, stroke: 6, timeClass: 'text-5xl sm:text-[3.5rem]' },
  lg: { box: 312, center: 156, radius: 140, stroke: 6, timeClass: 'text-6xl sm:text-7xl' },
} as const

export function PomodoroRing({
  remainingMs,
  progressRatio,
  phase,
  status,
  subtitle,
  size = 'md',
}: PomodoroRingProps) {
  const uid = React.useId().replace(/:/g, '')
  const gradientId = `pomodoro-grad-${uid}`

  const dim = RING_DIMENSIONS[size]
  const circumference = 2 * Math.PI * dim.radius
  const clampedRatio = Math.min(1, Math.max(0, progressRatio))
  const strokeDashoffset = circumference * (1 - clampedRatio)
  const isRunning = status === 'running'

  return (
    <div
      className="relative flex items-center justify-center select-none"
      style={{ width: dim.box, height: dim.box }}
    >
      <svg
        width={dim.box}
        height={dim.box}
        viewBox={`0 0 ${dim.box} ${dim.box}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              stopColor={phase === 'focus' ? 'var(--accent-primary)' : 'var(--accent-secondary)'}
            />
            <stop
              offset="100%"
              stopColor={phase === 'focus' ? 'var(--accent-secondary)' : 'var(--accent-primary)'}
            />
          </linearGradient>
        </defs>

        {/* Subtle outer hairline */}
        <circle
          cx={dim.center}
          cy={dim.center}
          r={dim.radius + 7}
          stroke="currentColor"
          strokeWidth="1"
          fill="none"
          className="text-border/60"
        />

        {/* Track */}
        <circle
          cx={dim.center}
          cy={dim.center}
          r={dim.radius}
          stroke="currentColor"
          strokeWidth={dim.stroke}
          fill="none"
          className="text-muted/80"
        />

        {/* Dual-Accent Gradient Progress Arc */}
        <circle
          cx={dim.center}
          cy={dim.center}
          r={dim.radius}
          stroke={`url(#${gradientId})`}
          strokeWidth={dim.stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={
            isRunning
              ? {
                  filter:
                    'drop-shadow(0 0 8px color-mix(in srgb, var(--accent-primary) 42%, transparent))',
                }
              : undefined
          }
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span
          className={cn(
            'font-mono text-[10px] font-semibold uppercase tracking-[0.18em]',
            phase === 'break'
              ? 'text-[var(--accent-secondary)]'
              : isRunning
                ? 'text-primary'
                : 'text-muted-foreground',
          )}
        >
          {status === 'running'
            ? phase === 'focus'
              ? 'Focusing'
              : 'Break'
            : status === 'paused'
              ? 'Paused'
              : phase === 'focus'
                ? 'Ready'
                : 'Break Ready'}
        </span>
        <span
          className={cn(
            'mt-1.5 font-mono font-semibold tracking-tight tabular-nums leading-none text-foreground',
            dim.timeClass,
          )}
        >
          {formatClock(remainingMs)}
        </span>
        {subtitle && (
          <span className="mt-2.5 max-w-[75%] truncate text-xs text-muted-foreground">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  )
}
