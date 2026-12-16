import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/database'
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

export default function App() {
  const [activeTab, setActiveTab] = React.useState<NavTab>('todo')
  const [quickCaptureOpen, setQuickCaptureOpen] = React.useState(false)

  const tasks = useLiveQuery(() => db.tasks.toArray(), []) ?? []
  const courses = useLiveQuery(() => db.courses.toArray(), []) ?? []
  const sessions = useLiveQuery(() => db.pomodoroSessions.toArray(), []) ?? []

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

  // Global keyboard shortcuts (Ctrl+K for Quick Capture, 1-4 for navigation)
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuickCaptureOpen((prev) => !prev)
        return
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

      if (e.key === '1') setActiveTab('todo')
      else if (e.key === '2') setActiveTab('pomodoro')
      else if (e.key === '3') setActiveTab('study')
      else if (e.key === '4') setActiveTab('settings')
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

      {activeTab === 'settings' && (
        <SettingsView
          taskCount={tasks.length}
          courseCount={courses.length}
          sessionCount={sessions.length}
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
