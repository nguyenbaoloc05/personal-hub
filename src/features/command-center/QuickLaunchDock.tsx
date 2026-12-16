import {
  BookOpen,
  Bot,
  ExternalLink,
  Lock,
  Mail,
  PlayCircle,
  Sparkles,
  Terminal,
  Unlock,
  Users,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BREAK_LAUNCH_ITEMS, WORK_LAUNCH_ITEMS } from './launchConfig'
import type { PomodoroPhase, PomodoroStatus } from '@/db/types'
import { cn } from '@/lib/utils'

interface QuickLaunchDockProps {
  pomodoroStatus: PomodoroStatus
  pomodoroPhase: PomodoroPhase
}

const ITEM_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  blackboard: BookOpen,
  gmail: Mail,
  chatgpt: Bot,
  gemini: Sparkles,
  youtube: PlayCircle,
  facebook: Users,
}

export function QuickLaunchDock({ pomodoroStatus, pomodoroPhase }: QuickLaunchDockProps) {
  const isBreakLocked = pomodoroStatus === 'running' && pomodoroPhase === 'focus'

  return (
    <Card>
      <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Terminal className="size-4 text-muted-foreground" />
          <CardTitle className="text-sm">Quick Launch Dock</CardTitle>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">
          Work: <kbd className="rounded border border-border bg-muted px-1 py-0.5">Alt+1</kbd>–
          <kbd className="rounded border border-border bg-muted px-1 py-0.5">Alt+4</kbd>
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* WORK ZONE */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              WORK ZONE // ALWAYS READY
            </span>
            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
              4 SHORTCUTS
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {WORK_LAUNCH_ITEMS.map((item) => {
              const Icon = ITEM_ICONS[item.id] ?? ExternalLink
              return (
                <a
                  key={item.id}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-background/60 p-3 transition-all hover:border-foreground/30 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                        item.accent,
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{item.name}</span>
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                    </div>
                  </div>
                  {item.shortcut && (
                    <kbd className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground group-hover:text-foreground">
                      {item.shortcut}
                    </kbd>
                  )}
                </a>
              )
            })}
          </div>
        </div>

        {/* BREAK ZONE */}
        <div
          data-testid="break-zone"
          data-locked={isBreakLocked ? 'true' : 'false'}
          className={cn(
            'rounded-xl border p-3.5 transition-all',
            isBreakLocked
              ? 'border-amber-500/35 bg-amber-500/[0.04]'
              : 'border-border/80 bg-muted/20',
          )}
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              BREAK ZONE // DISTRACTION SHIELD
            </span>

            {isBreakLocked ? (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1.5 border-amber-500/45 bg-amber-500/15 font-mono text-[11px] text-amber-600 dark:text-amber-300"
              >
                <Lock className="size-3" />
                Locked during Focus
              </Badge>
            ) : (
              <Badge
                variant="outline"
                data-testid="break-zone-status"
                className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-600 dark:text-emerald-400"
              >
                <Unlock className="size-3" />
                {pomodoroPhase === 'break' ? 'Break Open' : 'Unlocked'}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {BREAK_LAUNCH_ITEMS.map((item) => {
              const Icon = ITEM_ICONS[item.id] ?? ExternalLink
              if (isBreakLocked) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid={`break-link-${item.id}`}
                    title="Đang trong phiên Pomodoro Focus — Break Zone tự mở khóa khi chuyển sang Break hoặc dừng timer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/40 p-3 text-left opacity-45 grayscale-[35%] blur-[0.4px] cursor-not-allowed select-none"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-muted-foreground">
                          {item.name}
                        </div>
                        <p className="truncate font-mono text-[11px] text-amber-600/90 dark:text-amber-400/90">
                          Locked during Focus
                        </p>
                      </div>
                    </div>
                    <Lock className="size-4 shrink-0 text-amber-500/80" />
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
                  className="group flex items-center justify-between gap-3 rounded-lg border border-border bg-background/80 p-3 transition-all hover:border-foreground/30 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                        item.accent,
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{item.name}</span>
                        <ExternalLink className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{item.subtitle}</p>
                    </div>
                  </div>
                  <ExternalLink className="size-3.5 shrink-0 text-muted-foreground group-hover:text-foreground" />
                </a>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
