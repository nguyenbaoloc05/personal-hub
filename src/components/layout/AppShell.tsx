import * as React from 'react'
import {
  Activity,
  Bot,
  CalendarDays,
  Check,
  CheckSquare,
  Columns2,
  Cpu,
  FileCode2,
  GraduationCap,
  Keyboard,
  LayoutGrid,
  LogOut,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Timer,
  Users,
  WifiOff,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from './ThemeProvider'
import { ThemePickerPopover } from './ThemePicker'
import { UserAvatar } from '@/features/auth/UserAvatar'
import type { LayoutMode, NavTab, ThemeMode } from '@/db/types'
import { formatClock } from '@/lib/date'
import { getDefaultHubName, MAX_HUB_NAME_LENGTH } from '@/lib/hubName'
import { getQuickCaptureShortcutLabel } from '@/lib/platform'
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
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: Terminal, shortcut: '1' },
  { id: 'calendar', label: 'Lịch', shortLabel: 'Lịch', icon: CalendarDays, shortcut: '2' },
  { id: 'todo', label: 'Nhiệm vụ', shortLabel: 'Tasks', icon: CheckSquare, shortcut: '3' },
  { id: 'pomodoro', label: 'Pomodoro', shortLabel: 'Focus', icon: Timer, shortcut: '4' },
  { id: 'study', label: 'Học tập', shortLabel: 'Study', icon: GraduationCap, shortcut: '5' },
  { id: 'collab', label: 'Học chung / Nhóm', shortLabel: 'Nhóm', icon: Users, shortcut: '6' },
  { id: 'ai', label: 'AI Workbench', shortLabel: 'AI', icon: Cpu, shortcut: '7' },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, shortcut: '8' },
]

export const CLEAN_MODE_TABS: NavItemDef[] = [
  { id: 'dashboard', label: 'Tập trung', shortLabel: 'Focus', icon: Sparkles, shortcut: '1' },
  { id: 'calendar', label: 'Lịch', shortLabel: 'Lịch', icon: CalendarDays, shortcut: '2' },
  { id: 'study', label: 'Học tập', shortLabel: 'Study', icon: GraduationCap, shortcut: '3' },
  { id: 'collab', label: 'Học chung / Nhóm', shortLabel: 'Nhóm', icon: Users, shortcut: '4' },
  { id: 'telemetry', label: 'Thống kê', shortLabel: 'Streak', icon: Activity, shortcut: '5' },
  { id: 'ai', label: 'AI Workbench', shortLabel: 'AI', icon: Cpu, shortcut: '6' },
  { id: 'scratchpad', label: 'Ghi chú nhanh', shortLabel: 'Notes', icon: FileCode2, shortcut: '7' },
  { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings, shortcut: '8' },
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
  onOpenAgent: () => void
  agentOpen?: boolean
  onOpenShortcuts: () => void
  onOpenAvatarPicker: () => void
  onSignOut: () => void
  onUpdateHubName: (nextHubName: string | null) => Promise<{ error: string | null }>
  username: string | null
  avatarUrl: string | null
  hubName: string | null
  displayHubName: string
  todayCount: number
  inboxCount: number
  isOnline?: boolean
  isSyncing?: boolean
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
  onOpenAgent,
  agentOpen = false,
  onOpenShortcuts,
  onOpenAvatarPicker,
  onSignOut,
  onUpdateHubName,
  username,
  avatarUrl,
  hubName,
  displayHubName,
  todayCount,
  inboxCount,
  isOnline = true,
  isSyncing = false,
  miniTimer,
  children,
}: AppShellProps) {
  const { theme } = useTheme()
  const [collapsed, setCollapsed] = React.useState<boolean>(() => readInitialCollapsed())
  const [editingHubName, setEditingHubName] = React.useState(false)
  const [draftHubName, setDraftHubName] = React.useState('')
  const [savingHubName, setSavingHubName] = React.useState(false)
  const hubInputRef = React.useRef<HTMLInputElement>(null)
  const quickCaptureShortcut = React.useMemo(() => getQuickCaptureShortcutLabel(), [])
  const defaultHubName = React.useMemo(() => getDefaultHubName(username), [username])

  React.useEffect(() => {
    if (editingHubName) {
      hubInputRef.current?.focus()
      hubInputRef.current?.select()
    }
  }, [editingHubName])

  const startEditingHubName = () => {
    setDraftHubName(hubName ?? displayHubName)
    setEditingHubName(true)
  }

  const cancelEditingHubName = () => {
    setEditingHubName(false)
    setDraftHubName('')
  }

  const submitHubName = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (savingHubName) return
    setSavingHubName(true)
    try {
      const trimmed = draftHubName.trim()
      const nextValue = !trimmed || trimmed === defaultHubName ? null : trimmed
      const res = await onUpdateHubName(nextValue)
      if (!res.error) {
        setEditingHubName(false)
      }
    } finally {
      setSavingHubName(false)
    }
  }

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

  const hideMiniTimer =
    activeTab === 'pomodoro' || (layoutMode === 'clean' && activeTab === 'dashboard')

  return (
    <div className="relative min-h-dvh bg-background text-foreground flex flex-col md:flex-row">
      {/* Subtle Dual-Accent Atmospheric Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[360px] theme-ambient-glow"
      />

      {/* Collapsible Left Sidebar (220px expanded <-> 64px collapsed) */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 z-30 border-r border-border bg-sidebar transition-[width,background-color] duration-200 ease-out',
          collapsed ? 'md:w-[64px]' : 'md:w-[220px]',
        )}
      >
        {/* Top Brand + Collapse Trigger */}
        <div
          className={cn(
            'flex h-13 items-center border-b border-border/70 gap-1',
            collapsed ? 'justify-center px-2' : 'justify-between px-3',
          )}
        >
          {!collapsed && editingHubName ? (
            <form
              onSubmit={(e) => void submitHubName(e)}
              className="flex items-center gap-1 min-w-0 flex-1"
              data-testid="sidebar-hub-name-form"
            >
              <input
                ref={hubInputRef}
                type="text"
                value={draftHubName}
                onChange={(e) => setDraftHubName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    cancelEditingHubName()
                  }
                }}
                maxLength={MAX_HUB_NAME_LENGTH}
                disabled={savingHubName}
                placeholder={defaultHubName}
                aria-label="Tên không gian làm việc"
                data-testid="sidebar-hub-name-input"
                className="h-7 min-w-0 flex-1 rounded-md border border-ring/60 bg-background px-2 text-xs font-medium text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <Button
                type="submit"
                variant="ghost"
                size="icon-sm"
                disabled={savingHubName}
                aria-label="Lưu tên Hub"
                title="Lưu (Enter)"
                data-testid="sidebar-hub-name-save-btn"
                className="size-6 shrink-0 text-primary hover:bg-primary/10"
              >
                <Check className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={savingHubName}
                onMouseDown={(e) => e.preventDefault()}
                onClick={cancelEditingHubName}
                aria-label="Hủy sửa tên Hub"
                title="Hủy (Esc)"
                data-testid="sidebar-hub-name-cancel-btn"
                className="size-6 shrink-0 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </Button>
            </form>
          ) : (
            <>
              {!collapsed && (
                <div className="group/brand flex items-center gap-1 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onTabChange('dashboard')}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    title={displayHubName}
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs transition-transform duration-150 group-hover/brand:scale-[1.03]">
                      {layoutMode === 'clean' ? (
                        <Sparkles className="size-3.5" />
                      ) : (
                        <Terminal className="size-3.5" />
                      )}
                    </div>
                    <span
                      data-testid="sidebar-hub-name"
                      className="font-heading truncate text-sm font-semibold tracking-tight"
                    >
                      {displayHubName}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={startEditingHubName}
                    data-testid="sidebar-edit-hub-name-btn"
                    aria-label="Đổi tên Hub"
                    title="Đổi tên Hub"
                    className="inline-flex h-6 w-0 shrink-0 items-center justify-center overflow-hidden rounded-md text-muted-foreground opacity-0 transition-all duration-150 hover:bg-accent hover:text-foreground group-hover/brand:w-6 group-hover/brand:opacity-100 focus-visible:w-6 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    <Pencil className="size-3 shrink-0" />
                  </button>
                </div>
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
            </>
          )}
        </div>

        {/* Quick Capture (Ctrl+K) */}
        <div className={cn('p-2.5', collapsed && 'flex justify-center')}>
          {collapsed ? (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={onOpenQuickCapture}
              aria-label={`Quick Capture (${quickCaptureShortcut})`}
              title={`Quick Capture (${quickCaptureShortcut})`}
              className="size-9 bg-background/70"
            >
              <Search className="size-4" />
            </Button>
          ) : (
            <button
              type="button"
              onClick={onOpenQuickCapture}
              data-testid="sidebar-quick-capture-btn"
              className="flex w-full items-center justify-between rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-ring/50 hover:text-foreground cursor-pointer"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="size-3.5 shrink-0" />
                <span className="truncate">Quick Capture</span>
              </span>
              <kbd
                data-testid="sidebar-shortcut-kbd"
                className="rounded border border-border bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground shrink-0"
              >
                {quickCaptureShortcut}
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

        {/* Minimal Sidebar Footer: Sync Status & Keyboard Shortcuts with pb-3 breathing room */}
        <div
          className={cn(
            'border-t border-slate-200/60 dark:border-white/[0.05] px-2.5 pt-2.5 pb-3.5 flex items-center',
            collapsed ? 'justify-center' : 'justify-between gap-2',
          )}
        >
          {!collapsed && (
            <div className="flex items-center gap-1.5 min-w-0 font-mono text-[10px] text-muted-foreground/85 tabular-nums">
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 text-amber-500">
                  <WifiOff className="size-3" />
                  Ngoại tuyến
                </span>
              ) : (
                <>
                  <span
                    className={cn(
                      'size-1.5 rounded-full shrink-0',
                      isSyncing ? 'bg-[var(--accent-secondary)] animate-pulse' : 'bg-primary',
                    )}
                  />
                  <span className="truncate">
                    {isSyncing
                      ? 'Đang đồng bộ...'
                      : inboxCount > 0
                        ? `Inbox · ${inboxCount}`
                        : 'Đã đồng bộ'}
                  </span>
                </>
              )}
            </div>
          )}

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onOpenShortcuts}
            aria-label="Phím tắt nhanh (?)"
            title="Phím tắt nhanh (?)"
            className="size-7 text-muted-foreground hover:text-foreground shrink-0"
          >
            <Keyboard className="size-3.5" />
          </Button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-border bg-sidebar/90 px-3.5 backdrop-blur-md md:hidden">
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
          <span
            data-testid="mobile-hub-name"
            title={displayHubName}
            className="font-heading truncate text-sm font-semibold tracking-tight"
          >
            {activeTab === 'dashboard'
              ? displayHubName
              : (activeNavItem?.shortLabel ?? displayHubName)}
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

          <ThemePickerPopover
            value={theme}
            onSelect={onSelectTheme}
            align="right"
            variant="mobile"
            testId="mobile-theme-toggle"
          />

          <Button
            variant={agentOpen ? 'secondary' : 'ghost'}
            size="icon-sm"
            onClick={onOpenAgent}
            data-testid="mobile-agent-btn"
            aria-label="Mở AI Agent (Alt+A)"
            title="Mở AI Agent (Alt+A)"
          >
            <Bot className={cn('size-4', agentOpen && 'text-primary')} />
          </Button>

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
          'relative z-10 flex-1 min-w-0 flex flex-col transition-[padding] duration-200 ease-out',
          collapsed ? 'md:pl-[64px]' : 'md:pl-[220px]',
        )}
      >
        {/* Minimal Linear-Style Desktop Top Header (single source of truth for Layout, Theme & Profile) */}
        <header className="hidden md:flex sticky top-0 z-20 h-13 items-center justify-between gap-4 border-b border-slate-200/60 dark:border-white/[0.05] bg-background/75 px-6 lg:px-8 backdrop-blur-md">
          <h2 className="font-heading truncate text-sm font-semibold tracking-tight text-foreground">
            {activeNavItem?.label ?? displayHubName}
          </h2>

          <div className="flex items-center gap-2 shrink-0">
            {/* AI Agent Quick Drawer Trigger (Alt+A) */}
            <button
              type="button"
              onClick={onOpenAgent}
              data-testid="header-agent-btn"
              title="Mở Hub AI Agent (Alt+A)"
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-150 cursor-pointer',
                agentOpen
                  ? 'border-primary/50 bg-primary/14 text-primary shadow-2xs'
                  : 'border-border bg-card/80 text-foreground hover:border-primary/40 hover:bg-accent',
              )}
            >
              <Bot className="size-3.5 text-primary" />
              <span>AI Agent</span>
              <kbd className="hidden lg:inline-block rounded border border-border/80 bg-muted/70 px-1 py-0 font-mono text-[9px] text-muted-foreground">
                Alt+A
              </kbd>
            </button>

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
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                  layoutMode === 'clean'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Columns2 className="size-3.5" />
                Clean
              </button>
              <button
                type="button"
                onClick={() => onLayoutModeChange('command-center')}
                data-testid="layout-btn-command-center"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                  layoutMode === 'command-center'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="size-3.5" />
                Command
              </button>
            </div>

            {/* Visual 6-Theme Picker Popover */}
            <ThemePickerPopover
              value={theme}
              onSelect={onSelectTheme}
              align="right"
              variant="header"
              testId="theme-switcher"
            />

            {/* Header User Avatar + Username */}
            <button
              type="button"
              onClick={onOpenAvatarPicker}
              data-testid="header-avatar-btn"
              title="Bấm để đổi Avatar"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 py-1 pl-1 pr-2.5 text-xs font-medium transition-all duration-150 hover:border-foreground/20 dark:hover:border-white/20 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <UserAvatar username={username} avatarUrl={avatarUrl} size="xs" />
              <span className="max-w-[110px] truncate font-mono text-[11px] text-foreground">
                @{username ?? 'user'}
              </span>
            </button>

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onSignOut}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="size-8 text-muted-foreground hover:text-destructive shrink-0"
            >
              <LogOut className="size-3.5" />
            </Button>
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

      {/* Mobile Bottom Tab Bar — scrollable crisp pills for 8 tabs with generous touch targets */}
      <nav
        aria-label="Điều hướng di động"
        className="fixed bottom-0 left-0 right-0 z-30 flex h-15 items-stretch overflow-x-auto no-scrollbar border-t border-border bg-background/90 px-1 backdrop-blur-md md:hidden"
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
                'relative flex min-w-[56px] flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors cursor-pointer shrink-0',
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
