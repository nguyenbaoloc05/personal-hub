import * as React from 'react'
import {
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Columns2,
  Cpu,
  FileCode2,
  GraduationCap,
  Keyboard,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Maximize2,
  Menu,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  Search,
  Settings,
  Sparkles,
  Timer,
  WifiOff,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from './ThemeProvider'
import { ThemePickerPopover } from './ThemePicker'
import { UserAvatar } from '@/features/auth/UserAvatar'
import { DynamicIsland } from '@/features/dynamic-island/DynamicIsland'
import type { CalendarEvent, LayoutMode, NavTab, ThemeMode } from '@/db/types'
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
}

export const PRIMARY_NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'calendar', label: 'Lịch', shortLabel: 'Lịch', icon: CalendarDays },
  { id: 'todo', label: 'Nhiệm vụ', shortLabel: 'Nhiệm vụ', icon: CheckSquare },
  { id: 'pomodoro', label: 'Tập trung', shortLabel: 'Tập trung', icon: Timer },
]

export function getToolNavItems(layoutMode: LayoutMode): NavItemDef[] {
  const base: NavItemDef[] = [
    { id: 'study', label: 'Học tập & Thống kê', shortLabel: 'Học tập', icon: GraduationCap },
    { id: 'ai', label: 'AI Workbench', shortLabel: 'AI Tools', icon: Cpu },
  ]
  if (layoutMode === 'clean') {
    base.push({ id: 'scratchpad', label: 'Ghi chú nhanh', shortLabel: 'Ghi chú', icon: FileCode2 })
  }
  return base
}

export function getNavTabsForLayout(layoutMode: LayoutMode): NavItemDef[] {
  return [
    ...PRIMARY_NAV_ITEMS,
    ...getToolNavItems(layoutMode),
    { id: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings },
  ]
}

interface AppShellProps {
  activeTab: NavTab
  layoutMode: LayoutMode
  onTabChange: (tab: NavTab) => void
  onLayoutModeChange: (mode: LayoutMode) => void
  onSelectTheme: (theme: ThemeMode) => void
  onOpenQuickCapture: () => void
  quickCaptureOpen?: boolean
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
  isOnline?: boolean
  isSyncing?: boolean
  dynamicIslandEnabled?: boolean
  calendarEvents?: CalendarEvent[]
  onOpenPomodoroTab?: () => void
  miniTimer?: MiniTimerInfo
  children: React.ReactNode
}

const SIDEBAR_COLLAPSED_KEY = 'pph-sidebar-collapsed'
const TOOLS_FOLDER_OPEN_KEY = 'pph-sidebar-tools-open'

function readInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function readInitialToolsOpen(layoutMode: LayoutMode): boolean {
  try {
    const raw = localStorage.getItem(TOOLS_FOLDER_OPEN_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch {
    // Ignore storage errors
  }
  return layoutMode !== 'clean'
}

export function AppShell({
  activeTab,
  layoutMode,
  onTabChange,
  onLayoutModeChange,
  onSelectTheme,
  onOpenQuickCapture,
  quickCaptureOpen = false,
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
  isOnline = true,
  isSyncing = false,
  dynamicIslandEnabled = true,
  calendarEvents = [],
  onOpenPomodoroTab,
  miniTimer,
  children,
}: AppShellProps) {
  const { theme } = useTheme()
  const [collapsed, setCollapsed] = React.useState<boolean>(() => readInitialCollapsed())
  const [toolsOpen, setToolsOpen] = React.useState<boolean>(() => readInitialToolsOpen(layoutMode))
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)

  const [editingHubName, setEditingHubName] = React.useState(false)
  const [draftHubName, setDraftHubName] = React.useState('')
  const [savingHubName, setSavingHubName] = React.useState(false)
  const hubInputRef = React.useRef<HTMLInputElement>(null)

  const quickCaptureShortcut = React.useMemo(() => getQuickCaptureShortcutLabel(), [])
  const defaultHubName = React.useMemo(() => getDefaultHubName(username), [username])

  const toolItems = React.useMemo(() => getToolNavItems(layoutMode), [layoutMode])
  const allNavItems = React.useMemo(() => getNavTabsForLayout(layoutMode), [layoutMode])
  const activeNavItem = allNavItems.find((i) => i.id === activeTab) ?? PRIMARY_NAV_ITEMS[0]
  const isToolTabActive = toolItems.some((item) => item.id === activeTab)
  const isMenuTabActive = isToolTabActive || activeTab === 'settings'

  React.useEffect(() => {
    if (isToolTabActive && !toolsOpen) {
      setToolsOpen(true)
    }
  }, [isToolTabActive, toolsOpen])

  React.useEffect(() => {
    if (editingHubName) {
      hubInputRef.current?.focus()
      hubInputRef.current?.select()
    }
  }, [editingHubName])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const toggleToolsFolder = () => {
    setToolsOpen((prev) => {
      const next = !prev
      try {
        localStorage.setItem(TOOLS_FOLDER_OPEN_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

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

  const hideMiniTimer =
    activeTab === 'pomodoro' || (layoutMode === 'clean' && activeTab === 'dashboard')

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background text-foreground flex flex-col md:flex-row">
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
                      <Orbit className="size-3.5" />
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

        {/* Top Action Stack: Quick Capture (Ctrl+K) + AI Agent (Alt+A) */}
        <div className={cn('space-y-1.5 p-2.5', collapsed && 'flex flex-col items-center')}>
          {collapsed ? (
            <>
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
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={onOpenAgent}
                data-testid="sidebar-agent-btn"
                aria-label="AI Agent (Alt+A)"
                title="AI Agent (Alt+A)"
                className={cn(
                  'size-9 transition-colors',
                  agentOpen
                    ? 'border-primary/60 bg-primary/18 text-primary'
                    : 'border-primary/30 bg-primary/[0.08] text-primary hover:bg-primary/15',
                )}
              >
                <Sparkles className="size-4" />
              </Button>
            </>
          ) : (
            <>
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

              <button
                type="button"
                onClick={onOpenAgent}
                data-testid="sidebar-agent-btn"
                className={cn(
                  'flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all duration-150 cursor-pointer',
                  agentOpen
                    ? 'border-primary/50 bg-primary/16 text-primary shadow-2xs'
                    : 'border-primary/25 bg-primary/[0.08] text-foreground hover:border-primary/45 hover:bg-primary/[0.14]',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <Sparkles className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate">AI Agent</span>
                </span>
                <kbd className="rounded border border-primary/25 bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-primary/90 shrink-0">
                  Alt+A
                </kbd>
              </button>
            </>
          )}
        </div>

        {/* Navigation: 4 Primary Items + Collapsible "Công cụ" Folder */}
        <nav
          className={cn('flex-1 overflow-y-auto py-1 space-y-3', collapsed ? 'px-2' : 'px-2.5')}
          aria-label="Điều hướng chính"
        >
          {/* 4 Always-Visible Primary Items (No redundant 1..8 shortcut numbers) */}
          <div className="space-y-0.5">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              const showTodayBadge = item.id === 'todo' && todayCount > 0

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  data-testid={`nav-item-${item.id}`}
                  title={collapsed ? item.label : undefined}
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
                    <Icon className={cn('size-4 shrink-0', active && 'text-primary')} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>

                  {!collapsed && showTodayBadge && (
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
                  )}

                  {collapsed && showTodayBadge && (
                    <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
                  )}
                </button>
              )
            })}
          </div>

          {/* Collapsible "Công cụ" Folder */}
          <div className="space-y-0.5">
            {collapsed ? (
              <div className="mx-auto my-2 h-px w-6 bg-border/70" />
            ) : (
              <button
                type="button"
                onClick={toggleToolsFolder}
                data-testid="sidebar-tools-folder-btn"
                aria-expanded={toolsOpen}
                className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground/85 transition-colors hover:text-foreground cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {toolsOpen ? (
                    <ChevronDown className="size-3.5 shrink-0" />
                  ) : (
                    <ChevronRight className="size-3.5 shrink-0" />
                  )}
                  <span>Công cụ</span>
                </span>
                {!toolsOpen && isToolTabActive && (
                  <span className="size-1.5 rounded-full bg-primary" />
                )}
              </button>
            )}

            {(collapsed || toolsOpen) && (
              <div className={cn('space-y-0.5', !collapsed && 'pl-2')}>
                {toolItems.map((item) => {
                  const Icon = item.icon
                  const active = activeTab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onTabChange(item.id)}
                      data-testid={`nav-item-${item.id}`}
                      title={collapsed ? item.label : undefined}
                      aria-label={item.label}
                      className={cn(
                        'relative flex w-full items-center rounded-lg text-[13px] font-medium transition-colors cursor-pointer',
                        collapsed ? 'justify-center h-9 px-0' : 'gap-2.5 h-8.5 px-2.5',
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
                      <Icon className={cn('size-4 shrink-0', active && 'text-primary')} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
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

        {/* Fixed Compact Sidebar Footer (pb-3): Settings + Green Sync Status Dot */}
        <div
          className={cn(
            'border-t border-slate-200/60 dark:border-white/[0.05] px-2.5 pt-2 pb-3',
            collapsed && 'px-2 flex justify-center',
          )}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => onTabChange('settings')}
              data-testid="nav-item-settings"
              title="Cài đặt"
              aria-label="Cài đặt"
              className={cn(
                'relative flex size-9 items-center justify-center rounded-lg transition-colors cursor-pointer',
                activeTab === 'settings'
                  ? 'bg-accent text-primary'
                  : 'text-muted-foreground hover:bg-accent/55 hover:text-foreground',
              )}
            >
              <Settings className="size-4" />
              <span
                className={cn(
                  'absolute right-1.5 bottom-1.5 size-1.5 rounded-full',
                  !isOnline
                    ? 'bg-amber-500'
                    : isSyncing
                      ? 'bg-[var(--accent-secondary)] animate-pulse'
                      : 'bg-primary',
                )}
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onTabChange('settings')}
              data-testid="nav-item-settings"
              className={cn(
                'relative flex w-full items-center justify-between gap-2 rounded-lg px-2.5 h-8.5 text-[13px] font-medium transition-colors cursor-pointer',
                activeTab === 'settings'
                  ? 'bg-accent text-foreground'
                  : 'text-muted-foreground hover:bg-accent/55 hover:text-foreground',
              )}
            >
              {activeTab === 'settings' && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-primary"
                />
              )}
              <span className="flex items-center gap-2 min-w-0">
                <Settings
                  className={cn('size-4 shrink-0', activeTab === 'settings' && 'text-primary')}
                />
                <span className="truncate">Cài đặt</span>
              </span>

              <span className="inline-flex items-center gap-1.5 shrink-0 font-mono text-[10px] text-muted-foreground/85">
                {!isOnline ? (
                  <>
                    <WifiOff className="size-3 text-amber-500" />
                    <span className="text-amber-500">Ngoại tuyến</span>
                  </>
                ) : (
                  <>
                    <span
                      className={cn(
                        'size-1.5 rounded-full shrink-0',
                        isSyncing ? 'bg-[var(--accent-secondary)] animate-pulse' : 'bg-emerald-500',
                      )}
                    />
                    <span>{isSyncing ? 'Đang lưu...' : 'Đã đồng bộ'}</span>
                  </>
                )}
              </span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header (with iOS/Android safe-area-inset-top & >=40px touch buttons) */}
      <header className="sticky top-0 z-30 flex min-h-13 items-center justify-between gap-2 border-b border-border bg-sidebar/92 px-3.5 pt-[env(safe-area-inset-top)] backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => onTabChange('dashboard')}
          className="flex min-h-[40px] items-center gap-2 min-w-0 cursor-pointer"
        >
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Orbit className="size-3.5" />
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

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              onLayoutModeChange(layoutMode === 'clean' ? 'command-center' : 'clean')
            }
            data-testid="mobile-layout-toggle"
            className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card/80 px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-accent cursor-pointer"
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
            variant="ghost"
            size="icon"
            onClick={onOpenQuickCapture}
            aria-label="Mở Quick Capture"
            className="size-10"
          >
            <Search className="size-4" />
          </Button>

          <button
            type="button"
            onClick={onOpenAvatarPicker}
            data-testid="mobile-header-avatar-btn"
            aria-label="Đổi Avatar"
            className="flex size-10 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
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
        {/* Ultra-Clean Desktop Top Header: Page Title (left) + Layout, Theme, Avatar, Sign Out (right) */}
        <header className="hidden md:flex sticky top-0 z-20 h-13 items-center justify-between gap-4 border-b border-slate-200/60 dark:border-white/[0.05] bg-background/75 px-6 lg:px-8 backdrop-blur-md">
          <h2 className="font-heading max-w-[180px] lg:max-w-[250px] truncate text-sm font-semibold tracking-tight text-foreground">
            {activeNavItem?.label ?? displayHubName}
          </h2>

          <div className="flex items-center gap-2 shrink-0">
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
                title="Clean Mode"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                  dynamicIslandEnabled ? 'px-2 2xl:px-2.5' : 'px-2.5',
                  layoutMode === 'clean'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Columns2 className="size-3.5" />
                <span className={cn(dynamicIslandEnabled && 'hidden 2xl:inline')}>Clean</span>
              </button>
              <button
                type="button"
                onClick={() => onLayoutModeChange('command-center')}
                data-testid="layout-btn-command-center"
                title="Command Center"
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                  dynamicIslandEnabled ? 'px-2 2xl:px-2.5' : 'px-2.5',
                  layoutMode === 'command-center'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="size-3.5" />
                <span className={cn(dynamicIslandEnabled && 'hidden 2xl:inline')}>Command</span>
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
              title={`@${username ?? 'user'} — Bấm để đổi Avatar`}
              className={cn(
                'inline-flex items-center gap-2 rounded-full border border-border bg-card/80 text-xs font-medium transition-all duration-150 hover:border-foreground/20 dark:hover:border-white/20 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                dynamicIslandEnabled ? 'p-1 2xl:py-1 2xl:pl-1 2xl:pr-2.5' : 'py-1 pl-1 pr-2.5',
              )}
            >
              <UserAvatar username={username} avatarUrl={avatarUrl} size="xs" />
              <span
                className={cn(
                  'max-w-[110px] truncate font-mono text-[11px] text-foreground',
                  dynamicIslandEnabled && 'hidden 2xl:inline',
                )}
              >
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

        {/* Orbit Dynamic Island — Floating Top-Center Live Activities Pill */}
        <DynamicIsland
          enabled={dynamicIslandEnabled}
          suppressed={agentOpen || quickCaptureOpen || mobileMenuOpen}
          sidebarCollapsed={collapsed}
          calendarEvents={calendarEvents}
          isOnline={isOnline}
          isSyncing={isSyncing}
          onOpenQuickCapture={onOpenQuickCapture}
          onOpenAgent={onOpenAgent}
          onNavigate={onTabChange}
          onOpenPomodoroTab={onOpenPomodoroTab ?? (() => onTabChange('pomodoro'))}
        />

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          <div
            className={cn(
              'mx-auto w-full px-3.5 sm:px-5 md:px-8 lg:py-7',
              dynamicIslandEnabled ? 'pt-14 pb-6 lg:pt-7' : 'py-5',
              layoutMode === 'clean' ? 'max-w-5xl' : 'max-w-6xl',
              miniTimer?.visible && !hideMiniTimer && !dynamicIslandEnabled
                ? 'pb-[calc(9.5rem+env(safe-area-inset-bottom))] md:pb-10'
                : 'pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10',
            )}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Mini-Timer (superseded automatically when Dynamic Island is enabled) */}
      {miniTimer?.visible && !hideMiniTimer && !dynamicIslandEnabled && (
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

      {/* Mobile Menu Slide-Up Sheet (AI Agent + Công cụ + Cài đặt) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px] animate-overlay-in"
          />
          <div
            role="dialog"
            aria-label="Menu công cụ & AI Agent"
            data-testid="mobile-menu-sheet"
            className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 rounded-2xl border border-border bg-card/96 p-3 shadow-2xl backdrop-blur-md space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Công cụ &amp; Trợ lý
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Featured AI Agent Button */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)
                onOpenAgent()
              }}
              data-testid="mobile-menu-agent-btn"
              className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-primary/35 bg-primary/[0.10] px-3.5 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-primary/15 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="size-4 text-primary" />
                <span>Hub AI Agent</span>
              </span>
              <span className="hidden md:inline font-mono text-[10px] text-primary">Alt+A</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              {toolItems.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false)
                      onTabChange(item.id)
                    }}
                    className={cn(
                      'flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-primary/40 bg-primary/10 text-foreground'
                        : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className={cn('size-4 shrink-0', active && 'text-primary')} />
                    <span className="truncate">{item.shortLabel}</span>
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  onTabChange('settings')
                }}
                className={cn(
                  'flex min-h-[44px] items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'settings'
                    ? 'border-primary/40 bg-primary/10 text-foreground'
                    : 'border-border/80 bg-background/60 text-muted-foreground hover:text-foreground',
                )}
              >
                <Settings className={cn('size-4 shrink-0', activeTab === 'settings' && 'text-primary')} />
                <span className="truncate">Cài đặt</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  onOpenShortcuts()
                }}
                className="hidden md:flex min-h-[44px] items-center gap-2 rounded-xl border border-border/80 bg-background/60 px-3 py-2.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Keyboard className="size-4 shrink-0" />
                <span className="truncate">Phím tắt</span>
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-border/60 px-1 pt-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    !isOnline
                      ? 'bg-amber-500'
                      : isSyncing
                        ? 'bg-[var(--accent-secondary)] animate-pulse'
                        : 'bg-emerald-500',
                  )}
                />
                {!isOnline ? 'Ngoại tuyến' : isSyncing ? 'Đang đồng bộ...' : 'Đã đồng bộ'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false)
                  onSignOut()
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-destructive cursor-pointer"
              >
                <LogOut className="size-3.5" />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar — Strictly 4 Primary Tabs + 1 Menu/AI Trigger with safe-area bottom */}
      <nav
        aria-label="Điều hướng di động"
        data-testid="mobile-bottom-nav"
        className="fixed bottom-0 left-0 right-0 z-30 grid min-h-[3.75rem] grid-cols-5 border-t border-border bg-background/94 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id && !mobileMenuOpen
          const showBadge = item.id === 'todo' && todayCount > 0
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)
                onTabChange(item.id)
              }}
              className={cn(
                'relative flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors cursor-pointer',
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
                <span className="absolute right-[16%] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-mono text-[9px] font-semibold text-primary-foreground tabular-nums">
                  {todayCount > 99 ? '99+' : todayCount}
                </span>
              )}
            </button>
          )
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          data-testid="mobile-bottom-menu-btn"
          aria-expanded={mobileMenuOpen}
          className={cn(
            'relative flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] font-medium transition-colors cursor-pointer',
            mobileMenuOpen || isMenuTabActive ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {(mobileMenuOpen || isMenuTabActive) && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-3 right-3 h-0.5 rounded-b bg-primary"
            />
          )}
          <Menu
            className={cn(
              'size-4',
              (mobileMenuOpen || isMenuTabActive) && 'text-primary stroke-[2.25]',
            )}
          />
          <span className="truncate max-w-full">Menu</span>
        </button>
      </nav>
    </div>
  )
}
