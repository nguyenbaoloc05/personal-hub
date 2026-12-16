import * as React from 'react'
import {
  ExternalLink,
  Lock,
  Plus,
  SlidersHorizontal,
  Terminal,
  Unlock,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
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
  const activeShortcutCount = Math.min(9, workLinks.length)

  return (
    <Card>
      <CardHeader className="pb-4 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Terminal className="size-4 text-muted-foreground" />
          <CardTitle>Quick Launch Dock</CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground tabular-nums">
            <kbd className="rounded border border-border bg-muted/70 px-1.5 py-0.5">Alt+1</kbd>–
            <kbd className="rounded border border-border bg-muted/70 px-1.5 py-0.5">
              Alt+{Math.max(1, activeShortcutCount)}
            </kbd>
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setEditOpen(true)}
            data-testid="dock-customize-btn"
            className="h-7 gap-1.5 px-2.5 font-mono text-[11px] text-muted-foreground hover:text-foreground"
          >
            <SlidersHorizontal className="size-3" />
            <span>Customize / + Add Link</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* WORK ZONE — flat surface tiles, no card-in-card */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Work Zone
            </span>
            <span className="font-mono text-[10px] text-muted-foreground/80 tabular-nums">
              {activeShortcutCount > 0 ? `Alt+1..Alt+${activeShortcutCount}` : '0 links'}
            </span>
          </div>

          {workLinks.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {workLinks.map((item, idx) => {
                const shortcut = idx < 9 ? `Alt+${idx + 1}` : null
                return (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-3 rounded-lg border border-transparent bg-muted/40 px-3 py-2.5 transition-all hover:border-border hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/90 border border-border/70">
                        <SiteFavicon url={item.url} id={item.id} name={item.name} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {item.name}
                          </span>
                          <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.subtitle || item.url.replace(/^https?:\/\//, '')}
                        </p>
                      </div>
                    </div>
                    {shortcut && (
                      <kbd className="shrink-0 rounded-md border border-border/80 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums group-hover:text-foreground">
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
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-muted/35 py-4 text-xs text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors cursor-pointer"
            >
              <Plus className="size-3.5" />
              Chưa có link Work — bấm để thêm
            </button>
          )}
        </div>

        <Separator className="bg-border/70" />

        {/* BREAK ZONE — sleek hairline-separated zone, zero outer box nesting */}
        <div
          data-testid="break-zone"
          data-locked={isBreakLocked ? 'true' : 'false'}
          className="space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Break Zone
            </span>

            {isBreakLocked ? (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1.5 border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-600 dark:text-amber-300"
              >
                <Lock className="size-3" />
                Locked during Focus
              </Badge>
            ) : (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1.5 border-primary/35 bg-primary/10 font-mono text-[10px] text-primary"
              >
                <Unlock className="size-3" />
                {pomodoroPhase === 'break' ? 'Break Open' : 'Unlocked'}
              </Badge>
            )}
          </div>

          {breakLinks.length > 0 ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {breakLinks.map((item) => {
                if (isBreakLocked) {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled
                      aria-disabled="true"
                      data-testid={`break-link-${item.id}`}
                      title="Đang trong phiên Pomodoro Focus — Break Zone tự mở khóa khi chuyển sang Break hoặc dừng timer"
                      className="flex items-center justify-between gap-3 rounded-lg bg-muted/25 px-3 py-2.5 text-left opacity-45 grayscale-[45%] blur-[0.4px] cursor-not-allowed select-none"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <SiteFavicon url={item.url} id={item.id} name={item.name} muted />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-muted-foreground">
                            {item.name}
                          </div>
                          <p className="truncate font-mono text-[10px] text-amber-600/90 dark:text-amber-400/90">
                            Locked during Focus
                          </p>
                        </div>
                      </div>
                      <Lock className="size-3.5 shrink-0 text-amber-500/80" />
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
                    className="group flex items-center justify-between gap-3 rounded-lg border border-transparent bg-muted/40 px-3 py-2.5 transition-all hover:border-border hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/90 border border-border/70">
                        <SiteFavicon url={item.url} id={item.id} name={item.name} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">
                            {item.name}
                          </span>
                          <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {item.subtitle || item.url.replace(/^https?:\/\//, '')}
                        </p>
                      </div>
                    </div>
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground/70 group-hover:text-foreground" />
                  </a>
                )
              })}
            </div>
          ) : (
            <p className="py-2 text-center text-xs text-muted-foreground">
              Chưa có link Break Zone.
            </p>
          )}
        </div>
      </CardContent>

      <LaunchLinksDialog open={editOpen} onOpenChange={setEditOpen} />
    </Card>
  )
}
