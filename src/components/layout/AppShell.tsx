import * as React from 'react'
import {
  Activity,
  CheckSquare,
  Columns2,
  Cpu,
  FileCode2,
  GraduationCap,
  LayoutGrid,
  LogOut,
  Maximize2,
  Palette,
  Pause,
  Play,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Timer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { THEME_OPTIONS, useTheme } from './ThemeProvider'
import { UserAvatar } from '@/features/auth/UserAvatar'
import type { LayoutMode, NavTab, ThemeMode } from '@/db/types'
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

export interface NavItemDef {
  id: NavTab
  label: string
  shortLabel: string
  icon: React.ComponentType<{ className?: string }>
  shortcut: string
}

export const COMMAND_CENTER_TABS: NavItemDef[] = [
  { id: 'dashboard', label: 'Command Center', shortLabel: 'HUD', icon: Terminal, shortcut: '1' },
  { id: 'todo', label: 'Nhiệm vụ', shortLabel: 'Tasks', icon: CheckSquare, shortcut: '2' },
  { id: 'pomodoro', label: 'Pomodoro', shortLabel: 'Focus', icon: Timer, shortcut: '3' },
  { id: 'study', label: 'Study Tracker', shortLabel: 'Study', icon: GraduationCap, shortcut: '4' },
  { id: 'ai', label: 'AI Workbench', shortLabel: 'AI', icon: Cpu, shortcut: '5' },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, shortcut: '6' },
]

export const CLEAN_MODE_TABS: NavItemDef[] = [
  { id: 'dashboard', label: 'Clean Focus', shortLabel: 'Focus', icon: Sparkles, shortcut: '1' },
  { id: 'study', label: 'Study Tracker', shortLabel: 'Study', icon: GraduationCap, shortcut: '2' },
  { id: 'telemetry', label: 'Telemetry', shortLabel: 'Streak', icon: Activity, shortcut: '3' },
  { id: 'ai', label: 'AI Workbench', shortLabel: 'AI', icon: Cpu, shortcut: '4' },
  { id: 'scratchpad', label: 'Scratchpad', shortLabel: 'Notes', icon: FileCode2, shortcut: '5' },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, shortcut: '6' },
]

export function getNavTabsForLayout(layoutMode: LayoutMode): NavItemDef[] {
  return layoutMode === 'clean' ? CLEAN_MODE_TABS : COMMAND_CENTER_TABS
}

interface AppShellProps {
  activeTab: NavTab
  layoutMode: LayoutMode
  onTabChange: (tab: NavTab) => void
  onLayoutModeChange: (mode: LayoutMode) => void
  onSelectTheme: (theme: ThemeMode) => void
  onOpenQuickCapture: () => void
  onOpenAvatarPicker: () => void
  onSignOut: () => void
  username: string | null
  avatarUrl: string | null
  todayCount: number
  inboxCount: number
  miniTimer?: MiniTimerInfo
  children: React.ReactNode
}

export function AppShell({
  activeTab,
  layoutMode,
  onTabChange,
  onLayoutModeChange,
  onSelectTheme,
  onOpenQuickCapture,
  onOpenAvatarPicker,
  onSignOut,
  username,
  avatarUrl,
  todayCount,
  inboxCount,
  miniTimer,
  children,
}: AppShellProps) {
  const { theme } = useTheme()
  const navItems = getNavTabsForLayout(layoutMode)
  const activeNavItem = navItems.find((i) => i.id === activeTab) ?? navItems[0]
  const activeThemeMeta = THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[1]

  const cycleThemeClick = () => {
    const idx = THEME_OPTIONS.findIndex((t) => t.id === theme)
    const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length] ?? THEME_OPTIONS[0]
    onSelectTheme(next.id)
  }

  const hideMiniTimer =
    activeTab === 'pomodoro' || (layoutMode === 'clean' && activeTab === 'dashboard')

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-border bg-card/60 backdrop-blur-xs">
        <div className="flex h-13 items-center justify-between px-4 border-b border-border/70">
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              {layoutMode === 'clean' ? (
                <Sparkles className="size-4" />
              ) : (
                <Terminal className="size-4" />
              )}
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight">Personal Hub</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {layoutMode === 'clean' ? 'Clean Mode' : 'Command Center'}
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
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            const showTodayBadge =
              ((layoutMode === 'command-center' && item.id === 'todo') ||
                (layoutMode === 'clean' && item.id === 'dashboard')) &&
              todayCount > 0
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
                {showTodayBadge ? (
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {todayCount}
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
        {miniTimer?.visible && !hideMiniTimer && (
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
            onClick={onOpenAvatarPicker}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            title="Đổi Avatar & hồ sơ"
          >
            <UserAvatar username={username} avatarUrl={avatarUrl} size="sm" />
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-medium text-foreground group-hover:underline">
                @{username ?? 'user'}
              </div>
              <div className="truncate font-mono text-[10px] text-muted-foreground">
                {inboxCount > 0 ? `Inbox: ${inboxCount} • Cloud` : 'Supabase Sync'}
              </div>
            </div>
          </button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onSignOut}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            className="text-muted-foreground hover:text-destructive shrink-0"
          >
            <LogOut className="size-3.5" />
          </Button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-border bg-background/90 px-3 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            {layoutMode === 'clean' ? (
              <Sparkles className="size-3.5" />
            ) : (
              <Terminal className="size-3.5" />
            )}
          </div>
          <span className="truncate text-sm font-semibold tracking-tight">
            {activeNavItem?.shortLabel ?? 'Hub'}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Mobile Layout Mode Toggle */}
          <button
            type="button"
            onClick={() =>
              onLayoutModeChange(layoutMode === 'clean' ? 'command-center' : 'clean')
            }
            data-testid="mobile-layout-toggle"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-input bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
            title="Chuyển Clean Mode / Command Center"
          >
            {layoutMode === 'clean' ? (
              <>
                <Columns2 className="size-3.5 text-emerald-500" />
                <span>Clean</span>
              </>
            ) : (
              <>
                <LayoutGrid className="size-3.5 text-sky-500" />
                <span>HUD</span>
              </>
            )}
          </button>

          {/* Mobile Theme Cycle Button */}
          <button
            type="button"
            onClick={cycleThemeClick}
            data-testid="mobile-theme-toggle"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
            aria-label={`Đổi giao diện (hiện tại: ${activeThemeMeta.label})`}
            title={`Theme: ${activeThemeMeta.label} (bấm để đổi)`}
          >
            <span
              className="size-2.5 rounded-full border border-foreground/30 shrink-0"
              style={{ backgroundColor: activeThemeMeta.swatches[2] }}
            />
            <span className="font-mono text-[10px]">{activeThemeMeta.shortLabel}</span>
          </button>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onOpenQuickCapture}
            aria-label="Mở Quick Capture"
          >
            <Search className="size-4" />
          </Button>

          <button
            type="button"
            onClick={onOpenAvatarPicker}
            data-testid="mobile-header-avatar-btn"
            aria-label="Đổi Avatar"
            title={`@${username ?? 'user'} — bấm để đổi Avatar`}
            className="rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <UserAvatar username={username} avatarUrl={avatarUrl} size="sm" />
          </button>
        </div>
      </header>

      {/* Main Column */}
      <div className="flex-1 md:pl-60 min-w-0 flex flex-col">
        {/* Desktop Top Header with Layout Mode & 3-Theme Switchers */}
        <header className="hidden md:flex sticky top-0 z-20 h-13 items-center justify-between gap-4 border-b border-border/80 bg-background/85 px-7 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="truncate text-sm font-semibold tracking-tight">
              {activeNavItem?.label ?? 'Personal Hub'}
            </span>
            <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
              {layoutMode === 'clean' ? 'CLEAN MODE' : 'COMMAND CENTER'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Layout Mode Switcher */}
            <div
              data-testid="layout-mode-switcher"
              role="group"
              aria-label="Chế độ bố cục"
              className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5"
            >
              <button
                type="button"
                onClick={() => onLayoutModeChange('clean')}
                data-testid="layout-btn-clean"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                  layoutMode === 'clean'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Columns2 className="size-3.5" />
                Clean Mode
              </button>
              <button
                type="button"
                onClick={() => onLayoutModeChange('command-center')}
                data-testid="layout-btn-command-center"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                  layoutMode === 'command-center'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="size-3.5" />
                Command Center
              </button>
            </div>

            {/* 3-Theme Switcher */}
            <div
              data-testid="theme-switcher"
              role="group"
              aria-label="Chọn giao diện"
              className="inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5"
            >
              <Palette className="mx-1.5 size-3.5 text-muted-foreground hidden lg:block" />
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectTheme(opt.id)}
                    data-testid={`theme-btn-${opt.id}`}
                    title={opt.label}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all cursor-pointer',
                      active
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span
                      className="size-2.5 rounded-full border border-foreground/25 shrink-0"
                      style={{ backgroundColor: opt.swatches[0] }}
                    />
                    <span className="hidden lg:inline">{opt.shortLabel}</span>
                  </button>
                )
              })}
            </div>

            {/* Header User Avatar + Username Trigger */}
            <button
              type="button"
              onClick={onOpenAvatarPicker}
              data-testid="header-avatar-btn"
              title="Bấm để đổi Avatar"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 py-1 pl-1 pr-2.5 text-xs font-medium transition-colors hover:border-ring/60 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <UserAvatar username={username} avatarUrl={avatarUrl} size="xs" />
              <span className="max-w-[110px] truncate font-mono text-[11px] text-foreground">
                @{username ?? 'user'}
              </span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <div
            className={cn(
              'mx-auto w-full px-4 py-5 md:px-7 md:py-6',
              layoutMode === 'clean' ? 'max-w-5xl' : 'max-w-6xl',
              miniTimer?.visible && !hideMiniTimer ? 'pb-36 md:pb-8' : 'pb-24 md:pb-8',
            )}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Mini-Timer */}
      {miniTimer?.visible && !hideMiniTimer && (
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
              {miniTimer.taskTitle ??
                (miniTimer.phase === 'focus' ? 'Phiên tập trung' : 'Nghỉ giải lao')}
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
        {navItems.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          const showBadge =
            ((layoutMode === 'command-center' && item.id === 'todo') ||
              (layoutMode === 'clean' && item.id === 'dashboard')) &&
            todayCount > 0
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
              {showBadge && (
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
