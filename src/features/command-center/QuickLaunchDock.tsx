import * as React from 'react'
import {
  Compass,
  Lock,
  Plus,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LaunchLinksDialog } from './LaunchLinksDialog'
import { SiteFavicon } from './SiteFavicon'
import { useData } from '@/store/DataContext'
import type { PomodoroPhase, PomodoroStatus } from '@/db/types'

interface QuickLaunchDockProps {
  pomodoroStatus: PomodoroStatus
  pomodoroPhase: PomodoroPhase
}

export function QuickLaunchDock({ pomodoroStatus, pomodoroPhase }: QuickLaunchDockProps) {
  const { settings } = useData()
  const [editOpen, setEditOpen] = React.useState(false)

  const isBreakLocked = pomodoroStatus === 'running' && pomodoroPhase === 'focus'
  const workLinks = settings.workLinks
  const breakLinks = settings.breakLinks

  return (
    <Card>
      <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="size-4 text-primary shrink-0" />
          <CardTitle>Truy cập nhanh</CardTitle>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setEditOpen(true)}
          data-testid="dock-customize-btn"
          className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
        >
          <SlidersHorizontal className="size-3" />
          <span>Tùy chỉnh</span>
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Work Zone — Compact 4-Column Tiles */}
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-muted-foreground">Làm việc</div>

          {workLinks.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {workLinks.map((item, idx) => {
                const shortcut = idx < 9 ? `Alt+${idx + 1}` : null
                const tooltip = item.subtitle ? `${item.name} — ${item.subtitle}\n${item.url}` : `${item.name}\n${item.url}`
                return (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={tooltip}
                    className="group relative flex min-h-[44px] md:min-h-0 items-center gap-2 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/35 px-2.5 py-2 md:px-2 md:py-1.5 transition-all duration-150 hover:border-foreground/20 dark:hover:border-white/18 hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/75 dark:border-white/[0.08] bg-background/90 shadow-2xs transition-transform duration-150 group-hover:scale-[1.04]">
                      <SiteFavicon url={item.url} id={item.id} name={item.name} />
                    </div>
                    <span className="min-w-0 flex-1 truncate text-xs md:text-[11.5px] font-medium leading-tight tracking-[-0.01em] text-foreground">
                      {item.name}
                    </span>
                    {shortcut && (
                      <kbd className="hidden md:inline-flex pointer-events-none absolute right-1.5 top-1 rounded bg-background/90 px-1 py-0.2 font-mono text-[9px] text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-75">
                        {shortcut}
                      </kbd>
                    )}
                  </a>
                )
              })}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-3 text-xs text-muted-foreground transition-all duration-150 hover:border-foreground/20 hover:bg-accent/40 hover:text-foreground cursor-pointer"
            >
              <Plus className="size-3.5" />
              Thêm liên kết làm việc
            </button>
          )}
        </div>

        {/* Soft divider */}
        <div className="border-t border-slate-200/60 dark:border-white/[0.05]" />

        {/* Break Zone — Compact 4-Column Tiles */}
        <div
          data-testid="break-zone"
          data-locked={isBreakLocked ? 'true' : 'false'}
          className="space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">Giải lao</span>

            {isBreakLocked ? (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1 border-amber-500/40 bg-amber-500/10 px-2 py-0 text-[10px] font-medium text-amber-600 dark:text-amber-300"
              >
                <Lock className="size-2.5" />
                Khóa khi Focus
              </Badge>
            ) : (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1 border-primary/35 bg-primary/10 px-2 py-0 text-[10px] font-medium text-primary"
              >
                <Unlock className="size-2.5" />
                {pomodoroPhase === 'break' ? 'Giờ nghỉ' : 'Đang mở'}
              </Badge>
            )}
          </div>

          {breakLinks.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {breakLinks.map((item) => {
                const tooltip = item.subtitle ? `${item.name} — ${item.subtitle}\n${item.url}` : `${item.name}\n${item.url}`
                if (isBreakLocked) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled
                      aria-disabled="true"
                      data-testid={`break-link-${item.id}`}
                      title="Đang trong phiên Pomodoro Focus — tự mở khóa khi chuyển sang giờ nghỉ hoặc dừng timer"
                      className="flex min-h-[44px] md:min-h-0 items-center gap-2 rounded-xl border border-transparent bg-muted/25 px-2.5 py-2 md:px-2 md:py-1.5 text-left opacity-45 grayscale-[45%] cursor-not-allowed select-none"
                    >
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <SiteFavicon url={item.url} id={item.id} name={item.name} muted />
                      </div>
                      <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium leading-tight tracking-[-0.01em] text-muted-foreground">
                        {item.name}
                      </span>
                      <Lock className="size-3 shrink-0 text-amber-500/80" />
                    </button>
                  )
                }

                return (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`break-link-${item.id}`}
                    title={tooltip}
                    className="group flex min-h-[44px] md:min-h-0 items-center gap-2 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/35 px-2.5 py-2 md:px-2 md:py-1.5 transition-all duration-150 hover:border-foreground/20 dark:hover:border-white/18 hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200/75 dark:border-white/[0.08] bg-background/90 shadow-2xs transition-transform duration-150 group-hover:scale-[1.04]">
                      <SiteFavicon url={item.url} id={item.id} name={item.name} />
                    </div>
                    <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium leading-tight tracking-[-0.01em] text-foreground">
                      {item.name}
                    </span>
                  </a>
                )
              })}
            </div>
          ) : (
            <p className="py-1.5 text-center text-xs text-muted-foreground">
              Chưa có liên kết giải lao.
            </p>
          )}
        </div>
      </CardContent>

      <LaunchLinksDialog open={editOpen} onOpenChange={setEditOpen} />
    </Card>
  )
}
