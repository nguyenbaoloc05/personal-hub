import { cn } from '@/lib/utils'

interface MiniWaveVisualizerProps {
  active: boolean
  size?: 'sm' | 'md'
  className?: string
}

const BAR_DELAYS = ['0ms', '180ms', '340ms', '120ms']
const IDLE_HEIGHTS = ['h-1.5', 'h-2.5', 'h-2', 'h-1.5']

export function MiniWaveVisualizer({
  active,
  size = 'sm',
  className,
}: MiniWaveVisualizerProps) {
  const heightCls = size === 'md' ? 'h-4' : 'h-3.5'
  const barWidth = size === 'md' ? 'w-[3px]' : 'w-[2.5px]'

  return (
    <span
      aria-hidden="true"
      data-playing={active ? 'true' : 'false'}
      className={cn('inline-flex items-end gap-[2px] shrink-0', heightCls, className)}
    >
      {BAR_DELAYS.map((delay, idx) => (
        <span
          key={idx}
          style={active ? { animationDelay: delay } : undefined}
          className={cn(
            'rounded-full transition-all duration-200',
            barWidth,
            active
              ? 'h-full focus-wave-bar'
              : cn(IDLE_HEIGHTS[idx], 'bg-muted-foreground/45'),
          )}
        />
      ))}
    </span>
  )
}
