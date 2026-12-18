import * as React from 'react'
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react'
import type { LayoutMode, NavTab, Task, ThemeMode } from '@/db/types'
import {
  AppShell,
  getNavTabsForLayout,
  type MiniTimerInfo,
} from '@/components/layout/AppShell'
import {
  AuthSessionSkeleton,
  WorkspaceSkeleton,
} from '@/components/layout/WorkspaceSkeleton'
import { KeyboardShortcutsDialog } from '@/components/layout/KeyboardShortcutsDialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthContext'
import { AuthView } from '@/features/auth/AuthView'
import { AvatarPickerDialog } from '@/features/auth/AvatarPickerDialog'
import { useToast } from '@/components/ui/toast'
import { useData } from '@/store/DataContext'
import { getTodayKey } from '@/lib/date'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { sendDesktopNotification } from '@/lib/sound'
import { isTaskInFilter } from '@/features/todo/taskUtils'
import { QuickCaptureDialog } from '@/features/todo/QuickCaptureDialog'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { FocusModeOverlay } from '@/features/pomodoro/FocusModeOverlay'
import { FocusAudioProvider } from '@/features/audio/FocusAudioContext'
import { FloatingAudioDock } from '@/features/audio/FloatingAudioDock'
import { AgentDrawer } from '@/features/agent/AgentDrawer'
import { CommandCenterView } from '@/features/command-center/CommandCenterView'
import { CleanDashboardView } from '@/features/command-center/CleanDashboardView'
import {
  ReminderBannerStack,
  useCalendarReminderEngine,
} from '@/features/calendar/ReminderEngine'
import { OnboardingModal } from '@/features/onboarding/OnboardingModal'
import { WeeklyWrappedDialog } from '@/features/analytics/WeeklyWrappedDialog'

import type { TasksSubTab } from '@/features/todo/TasksHubView'
import type { FocusSubTab } from '@/features/pomodoro/FocusHubView'
import type { StudyAnalyticsSubTab } from '@/features/study/StudyAnalyticsHubView'

const CalendarView = React.lazy(() =>
  import('@/features/calendar/CalendarView').then((m) => ({ default: m.CalendarView })),
)
const TasksHubView = React.lazy(() =>
  import('@/features/todo/TasksHubView').then((m) => ({ default: m.TasksHubView })),
)
const FocusHubView = React.lazy(() =>
  import('@/features/pomodoro/FocusHubView').then((m) => ({ default: m.FocusHubView })),
)
const StudyAnalyticsHubView = React.lazy(() =>
  import('@/features/study/StudyAnalyticsHubView').then((m) => ({
    default: m.StudyAnalyticsHubView,
  })),
)
const ScratchpadView = React.lazy(() =>
  import('@/features/command-center/ScratchpadView').then((m) => ({ default: m.ScratchpadView })),
)
const AiWorkbenchView = React.lazy(() =>
  import('@/features/ai-workbench/AiWorkbenchView').then((m) => ({ default: m.AiWorkbenchView })),
)
const SettingsView = React.lazy(() =>
  import('@/features/settings/SettingsView').then((m) => ({ default: m.SettingsView })),
)

function ViewFallback() {
  return <WorkspaceSkeleton />
}

function readInitialTabFromUrl(): NavTab {
  if (typeof window === 'undefined') return 'dashboard'
  try {
    const tab = new URLSearchParams(window.location.search).get('tab')
    if (tab === 'calendar') return 'calendar'
  } catch {
    // Ignore malformed URL
  }
  return 'dashboard'
}

function AuthenticatedWorkspace() {
  const { username, avatarUrl, hubName, displayHubName, updateHubName, signOut } = useAuth()
  const { toast } = useToast()
  const {
    tasks,
    courses,
    sessions,
    timeBlocks,
    scratchpadNotes,
    calendarEvents,
    aiTools,
    settings,
    loading,
    hasHydratedRemote,
    isOnline,
    isSyncing,
    syncError,
    refreshData,
    setAiToolStatus,
    patchSettings,
  } = useData()

  const [activeTab, setActiveTab] = React.useState<NavTab>(() => readInitialTabFromUrl())
  const [tasksSubTab, setTasksSubTab] = React.useState<TasksSubTab>('personal')
  const [focusSubTab, setFocusSubTab] = React.useState<FocusSubTab>('pomodoro')
  const [studySubTab, setStudySubTab] = React.useState<StudyAnalyticsSubTab>('study')
  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false)
  const [agentOpen, setAgentOpen] = React.useState(false)
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false)
  const [avatarPickerOpen, setAvatarPickerOpen] = React.useState(false)
  const [weeklyWrappedOpen, setWeeklyWrappedOpen] = React.useState(false)

  // Listen for Service Worker notification clicks while the app is already open
  React.useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get('tab') === 'calendar') {
        setActiveTab('calendar')
        params.delete('tab')
        const nextSearch = params.toString()
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
        window.history.replaceState({}, '', cleanUrl)
      }
    } catch {
      // Ignore history API issues
    }

    if (!('serviceWorker' in navigator)) return
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'OPEN_CALENDAR_TAB') {
        setActiveTab('calendar')
      }
    }
    navigator.serviceWorker.addEventListener('message', handleSwMessage)
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage)
    }
  }, [])

  const layoutMode = settings.layoutMode
  const pomodoro = usePomodoro()
  const reminderEngine = useCalendarReminderEngine(calendarEvents, settings.soundEnabled)
  const todayKey = getTodayKey()

  // Keep activeTab valid whenever user toggles between Clean Mode and Command Center
  React.useEffect(() => {
    const allowedTabs = getNavTabsForLayout(layoutMode).map((t) => t.id)
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab('dashboard')
    }
  }, [layoutMode, activeTab])

  // Background check to auto-reset expired AI tool cooldowns
  React.useEffect(() => {
    const checkExpired = () => {
      const now = Date.now()
      for (const tool of aiTools) {
        if (
          tool.status === 'cooldown' &&
          tool.cooldownUntil !== null &&
          now >= tool.cooldownUntil
        ) {
          void setAiToolStatus(tool.id, 'ready').then(() => {
            emitDynamicIslandAlert({
              kind: 'system',
              title: `${tool.name} đã hồi quota`,
              subtitle: 'Trạng thái đã tự động chuyển về Ready',
              actionTab: 'ai',
            })
            sendDesktopNotification(
              `${tool.name} đã hồi quota!`,
              'Trạng thái đã tự động chuyển về Ready.',
            )
          })
        }
      }
    }
    checkExpired()
    const id = window.setInterval(checkExpired, 15_000)
    return () => window.clearInterval(id)
  }, [aiTools, setAiToolStatus])

  const todayCount = React.useMemo(
    () => tasks.filter((t) => isTaskInFilter(t, 'today', todayKey)).length,
    [tasks, todayKey],
  )

  // Smart unified navigation: maps legacy /go targets directly to the matching Hub sub-tab
  const navigateTo = React.useCallback(
    (tab: NavTab) => {
      if (tab === 'collab') {
        setTasksSubTab('team')
        setActiveTab('todo')
        return
      }
      if (tab === 'telemetry') {
        setStudySubTab('stats')
        setActiveTab('study')
        return
      }
      const allowed = getNavTabsForLayout(layoutMode).map((t) => t.id)
      setActiveTab(allowed.includes(tab) ? tab : 'dashboard')
    },
    [layoutMode],
  )

  // Global keyboard shortcuts:
  // - Ctrl+K / Cmd+K: Quick Capture & Command Palette
  // - Alt+A: Toggle Hub AI Agent Drawer
  // - Alt+1..Alt+9: Quick Launch first 9 Work Zone links in new tab
  // - ?: Open Keyboard Shortcuts Dialog
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickCaptureOpen((prev) => !prev)
        return
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'a' || e.code === 'KeyA')) {
        e.preventDefault()
        setAgentOpen((prev) => !prev)
        return
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const digit =
          e.key >= '1' && e.key <= '9'
            ? e.key
            : e.code.startsWith('Digit') && e.code.slice(5) >= '1' && e.code.slice(5) <= '9'
              ? e.code.slice(5)
              : null
        if (digit) {
          const idx = Number(digit) - 1
          const item = settings.workLinks[idx]
          if (item) {
            e.preventDefault()
            window.open(item.url, '_blank', 'noopener,noreferrer')
            return
          }
        }
      }

      if (pomodoro.state.focusMode) return

      const target = e.target as HTMLElement | null
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return

      if (e.key === '?') {
        e.preventDefault()
        setShortcutsOpen((prev) => !prev)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pomodoro.state.focusMode, settings.workLinks])

  const handleStartPomodoroForTask = (task: Task) => {
    void pomodoro.startForTask(task.id)
    setFocusSubTab('pomodoro')
    setActiveTab(layoutMode === 'clean' ? 'dashboard' : 'pomodoro')
  }

  const handleStartCustomPomodoro = (minutes: number) => {
    void pomodoro.startCustomFocus(minutes)
    setFocusSubTab('pomodoro')
    setActiveTab(layoutMode === 'clean' ? 'dashboard' : 'pomodoro')
  }

  const handleLayoutModeChange = (nextMode: LayoutMode) => {
    void patchSettings({ layoutMode: nextMode })
  }

  const handleSelectTheme = (nextTheme: ThemeMode) => {
    void patchSettings({ theme: nextTheme })
  }

  const handleUpdateHubName = async (nextHubName: string | null) => {
    const res = await updateHubName(nextHubName)
    if (res.error) {
      toast({
        title: 'Không thể cập nhật tên Hub',
        description: res.error,
        variant: 'error',
      })
    } else {
      toast({
        title: nextHubName ? `Đã đổi tên Hub thành "${nextHubName}"` : 'Đã đặt lại tên Hub mặc định',
        variant: 'success',
      })
    }
    return res
  }

  const miniTimer: MiniTimerInfo | undefined =
    pomodoro.state.status !== 'idle'
      ? {
          visible: true,
          status: pomodoro.state.status,
          phase: pomodoro.state.phase,
          remainingMs: pomodoro.displayRemainingMs,
          taskTitle: pomodoro.selectedTask?.title ?? null,
          onTogglePause: () => void pomodoro.toggleStartPause(),
          onOpenPomodoro: () => {
            setFocusSubTab('pomodoro')
            setActiveTab(layoutMode === 'clean' ? 'dashboard' : 'pomodoro')
          },
          onOpenFocusMode: () => void pomodoro.setFocusMode(true),
        }
      : undefined

  const isViewingEmbeddedAudioPlayer =
    (activeTab === 'pomodoro' && focusSubTab === 'pomodoro') ||
    (layoutMode === 'clean' && activeTab === 'dashboard')

  return (
    <FocusAudioProvider>
      <AppShell
        activeTab={activeTab}
        layoutMode={layoutMode}
        onTabChange={navigateTo}
        onLayoutModeChange={handleLayoutModeChange}
        onSelectTheme={handleSelectTheme}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        quickCaptureOpen={quickCaptureOpen}
        onOpenAgent={() => setAgentOpen((prev) => !prev)}
        agentOpen={agentOpen}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenAvatarPicker={() => setAvatarPickerOpen(true)}
        onSignOut={() => void signOut()}
        onUpdateHubName={handleUpdateHubName}
        username={username}
        avatarUrl={avatarUrl}
        hubName={hubName}
        displayHubName={displayHubName}
        todayCount={todayCount}
        isOnline={isOnline}
        isSyncing={isSyncing}
        dynamicIslandEnabled={settings.dynamicIslandEnabled}
        calendarEvents={calendarEvents}
        onOpenPomodoroTab={() => {
          setFocusSubTab('pomodoro')
          setActiveTab(layoutMode === 'clean' ? 'dashboard' : 'pomodoro')
        }}
        miniTimer={miniTimer}
      >
      {!isOnline && (
        <div
          data-testid="offline-banner"
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="size-3.5 shrink-0" />
            <span className="leading-snug">
              Mất kết nối Internet — bạn vẫn có thể xem dữ liệu hiện tại, hệ thống sẽ tự đồng bộ khi có mạng lại.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void refreshData(true)}
            className="h-7 gap-1 px-2.5 text-xs shrink-0"
          >
            <RefreshCw className="size-3" />
            Thử lại
          </Button>
        </div>
      )}

      {syncError && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="leading-relaxed">
              <strong>Lỗi đồng bộ dữ liệu:</strong> {syncError}
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refreshData()}
            className="h-7 gap-1 text-xs shrink-0"
          >
            <RefreshCw className="size-3" />
            Thử lại
          </Button>
        </div>
      )}

      {loading && tasks.length === 0 && courses.length === 0 && timeBlocks.length === 0 ? (
        <WorkspaceSkeleton />
      ) : (
        <React.Suspense fallback={<ViewFallback />}>
          {activeTab === 'dashboard' &&
            (layoutMode === 'clean' ? (
              <CleanDashboardView
                tasks={tasks}
                courses={courses}
                sessions={sessions}
                timeBlocks={timeBlocks}
                calendarEvents={calendarEvents}
                onOpenQuickCapture={() => setQuickCaptureOpen(true)}
                onOpenWeeklyWrapped={() => setWeeklyWrappedOpen(true)}
                onStartPomodoroForTask={handleStartPomodoroForTask}
              />
            ) : (
              <CommandCenterView
                tasks={tasks}
                courses={courses}
                sessions={sessions}
                timeBlocks={timeBlocks}
                calendarEvents={calendarEvents}
                scratchpadNotes={scratchpadNotes}
                onNavigate={navigateTo}
                onOpenQuickCapture={() => setQuickCaptureOpen(true)}
                onOpenWeeklyWrapped={() => setWeeklyWrappedOpen(true)}
                onStartPomodoroForTask={handleStartPomodoroForTask}
              />
            ))}

          {activeTab === 'calendar' && (
            <CalendarView
              events={calendarEvents}
              onTriggerTestReminder={reminderEngine.triggerTestReminder}
            />
          )}

          {activeTab === 'todo' && (
            <TasksHubView
              subTab={tasksSubTab}
              onSubTabChange={setTasksSubTab}
              tasks={tasks}
              courses={courses}
              activePomodoroTaskId={
                pomodoro.state.status !== 'idle' ? pomodoro.state.selectedTaskId : null
              }
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
              onStartPomodoroForTask={handleStartPomodoroForTask}
            />
          )}

          {activeTab === 'pomodoro' && (
            <FocusHubView
              subTab={focusSubTab}
              onSubTabChange={setFocusSubTab}
              tasks={tasks}
              courses={courses}
              sessions={sessions}
            />
          )}

          {activeTab === 'study' && (
            <StudyAnalyticsHubView
              subTab={studySubTab}
              onSubTabChange={setStudySubTab}
              courses={courses}
              tasks={tasks}
              sessions={sessions}
              onStartPomodoroForTask={handleStartPomodoroForTask}
            />
          )}

          {activeTab === 'scratchpad' && (
            <ScratchpadView
              notes={scratchpadNotes}
              pomodoroStatus={pomodoro.state.status}
              pomodoroPhase={pomodoro.state.phase}
            />
          )}

          {activeTab === 'ai' && <AiWorkbenchView tools={aiTools} />}

          {activeTab === 'settings' && (
            <SettingsView
              taskCount={tasks.length}
              courseCount={courses.length}
              sessionCount={sessions.length}
              timeBlockCount={timeBlocks.length}
              scratchpadCount={scratchpadNotes.length}
              aiToolCount={aiTools.length}
            />
          )}
        </React.Suspense>
      )}

      <QuickCaptureDialog
        open={quickCaptureOpen}
        onOpenChange={setQuickCaptureOpen}
        tasks={tasks}
        courses={courses}
        scratchpadNotes={scratchpadNotes}
        onNavigate={navigateTo}
        onOpenFocusMode={() => void pomodoro.setFocusMode(true)}
        onStartPomodoroForTask={handleStartPomodoroForTask}
        onStartCustomPomodoro={handleStartCustomPomodoro}
        onOpenWeeklyWrapped={() => {
          setStudySubTab('wrapped')
          setActiveTab('study')
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />

      <AvatarPickerDialog open={avatarPickerOpen} onOpenChange={setAvatarPickerOpen} />

      <WeeklyWrappedDialog
        open={weeklyWrappedOpen}
        onOpenChange={setWeeklyWrappedOpen}
        sessions={sessions}
        tasks={tasks}
        courses={courses}
      />

      <OnboardingModal
        open={hasHydratedRemote && !loading && !settings.onboardingCompleted}
        username={username}
      />

      <ReminderBannerStack
        alerts={reminderEngine.alerts}
        onDismiss={reminderEngine.dismissAlert}
        onSnooze5m={reminderEngine.snoozeAlert5m}
      />

      <FocusModeOverlay />

      <FloatingAudioDock
        visible={
          !settings.dynamicIslandEnabled &&
          !pomodoro.state.focusMode &&
          !isViewingEmbeddedAudioPlayer
        }
        hasMobileMiniTimer={Boolean(
          miniTimer?.visible && !isViewingEmbeddedAudioPlayer && !settings.dynamicIslandEnabled,
        )}
        onOpenAudioPanel={() => {
          setFocusSubTab('pomodoro')
          setActiveTab(layoutMode === 'clean' ? 'dashboard' : 'pomodoro')
        }}
      />

      <AgentDrawer
        open={agentOpen}
        onOpenChange={setAgentOpen}
        onOpenSettings={() => setActiveTab('settings')}
      />
    </AppShell>
    </FocusAudioProvider>
  )
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return <AuthSessionSkeleton />
  }

  if (!user) {
    return <AuthView />
  }

  return <AuthenticatedWorkspace />
}
