import * as React from 'react'
import { AlertCircle, RefreshCw, Terminal } from 'lucide-react'
import type { NavTab, Task } from '@/db/types'
import { AppShell, type MiniTimerInfo } from '@/components/layout/AppShell'
import { useTheme } from '@/components/layout/ThemeProvider'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthContext'
import { AuthView } from '@/features/auth/AuthView'
import { useData } from '@/store/DataContext'
import { getTodayKey } from '@/lib/date'
import { isTaskInFilter } from '@/features/todo/taskUtils'
import { QuickCaptureDialog } from '@/features/todo/QuickCaptureDialog'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { FocusModeOverlay } from '@/features/pomodoro/FocusModeOverlay'
import { CommandCenterView } from '@/features/command-center/CommandCenterView'

const TodoView = React.lazy(() =>
  import('@/features/todo/TodoView').then((m) => ({ default: m.TodoView })),
)
const PomodoroView = React.lazy(() =>
  import('@/features/pomodoro/PomodoroView').then((m) => ({ default: m.PomodoroView })),
)
const StudyView = React.lazy(() =>
  import('@/features/study/StudyView').then((m) => ({ default: m.StudyView })),
)
const AiWorkbenchView = React.lazy(() =>
  import('@/features/ai-workbench/AiWorkbenchView').then((m) => ({ default: m.AiWorkbenchView })),
)
const SettingsView = React.lazy(() =>
  import('@/features/settings/SettingsView').then((m) => ({ default: m.SettingsView })),
)

function ViewFallback() {
  return (
    <div className="flex items-center justify-center py-16 font-mono text-xs uppercase tracking-widest text-muted-foreground">
      LOADING MODULE...
    </div>
  )
}

function AuthenticatedWorkspace() {
  const { username, signOut } = useAuth()
  const { theme } = useTheme()
  const {
    tasks,
    courses,
    sessions,
    timeBlocks,
    scratchpadNotes,
    aiTools,
    settings,
    loading,
    syncError,
    refreshData,
    setAiToolStatus,
    patchSettings,
  } = useData()

  const [activeTab, setActiveTab] = React.useState<NavTab>('dashboard')
  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false)

  const pomodoro = usePomodoro()
  const todayKey = getTodayKey()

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
          void setAiToolStatus(tool.id, 'ready')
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
  const inboxCount = React.useMemo(
    () => tasks.filter((t) => isTaskInFilter(t, 'inbox', todayKey)).length,
    [tasks, todayKey],
  )

  // Global keyboard shortcuts:
  // - Ctrl+K: Quick Capture & Command Palette
  // - Alt+1..Alt+9: Quick Launch first 9 Work Zone links in new tab
  // - 1..6: Switch main tabs (when not typing in inputs)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickCaptureOpen((prev) => !prev)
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

      if (e.key === '1') setActiveTab('dashboard')
      else if (e.key === '2') setActiveTab('todo')
      else if (e.key === '3') setActiveTab('pomodoro')
      else if (e.key === '4') setActiveTab('study')
      else if (e.key === '5') setActiveTab('ai')
      else if (e.key === '6') setActiveTab('settings')
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pomodoro.state.focusMode, settings.workLinks])

  const handleStartPomodoroForTask = (task: Task) => {
    void pomodoro.startForTask(task.id)
    setActiveTab('pomodoro')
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
          onOpenPomodoro: () => setActiveTab('pomodoro'),
          onOpenFocusMode: () => void pomodoro.setFocusMode(true),
        }
      : undefined

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onOpenQuickCapture={() => setQuickCaptureOpen(true)}
      onToggleTheme={() => void patchSettings({ theme: theme === 'dark' ? 'light' : 'dark' })}
      onSignOut={() => void signOut()}
      username={username}
      todayCount={todayCount}
      inboxCount={inboxCount}
      miniTimer={miniTimer}
    >
      {syncError && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div className="leading-relaxed">
              <strong>Lỗi đồng bộ Supabase:</strong> {syncError} — hãy đảm bảo bạn đã chạy{' '}
              <code className="font-mono">supabase/schema.sql</code> trong Supabase SQL Editor.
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
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Terminal className="size-6 animate-pulse text-muted-foreground" />
          <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            SYNCING WORKSPACE FOR @{username ?? 'USER'}...
          </p>
        </div>
      ) : (
        <React.Suspense fallback={<ViewFallback />}>
          {activeTab === 'dashboard' && (
            <CommandCenterView
              tasks={tasks}
              courses={courses}
              sessions={sessions}
              timeBlocks={timeBlocks}
              scratchpadNotes={scratchpadNotes}
              onNavigate={setActiveTab}
              onOpenQuickCapture={() => setQuickCaptureOpen(true)}
              onStartPomodoroForTask={handleStartPomodoroForTask}
            />
          )}

          {activeTab === 'todo' && (
            <TodoView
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
            <PomodoroView tasks={tasks} courses={courses} sessions={sessions} />
          )}

          {activeTab === 'study' && (
            <StudyView
              courses={courses}
              tasks={tasks}
              sessions={sessions}
              onStartPomodoroForTask={handleStartPomodoroForTask}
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
        courses={courses}
        onNavigate={setActiveTab}
        onOpenFocusMode={() => void pomodoro.setFocusMode(true)}
      />

      <FocusModeOverlay />
    </AppShell>
  )
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background text-foreground">
        <Terminal className="size-6 animate-pulse text-muted-foreground" />
        <p className="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
          INITIALIZING AUTH SESSION...
        </p>
      </div>
    )
  }

  if (!user) {
    return <AuthView />
  }

  return <AuthenticatedWorkspace />
}
