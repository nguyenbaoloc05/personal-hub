import * as React from 'react'
import {
  CheckSquare,
  Cpu,
  Timer,
  GraduationCap,
  Settings,
  Search,
  Sun,
  Moon,
  Play,
  Pause,
  Maximize2,
  LogOut,
  Terminal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from './ThemeProvider'
import type { NavTab } from '@/db/types'
import { formatClock } from '@/lib/date'
import { cn } from '@/lib/utils'

export interface MiniTimerInfo {
  visible: boolean
  status: 'running' | 'paused'
  phase: 'focus' | 'break'
  remainingMs: number
  taskTitle: string | null
  onTogglePause: () => void
  onOpenPomodoro: () => void
  onOpenFocusMode: () => void
}

interface AppShellProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  onOpenQuickCapture: () => void
  onToggleTheme: () => void
  onSignOut: () => void
  username: string | null
  todayCount: number
  inboxCount: number
  miniTimer?: MiniTimerInfo
  children: React.ReactNode
}

const NAV_ITEMS: Array<{
  id: NavTab
  label: string
  shortLabel: string
  icon: React.ComponentType<{ className?: string }>
  shortcut: string
}> = [
  { id: 'dashboard', label: 'Command Center', shortLabel: 'HUD', icon: Terminal, shortcut: '1' },
  { id: 'todo', label: 'Nhiệm vụ', shortLabel: 'Tasks', icon: CheckSquare, shortcut: '2' },
  { id: 'pomodoro', label: 'Pomodoro', shortLabel: 'Focus', icon: Timer, shortcut: '3' },
  { id: 'study', label: 'Study Tracker', shortLabel: 'Study', icon: GraduationCap, shortcut: '4' },
  { id: 'ai', label: 'AI Workbench', shortLabel: 'AI', icon: Cpu, shortcut: '5' },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, shortcut: '6' },
]

export function AppShell({
  activeTab,
  onTabChange,
  onOpenQuickCapture,
  onToggleTheme,
  onSignOut,
  username,
  todayCount,
  inboxCount,
  miniTimer,
  children,
}: AppShellProps) {
  const { theme } = useTheme()

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-border bg-card/50 backdrop-blur-xs">
        <div className="flex h-14 items-center justify-between px-4 border-b border-border/70">
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Terminal className="size-4" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">Personal Hub</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Command Center
              </div>
            </div>
          </button>
        </div>

        {/* Quick Capture trigger */}
        <div className="p-3">
          <button
            type="button"
            onClick={onOpenQuickCapture}
            className="flex w-full items-center justify-between rounded-lg border border-input bg-background/80 px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-ring/50 hover:text-foreground cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Search className="size-3.5" />
              Quick Capture...
            </span>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              Ctrl K
            </kbd>
          </button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 space-y-1 px-3 py-1" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            const badgeValue =
              item.id === 'todo' && todayCount > 0 ? todayCount : null
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {badgeValue !== null ? (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {badgeValue}
                  </span>
                ) : (
                  <span className="text-[11px] text-muted-foreground/60 font-mono">
                    {item.shortcut}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Mini Timer in Sidebar when Pomodoro runs in background */}
        {miniTimer?.visible && activeTab !== 'pomodoro' && (
          <div className="mx-3 mb-3 rounded-lg border border-border bg-background/90 p-3 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={miniTimer.onOpenPomodoro}
                className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
              >
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    miniTimer.status === 'running'
                      ? miniTimer.phase === 'focus'
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-sky-500 animate-pulse'
                      : 'bg-amber-500',
                  )}
                />
                <span className="font-mono text-sm font-semibold tabular-nums">
                  {formatClock(miniTimer.remainingMs)}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {miniTimer.phase === 'focus' ? 'Tập trung' : 'Nghỉ'}
                </span>
              </button>
              <div className="flex items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={miniTimer.onTogglePause}
                  aria-label={miniTimer.status === 'running' ? 'Tạm dừng' : 'Tiếp tục'}
                  className="size-7"
                >
                  {miniTimer.status === 'running' ? (
                    <Pause className="size-3.5" />
                  ) : (
                    <Play className="size-3.5" />
                  )}
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  onClick={miniTimer.onOpenFocusMode}
                  aria-label="Mở Focus Mode"
                  className="size-7"
                >
                  <Maximize2 className="size-3.5" />
                </Button>
              </div>
            </div>
            {miniTimer.taskTitle && (
              <p className="mt-1.5 truncate text-xs text-muted-foreground">
                {miniTimer.taskTitle}
              </p>
            )}
          </div>
        )}

        {/* Sidebar Footer */}
        <div className="border-t border-border/70 p-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onTabChange('settings')}
            className="min-w-0 text-left cursor-pointer group"
            title="Cài đặt tài khoản"
          >
            <div className="truncate font-mono text-xs font-medium text-foreground group-hover:underline">
              @{username ?? 'user'}
            </div>
            <div className="truncate font-mono text-[10px] text-muted-foreground">
              {inboxCount > 0 ? `Inbox: ${inboxCount} • Cloud` : 'Supabase Sync'}
            </div>
          </button>
          <div className="flex items-center gap-0.5 shrink-0">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Chuyển sang Light mode' : 'Chuyển sang Dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onSignOut}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="text-muted-foreground hover:text-destructive"
            >
              <LogOut className="size-3.5" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between border-b border-border bg-background/90 px-3 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Terminal className="size-3.5" />
          </div>
          <span className="truncate text-sm font-semibold tracking-tight">Command Center</span>
        </button>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenQuickCapture}
            className="h-8 gap-1.5 px-2.5 text-xs"
            aria-label="Mở Quick Capture"
          >
            <Search className="size-3.5" />
            <span>Quick</span>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang Light mode' : 'Chuyển sang Dark mode'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 min-w-0">
        <div
          className={cn(
            'mx-auto w-full max-w-6xl px-4 py-5 md:px-7 md:py-6',
            miniTimer?.visible && activeTab !== 'pomodoro' ? 'pb-36 md:pb-8' : 'pb-24 md:pb-8',
          )}
        >
          {children}
        </div>
      </main>

      {/* Mobile Floating Mini-Timer */}
      {miniTimer?.visible && activeTab !== 'pomodoro' && (
        <div className="fixed bottom-16 left-3 right-3 z-30 flex items-center justify-between gap-2 rounded-xl border border-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur-md md:hidden">
          <button
            type="button"
            onClick={miniTimer.onOpenPomodoro}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                miniTimer.status === 'running' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500',
              )}
            />
            <span className="font-mono text-sm font-semibold tabular-nums">
              {formatClock(miniTimer.remainingMs)}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {miniTimer.taskTitle ?? (miniTimer.phase === 'focus' ? 'Phiên tập trung' : 'Nghỉ giải lao')}
            </span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={miniTimer.onTogglePause}
              aria-label={miniTimer.status === 'running' ? 'Tạm dừng' : 'Tiếp tục'}
            >
              {miniTimer.status === 'running' ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              onClick={miniTimer.onOpenFocusMode}
              aria-label="Mở Focus Mode"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed bottom-0 left-0 right-0 z-30 grid h-15 grid-cols-6 border-t border-border bg-background/95 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer px-0.5',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              <Icon className={cn('size-4', active && 'stroke-[2.25]')} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
              {item.id === 'todo' && todayCount > 0 && (
                <span className="absolute right-[12%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground tabular-nums">
                  {todayCount > 99 ? '99+' : todayCount}
                </span>
              )}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
