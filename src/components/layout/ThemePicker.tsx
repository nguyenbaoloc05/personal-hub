import * as React from 'react'
import { Check, ChevronDown, Palette, X } from 'lucide-react'
import { THEME_OPTIONS, type ThemeOptionMeta } from './ThemeProvider'
import type { ThemeMode } from '@/db/types'
import { cn } from '@/lib/utils'

interface ThemePickerGridProps {
  value: ThemeMode
  onSelect: (theme: ThemeMode) => void
  columns?: 2 | 3
  compact?: boolean
  testIdPrefix?: string
}

export function ThemePickerGrid({
  value,
  onSelect,
  columns = 3,
  compact = false,
  testIdPrefix = 'theme-card',
}: ThemePickerGridProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Chọn giao diện"
      className={cn(
        'grid gap-2.5',
        columns === 3
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2',
      )}
    >
      {THEME_OPTIONS.map((opt) => (
        <ThemeCardOption
          key={opt.id}
          opt={opt}
          active={value === opt.id}
          compact={compact}
          testId={`${testIdPrefix}-${opt.id}`}
          onClick={() => onSelect(opt.id)}
        />
      ))}
    </div>
  )
}

interface ThemeCardOptionProps {
  opt: ThemeOptionMeta
  active: boolean
  compact?: boolean
  testId: string
  onClick: () => void
}

function ThemeCardOption({ opt, active, compact, testId, onClick }: ThemeCardOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        'group relative flex flex-col items-start text-left border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        opt.isSoftRadius ? 'rounded-2xl' : 'rounded-xl',
        compact ? 'gap-2 p-3' : 'gap-2.5 p-3.5',
        active
          ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/40 shadow-xs'
          : 'border-border bg-background/60 hover:border-foreground/30 hover:bg-accent/40',
      )}
    >
      {/* Top Row: Mini Theme Preview Strip + 3 Color Swatches */}
      <div className="flex w-full items-center justify-between gap-2">
        {/* 3 Color Swatch Dots */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {opt.swatches.map((hex, idx) => (
            <span
              key={idx}
              className={cn(
                'rounded-full border shadow-2xs transition-transform group-hover:scale-105',
                compact ? 'size-3.5' : 'size-4',
                idx === 0 ? 'border-foreground/25' : 'border-black/15 dark:border-white/20',
              )}
              style={{ backgroundColor: hex }}
              title={
                idx === 0
                  ? `Nền: ${hex}`
                  : idx === 1
                    ? `Accent chính: ${hex}`
                    : `Accent phụ: ${hex}`
              }
            />
          ))}
        </div>

        {/* Mode Pill + Active Check */}
        <div className="flex items-center gap-1.5">
          <span className="rounded-full border border-border/80 bg-muted/80 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            {opt.isDark ? 'Dark' : 'Light'}
          </span>
          {active && (
            <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-2.5 stroke-[3]" />
            </span>
          )}
        </div>
      </div>

      {/* Mini Surface Preview Bar (Sidebar + Page + Dual-Accent Gradient) */}
      <div
        aria-hidden="true"
        className={cn(
          'flex h-2 w-full overflow-hidden border border-black/10 dark:border-white/10',
          opt.isSoftRadius ? 'rounded-full' : 'rounded-md',
        )}
      >
        <span className="w-[24%] h-full" style={{ backgroundColor: opt.sidebarHex }} />
        <span className="w-[46%] h-full" style={{ backgroundColor: opt.swatches[0] }} />
        <span
          className="w-[30%] h-full"
          style={{
            backgroundImage: `linear-gradient(90deg, ${opt.swatches[1]}, ${opt.swatches[2]})`,
          }}
        />
      </div>

      {/* Name + Tag + Short Description */}
      <div className="w-full space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'text-xs font-semibold text-foreground leading-snug',
              opt.isSerifHeading && 'font-serif text-[13px]',
            )}
            style={
              opt.isSerifHeading
                ? { fontFamily: 'var(--font-serif-stack)' }
                : undefined
            }
          >
            {opt.label}
          </span>
          <span className="truncate font-mono text-[9px] text-muted-foreground">
            {opt.vibeTag}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
          {opt.description}
        </p>
      </div>
    </button>
  )
}

interface ThemePickerPopoverProps {
  value: ThemeMode
  onSelect: (theme: ThemeMode) => void
  align?: 'left' | 'right' | 'sidebar-up'
  variant?: 'header' | 'sidebar' | 'sidebar-collapsed' | 'mobile' | 'auth'
  testId?: string
}

export function ThemePickerPopover({
  value,
  onSelect,
  align = 'right',
  variant = 'header',
  testId = 'theme-picker-trigger',
}: ThemePickerPopoverProps) {
  const [open, setOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const activeMeta = THEME_OPTIONS.find((t) => t.id === value) ?? THEME_OPTIONS[0]

  React.useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const swatchDots = (
    <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden="true">
      {activeMeta.swatches.map((hex, idx) => (
        <span
          key={idx}
          className="size-2.5 rounded-full border border-background ring-1 ring-foreground/15"
          style={{ backgroundColor: hex }}
        />
      ))}
    </span>
  )

  return (
    <div ref={containerRef} className="relative">
      {variant === 'sidebar-collapsed' ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-testid={testId}
          aria-expanded={open}
          aria-label={`Chọn giao diện (hiện tại: ${activeMeta.label})`}
          title={`Theme: ${activeMeta.label}`}
          className="flex size-8 items-center justify-center rounded-lg hover:bg-accent transition-colors cursor-pointer"
        >
          <span
            className="size-4 rounded-full border border-foreground/20"
            style={{
              backgroundImage: `linear-gradient(135deg, ${activeMeta.swatches[1]}, ${activeMeta.swatches[2]})`,
            }}
          />
        </button>
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-testid={testId}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/90 bg-background/70 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-ring/50 hover:bg-accent/50 cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            {swatchDots}
            <span className="truncate text-[11px]">{activeMeta.label}</span>
          </span>
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      ) : variant === 'mobile' ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-testid={testId}
          aria-expanded={open}
          aria-label={`Chọn giao diện (hiện tại: ${activeMeta.label})`}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card/85 px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
        >
          {swatchDots}
          <span className="font-mono text-[10px]">{activeMeta.shortLabel}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          data-testid={testId}
          aria-expanded={open}
          aria-label={`Chọn giao diện (hiện tại: ${activeMeta.label})`}
          className={cn(
            'inline-flex items-center gap-2 rounded-lg border border-border bg-card/90 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-2xs backdrop-blur-md transition-colors hover:border-ring/60 hover:bg-accent/60 cursor-pointer',
            variant === 'auth' && 'px-3 py-1.5',
          )}
        >
          {swatchDots}
          <span className="truncate max-w-[120px]">{activeMeta.label}</span>
          <ChevronDown
            className={cn(
              'size-3.5 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      )}

      {open && (
        <div
          data-testid="theme-picker-panel"
          className={cn(
            'z-50 rounded-xl border border-border bg-card/95 p-3.5 text-card-foreground shadow-2xl backdrop-blur-xl animate-popover-in',
            variant === 'mobile'
              ? 'fixed inset-x-3 top-14 max-h-[80dvh] overflow-y-auto'
              : align === 'sidebar-up'
                ? 'fixed left-3 bottom-16 w-[min(calc(100vw-1.5rem),540px)] max-h-[80dvh] overflow-y-auto md:absolute md:bottom-full md:left-0 md:mb-2'
                : align === 'left'
                  ? 'fixed inset-x-3 top-14 max-h-[80dvh] overflow-y-auto sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[540px]'
                  : 'fixed inset-x-3 top-14 max-h-[80dvh] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[540px]',
          )}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Palette className="size-4 text-primary shrink-0" />
              <div className="min-w-0">
                <div className="font-heading text-sm font-semibold leading-none text-foreground">
                  Chọn giao diện (6 Themes)
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Bấm thử đổi màu tức thì — tự động đồng bộ theo tài khoản của bạn.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Đóng bảng chọn giao diện"
              className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              <X className="size-4" />
            </button>
          </div>

          <ThemePickerGrid
            value={value}
            onSelect={onSelect}
            columns={2}
            compact
            testIdPrefix="theme-option"
          />
        </div>
      )}
    </div>
  )
}
