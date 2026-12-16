import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, ensureDefaultAiTools } from '@/db/database'
import { setAiToolStatus } from '@/db/mutations'
import type { NavTab, Task } from '@/db/types'
import { AppShell, type MiniTimerInfo } from '@/components/layout/AppShell'
import { getTodayKey } from '@/lib/date'
import { isTaskInFilter } from '@/features/todo/taskUtils'
import { TodoView } from '@/features/todo/TodoView'
import { QuickCaptureDialog } from '@/features/todo/QuickCaptureDialog'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { PomodoroView } from '@/features/pomodoro/PomodoroView'
import { FocusModeOverlay } from '@/features/pomodoro/FocusModeOverlay'
import { StudyView } from '@/features/study/StudyView'
import { SettingsView } from '@/features/settings/SettingsView'
import { CommandCenterView } from '@/features/command-center/CommandCenterView'
import { WORK_LAUNCH_ITEMS } from '@/features/command-center/launchConfig'
import { AiWorkbenchView } from '@/features/ai-workbench/AiWorkbenchView'

export default function App() {
  const [activeTab, setActiveTab] = React.useState<NavTab>('dashboard')
  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false)

  // Ensure default 4 AI tools exist on first launch
  React.useEffect(() => {
    void ensureDefaultAiTools()
  }, [])

  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? []
  const courses = useLiveQuery(() => db.courses.toArray(), []) ?? []
  const sessions = useLiveQuery(() => db.pomodoroSessions.toArray(), []) ?? []
  const timeBlocks = useLiveQuery(() => db.timeBlocks.toArray(), []) ?? []
  const scratchpadNotes = useLiveQuery(() => db.scratchpadNotes.toArray(), []) ?? []
  const aiTools = useLiveQuery(() => db.aiTools.toArray(), []) ?? []

  // Background check to auto-reset expired AI tool cooldowns even when outside AI Workbench tab
  React.useEffect(() => {
    const checkExpired = () => {
      const now = Date.now()
      for (const tool of aiTools) {
        if (tool.status === 'cooldown' && tool.cooldownUntil !== null && now >= tool.cooldownUntil) {
          void setAiToolStatus(tool.id, 'ready')
        }
      }
    }
    checkExpired()
    const id = window.setInterval(checkExpired, 15_000)
    return () => window.clearInterval(id)
  }, [aiTools])

  const pomodoro = usePomodoro()
  const todayKey = getTodayKey()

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
  // - Alt+1..Alt+4: Quick Launch Work URLs in new tab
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
          e.key >= '1' && e.key <= '4'
            ? e.key
            : e.code.startsWith('Digit')
              ? e.code.slice(5)
              : null
        if (digit) {
          const item = WORK_LAUNCH_ITEMS.find((entry) => entry.shortcutDigit === digit)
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
  }, [pomodoro.state.focusMode])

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
      todayCount={todayCount}
      inboxCount={inboxCount}
      miniTimer={miniTimer}
    >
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
