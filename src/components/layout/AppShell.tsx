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
  PanelLeftClose,
  PanelLeftOpen,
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

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem('pph-sidebar-collapsed') === '1'
  } catch {
    return false
  }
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
  const [collapsed, setCollapsed] = React.useState<boolean>(() => readInitialCollapsed())

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('pph-sidebar-collapsed', next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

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
      {/* Collapsible Left Sidebar (220px expanded <-> 64px collapsed) */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30 border-r border-border bg-card/70 backdrop-blur-md transition-[width] duration-200 ease-out',
          collapsed ? 'md:w-[64px]' : 'md:w-[220px]',
        )}
      >
        {/* Top Brand + Collapse Trigger */}
        <div
          className={cn(
            'flex h-13 items-center border-b border-border/70',
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5',
          )}
        >
          {!collapsed && (
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                {layoutMode === 'clean' ? (
                  <Sparkles className="size-3.5" />
                ) : (
                  <Terminal className="size-3.5" />
                )}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold tracking-tight">Personal Hub</div>
                <div className="truncate font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {layoutMode === 'clean' ? 'Clean' : 'Command'}
                </div>
              </div>
            </button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleCollapsed}
            data-testid="sidebar-collapse-btn"
            aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
            title={collapsed ? 'Mở rộng sidebar (220px)' : 'Thu gọn sidebar (64px)'}
            className="size-7 text-muted-foreground hover:text-foreground shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        </div>

        {/* Quick Capture (Ctrl+K) */}
        <div className={cn('p-2.5', collapsed && 'flex justify-center')}>
          {collapsed ? (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={onOpenQuickCapture}
              aria-label="Quick Capture (Ctrl+K)"
              title="Quick Capture (Ctrl+K)"
              className="size-9 bg-background/70"
            >
              <Search className="size-4" />
            </Button>
          ) : (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              className="flex w-full items-center justify-between rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-ring/50 hover:text-foreground cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="size-3.5 shrink-0" />
                <span className="truncate">Quick Capture</span>
              </span>
              <kbd className="rounded border border-border bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shrink-0">
                ⌘K
              </kbd>
            </button>
          )}
        </div>

        {/* Navigation Tabs */}
        <nav
          className={cn('flex-1 space-y-1 py-1', collapsed ? 'px-2' : 'px-2.5')}
          aria-label="Điều hướng chính"
        >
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
                title={collapsed ? `${item.label} (${item.shortcut})` : undefined}
                aria-label={item.label}
                className={cn(
                  'relative flex w-full items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer',
                  collapsed ? 'justify-center h-9 px-0' : 'justify-between h-9 px-2.5',
                  active
                    ? 'bg-accent text-foreground'
                    : 'text-muted-foreground hover:bg-accent/55 hover:text-foreground',
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary"
                  />
                )}
                <span className={cn('flex items-center', !collapsed && 'gap-2.5 min-w-0')}>
                  <Icon
                    className={cn('size-4 shrink-0', active && 'text-primary')}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>

                {!collapsed &&
                  (showTodayBadge ? (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {todayCount}
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-muted-foreground/55">
                      {item.shortcut}
                    </span>
                  ))}

                {collapsed && showTodayBadge && (
                  <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
                )}
              </button>
            )
          })}
        </nav>

        {/* Background Mini-Timer */}
        {miniTimer?.visible && !hideMiniTimer && (
          <div className={cn('px-2.5 pb-2.5', collapsed && 'px-2')}>
            {collapsed ? (
              <button
                type="button"
                onClick={miniTimer.onOpenPomodoro}
                title={`${formatClock(miniTimer.remainingMs)} — ${miniTimer.taskTitle ?? 'Pomodoro'}`}
                className="flex w-full flex-col items-center gap-1 rounded-lg border border-border bg-background/80 py-2 cursor-pointer hover:border-primary/50 transition-colors"
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    miniTimer.status === 'running' ? 'bg-primary animate-pulse' : 'bg-amber-500',
                  )}
                />
                <span className="font-mono text-[10px] font-semibold tabular-nums">
                  {formatClock(miniTimer.remainingMs)}
                </span>
              </button>
            ) : (
              <div className="rounded-lg border border-border bg-background/75 p-2.5">
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={miniTimer.onOpenPomodoro}
                    className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        miniTimer.status === 'running'
                          ? miniTimer.phase === 'focus'
                            ? 'bg-primary animate-pulse'
                            : 'bg-sky-400 animate-pulse'
                          : 'bg-amber-500',
                      )}
                    />
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatClock(miniTimer.remainingMs)}
                    </span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={miniTimer.onTogglePause}
                      aria-label={miniTimer.status === 'running' ? 'Tạm dừng' : 'Tiếp tục'}
                      className="size-6"
                    >
                      {miniTimer.status === 'running' ? (
                        <Pause className="size-3" />
                      ) : (
                        <Play className="size-3" />
                      )}
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={miniTimer.onOpenFocusMode}
                      aria-label="Mở Focus Mode"
                      className="size-6"
                    >
                      <Maximize2 className="size-3" />
                    </Button>
                  </div>
                </div>
                {miniTimer.taskTitle && (
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {miniTimer.taskTitle}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Sidebar Layout & Theme Controls */}
        <div
          className={cn(
            'border-t border-border/70',
            collapsed ? 'flex flex-col items-center gap-1.5 p-2' : 'space-y-2 p-2.5',
          )}
        >
          {collapsed ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() =>
                  onLayoutModeChange(layoutMode === 'clean' ? 'command-center' : 'clean')
                }
                title={
                  layoutMode === 'clean'
                    ? 'Đang ở Clean Mode (bấm sang Command Center)'
                    : 'Đang ở Command Center (bấm sang Clean Mode)'
                }
                aria-label="Đổi chế độ bố cục"
                className="size-8"
              >
                {layoutMode === 'clean' ? (
                  <Columns2 className="size-4 text-primary" />
                ) : (
                  <LayoutGrid className="size-4 text-primary" />
                )}
              </Button>
              <button
                type="button"
                onClick={cycleThemeClick}
                title={`Theme: ${activeThemeMeta.label} (bấm để đổi)`}
                aria-label="Đổi Theme"
                className="flex size-8 items-center justify-center rounded-lg hover:bg-accent transition-colors cursor-pointer"
              >
                <span
                  className="size-3.5 rounded-full border border-foreground/25"
                  style={{ backgroundColor: activeThemeMeta.swatches[2] }}
                />
              </button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 rounded-lg bg-muted/70 p-0.5">
                <button
                  type="button"
                  onClick={() => onLayoutModeChange('clean')}
                  className={cn(
                    'rounded-md py-1 text-[11px] font-medium transition-all cursor-pointer',
                    layoutMode === 'clean'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Clean
                </button>
                <button
                  type="button"
                  onClick={() => onLayoutModeChange('command-center')}
                  className={cn(
                    'rounded-md py-1 text-[11px] font-medium transition-all cursor-pointer',
                    layoutMode === 'command-center'
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Command
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/70 p-0.5">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectTheme(opt.id)}
                      title={opt.label}
                      className={cn(
                        'inline-flex items-center justify-center gap-1 rounded-md py-1 text-[10px] font-medium transition-all cursor-pointer',
                        active
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span
                        className="size-2 rounded-full border border-foreground/20 shrink-0"
                        style={{ backgroundColor: opt.swatches[2] }}
                      />
                      <span>{opt.shortLabel}</span>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>

        {/* Sidebar Footer: Avatar + Username + Sign Out */}
        <div
          className={cn(
            'border-t border-border/70 p-2.5 flex items-center',
            collapsed ? 'flex-col gap-1.5 justify-center' : 'justify-between gap-2',
          )}
        >
          <button
            type="button"
            onClick={onOpenAvatarPicker}
            className={cn(
              'flex items-center min-w-0 text-left cursor-pointer group',
              !collapsed && 'gap-2.5',
            )}
            title={`@${username ?? 'user'} — bấm để đổi Avatar`}
          >
            <UserAvatar username={username} avatarUrl={avatarUrl} size="sm" />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-mono text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                  @{username ?? 'user'}
                </div>
                <div className="truncate font-mono text-[10px] text-muted-foreground tabular-nums">
                  {inboxCount > 0 ? `Inbox: ${inboxCount}` : 'Cloud Sync'}
                </div>
              </div>
            )}
          </button>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onSignOut}
            aria-label="Đăng xuất"
            title="Đăng xuất"
            className="size-7 text-muted-foreground hover:text-destructive shrink-0"
          >
            <LogOut className="size-3.5" />
          </Button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-border bg-background/85 px-3.5 backdrop-blur-md md:hidden">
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
          <button
            type="button"
            onClick={() =>
              onLayoutModeChange(layoutMode === 'clean' ? 'command-center' : 'clean')
            }
            data-testid="mobile-layout-toggle"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card/80 px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
            title="Chuyển Clean Mode / Command Center"
          >
            {layoutMode === 'clean' ? (
              <>
                <Columns2 className="size-3.5 text-primary" />
                <span>Clean</span>
              </>
            ) : (
              <>
                <LayoutGrid className="size-3.5 text-primary" />
                <span>HUD</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={cycleThemeClick}
            data-testid="mobile-theme-toggle"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card/80 px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
            aria-label={`Đổi giao diện (hiện tại: ${activeThemeMeta.label})`}
          >
            <span
              className="size-2.5 rounded-full border border-foreground/25 shrink-0"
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
            className="rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <UserAvatar username={username} avatarUrl={avatarUrl} size="sm" />
          </button>
        </div>
      </header>

      {/* Main Column */}
      <div
        className={cn(
          'flex-1 min-w-0 flex flex-col transition-[padding] duration-200 ease-out',
          collapsed ? 'md:pl-[64px]' : 'md:pl-[220px]',
        )}
      >
        {/* Minimal Linear-Style Desktop Top Header */}
        <header className="hidden md:flex sticky top-0 z-20 h-13 items-center justify-between gap-4 border-b border-border/70 bg-background/80 px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="truncate text-sm font-semibold tracking-tight">
              {activeNavItem?.label ?? 'Personal Hub'}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground/80">
              / {layoutMode === 'clean' ? 'Clean Mode' : 'Command Center'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Layout Mode Pill */}
            <div
              data-testid="layout-mode-switcher"
              role="group"
              aria-label="Chế độ bố cục"
              className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5"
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

            {/* Compact 3-Theme Switcher */}
            <div
              data-testid="theme-switcher"
              role="group"
              aria-label="Chọn giao diện"
              className="inline-flex items-center rounded-lg border border-border bg-muted/50 p-0.5"
            >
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
                      style={{ backgroundColor: opt.swatches[2] }}
                    />
                    <span className="hidden lg:inline">{opt.shortLabel}</span>
                  </button>
                )
              })}
            </div>

            {/* Header User Avatar + Username */}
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

        {/* Main Content — Generous Linear/Vercel Breathing Room */}
        <main className="flex-1 min-w-0">
          <div
            className={cn(
              'mx-auto w-full px-5 py-6 md:px-8 md:py-7',
              layoutMode === 'clean' ? 'max-w-5xl' : 'max-w-6xl',
              miniTimer?.visible && !hideMiniTimer ? 'pb-36 md:pb-10' : 'pb-24 md:pb-10',
            )}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Mini-Timer */}
      {miniTimer?.visible && !hideMiniTimer && (
        <div className="fixed bottom-16 left-3 right-3 z-30 flex items-center justify-between gap-2 rounded-xl border border-border bg-card/90 px-3.5 py-2.5 shadow-lg backdrop-blur-md md:hidden">
          <button
            type="button"
            onClick={miniTimer.onOpenPomodoro}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                miniTimer.status === 'running' ? 'bg-primary animate-pulse' : 'bg-amber-500',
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
        className="fixed bottom-0 left-0 right-0 z-30 grid h-15 grid-cols-6 border-t border-border bg-background/90 backdrop-blur-md md:hidden"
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
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-3 right-3 h-0.5 rounded-b bg-primary"
                />
              )}
              <Icon className={cn('size-4', active && 'text-primary stroke-[2.25]')} />
              <span className="truncate max-w-full">{item.shortLabel}</span>
              {showBadge && (
                <span className="absolute right-[12%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-semibold text-primary-foreground tabular-nums">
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
