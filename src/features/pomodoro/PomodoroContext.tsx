import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { APP_STATE_KEYS, db, saveActivePomodoro } from '@/db/database'
import {
  DEFAULT_ACTIVE_POMODORO,
  type ActivePomodoroState,
  type PomodoroPhase,
  type PomodoroPreset,
  type Task,
} from '@/db/types'
import { useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import { formatClock, getTodayKey } from '@/lib/date'
import { playChime, unlockAudio } from '@/lib/sound'
import { createId } from '@/lib/utils'

interface PomodoroContextValue {
  state: ActivePomodoroState
  displayRemainingMs: number
  progressRatio: number
  selectedTask: Task | null
  selectTask: (taskId: string | null) => Promise<void>
  startForTask: (taskId: string) => Promise<void>
  start: () => Promise<void>
  pause: () => Promise<void>
  toggleStartPause: () => Promise<void>
  reset: () => Promise<void>
  switchPhase: (phase: PomodoroPhase) => Promise<void>
  applyPreset: (preset: PomodoroPreset, focusMinutes?: number, breakMinutes?: number) => Promise<void>
  completeNow: () => Promise<void>
  setFocusMode: (enabled: boolean) => Promise<void>
}

const PomodoroContext = React.createContext<PomodoroContextValue | null>(null)

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const { settings, patchSettings } = useTheme()
  const { toast } = useToast()

  const activeRow = useLiveQuery(() => db.appState.get(APP_STATE_KEYS.ACTIVE_POMODORO), [])
  const state: ActivePomodoroState = React.useMemo(() => {
    if (!activeRow || typeof activeRow.value !== 'object' || activeRow.value === null) {
      const focusMs = settings.focusMinutes * 60_000
      return {
        ...DEFAULT_ACTIVE_POMODORO,
        remainingMs: focusMs,
        plannedDurationMs: focusMs,
      }
    }
    return {
      ...DEFAULT_ACTIVE_POMODORO,
      ...(activeRow.value as Partial<ActivePomodoroState>),
    }
  }, [activeRow, settings.focusMinutes])

  const selectedTask =
    useLiveQuery(
      async () => (state.selectedTaskId ? db.tasks.get(state.selectedTaskId) : undefined),
      [state.selectedTaskId],
    ) ?? null

  const [now, setNow] = React.useState(() => Date.now())
  const completingSessionIdsRef = React.useRef<Set<string>>(new Set())

  // Smooth tick loop only when timer is running
  React.useEffect(() => {
    if (state.status !== 'running') return
    setNow(Date.now())
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 250)
    return () => window.clearInterval(interval)
  }, [state.status, state.endTimestamp])

  const displayRemainingMs = React.useMemo(() => {
    if (state.status === 'running' && state.endTimestamp) {
      return Math.max(0, state.endTimestamp - now)
    }
    return Math.max(0, state.remainingMs)
  }, [state.status, state.endTimestamp, state.remainingMs, now])

  const progressRatio = React.useMemo(() => {
    if (state.plannedDurationMs <= 0) return 0
    const elapsed = state.plannedDurationMs - displayRemainingMs
    return Math.min(1, Math.max(0, elapsed / state.plannedDurationMs))
  }, [state.plannedDurationMs, displayRemainingMs])

  // Sync browser tab title when running
  React.useEffect(() => {
    if (state.status === 'running') {
      const label = state.phase === 'focus' ? 'Tập trung' : 'Nghỉ'
      document.title = `${formatClock(displayRemainingMs)} • ${label} — Personal Hub`
    } else if (state.status === 'paused') {
      document.title = `Tạm dừng ${formatClock(displayRemainingMs)} — Personal Hub`
    } else {
      document.title = 'Personal Productivity Hub'
    }
  }, [state.status, state.phase, displayRemainingMs])

  const completePhase = React.useCallback(
    async (early: boolean) => {
      const currentPhase = state.phase
      const sessionId = state.sessionId ?? createId()

      if (completingSessionIdsRef.current.has(sessionId)) return
      completingSessionIdsRef.current.add(sessionId)

      try {
        const focusMs = settings.focusMinutes * 60_000
        const breakMs = settings.breakMinutes * 60_000

        if (currentPhase === 'focus') {
          let loggedTaskTitle: string | null = null
          let loggedMinutes = Math.max(1, Math.round(state.plannedDurationMs / 60_000))

          await db.transaction(
            'rw',
            db.tasks,
            db.pomodoroSessions,
            db.appState,
            async () => {
              // Idempotency guard so the exact same sessionId can never be logged twice
              const existingSession = await db.pomodoroSessions.get(sessionId)
              if (!existingSession) {
                const task = state.selectedTaskId
                  ? await db.tasks.get(state.selectedTaskId)
                  : undefined

                const plannedMinutes = Math.max(1, Math.round(state.plannedDurationMs / 60_000))
                const elapsedMs = Math.max(0, state.plannedDurationMs - displayRemainingMs)
                const actualMinutes = early
                  ? Math.max(1, Math.round(elapsedMs / 60_000))
                  : plannedMinutes

                loggedMinutes = actualMinutes
                loggedTaskTitle = task?.title ?? null

                await db.pomodoroSessions.add({
                  id: sessionId,
                  taskId: task?.id ?? null,
                  taskTitleSnapshot: task?.title ?? null,
                  courseId: task?.courseId ?? null,
                  categorySnapshot: task?.category ?? null,
                  mode: 'focus',
                  plannedMinutes,
                  actualMinutes,
                  completedAt: Date.now(),
                  dateKey: getTodayKey(),
                })

                if (task) {
                  await db.tasks.update(task.id, {
                    completedPomodoros: (task.completedPomodoros ?? 0) + 1,
                    updatedAt: Date.now(),
                  })
                }
              }

              const nextState: ActivePomodoroState = {
                sessionId: null,
                status: 'idle',
                phase: 'break',
                selectedTaskId: state.selectedTaskId,
                startedAt: null,
                endTimestamp: null,
                remainingMs: breakMs,
                plannedDurationMs: breakMs,
                focusMode: state.focusMode,
              }
              await db.appState.put({ key: APP_STATE_KEYS.ACTIVE_POMODORO, value: nextState })
            },
          )

          if (settings.soundEnabled) {
            playChime('focus-complete')
          }

          toast({
            title: 'Hoàn thành phiên tập trung!',
            description: loggedTaskTitle
              ? `Đã cộng +1 phiên (${loggedMinutes} phút) cho "${loggedTaskTitle}".`
              : `Đã ghi nhận ${loggedMinutes} phút tập trung vào IndexedDB.`,
            variant: 'success',
          })
        } else {
          const nextState: ActivePomodoroState = {
            sessionId: null,
            status: 'idle',
            phase: 'focus',
            selectedTaskId: state.selectedTaskId,
            startedAt: null,
            endTimestamp: null,
            remainingMs: focusMs,
            plannedDurationMs: focusMs,
            focusMode: state.focusMode,
          }
          await saveActivePomodoro(nextState)

          if (settings.soundEnabled) {
            playChime('break-complete')
          }

          toast({
            title: 'Hết giờ nghỉ giải lao',
            description: 'Sẵn sàng cho phiên tập trung tiếp theo!',
          })
        }
      } finally {
        window.setTimeout(() => {
          completingSessionIdsRef.current.delete(sessionId)
        }, 2000)
      }
    },
    [
      state.phase,
      state.sessionId,
      state.plannedDurationMs,
      state.selectedTaskId,
      state.focusMode,
      displayRemainingMs,
      settings.focusMinutes,
      settings.breakMinutes,
      settings.soundEnabled,
      toast,
    ],
  )

  // Detect natural countdown expiration (including after page reload)
  React.useEffect(() => {
    if (state.status === 'running' && state.endTimestamp && now >= state.endTimestamp) {
      void completePhase(false)
    }
  }, [state.status, state.endTimestamp, now, completePhase])

  const selectTask = React.useCallback(
    async (taskId: string | null) => {
      await saveActivePomodoro({
        ...state,
        selectedTaskId: taskId,
      })
    },
    [state],
  )

  const start = React.useCallback(async () => {
    unlockAudio()
    const baseRemaining =
      state.remainingMs > 0
        ? state.remainingMs
        : (state.phase === 'focus' ? settings.focusMinutes : settings.breakMinutes) * 60_000
    const planned =
      state.plannedDurationMs > 0 ? state.plannedDurationMs : baseRemaining
    const startTime = Date.now()

    await saveActivePomodoro({
      ...state,
      sessionId: state.sessionId ?? createId(),
      status: 'running',
      startedAt: state.startedAt ?? startTime,
      endTimestamp: startTime + baseRemaining,
      remainingMs: baseRemaining,
      plannedDurationMs: planned,
    })
  }, [state, settings.focusMinutes, settings.breakMinutes])

  const startForTask = React.useCallback(
    async (taskId: string) => {
      unlockAudio()
      const focusMs = settings.focusMinutes * 60_000
      const startTime = Date.now()

      // If already running this exact task in focus phase, keep current countdown
      if (state.status === 'running' && state.phase === 'focus' && state.selectedTaskId === taskId) {
        return
      }

      await saveActivePomodoro({
        sessionId: createId(),
        status: 'running',
        phase: 'focus',
        selectedTaskId: taskId,
        startedAt: startTime,
        endTimestamp: startTime + focusMs,
        remainingMs: focusMs,
        plannedDurationMs: focusMs,
        focusMode: state.focusMode,
      })
    },
    [settings.focusMinutes, state.status, state.phase, state.selectedTaskId, state.focusMode],
  )

  const pause = React.useCallback(async () => {
    if (state.status !== 'running') return
    const rem = state.endTimestamp ? Math.max(0, state.endTimestamp - Date.now()) : state.remainingMs
    await saveActivePomodoro({
      ...state,
      status: 'paused',
      endTimestamp: null,
      remainingMs: rem,
    })
  }, [state])

  const toggleStartPause = React.useCallback(async () => {
    if (state.status === 'running') {
      await pause()
    } else {
      await start()
    }
  }, [state.status, pause, start])

  const reset = React.useCallback(async () => {
    const durationMs =
      (state.phase === 'focus' ? settings.focusMinutes : settings.breakMinutes) * 60_000
    await saveActivePomodoro({
      ...state,
      sessionId: null,
      status: 'idle',
      startedAt: null,
      endTimestamp: null,
      remainingMs: durationMs,
      plannedDurationMs: durationMs,
    })
  }, [state, settings.focusMinutes, settings.breakMinutes])

  const switchPhase = React.useCallback(
    async (phase: PomodoroPhase) => {
      const durationMs =
        (phase === 'focus' ? settings.focusMinutes : settings.breakMinutes) * 60_000
      await saveActivePomodoro({
        ...state,
        sessionId: null,
        status: 'idle',
        phase,
        startedAt: null,
        endTimestamp: null,
        remainingMs: durationMs,
        plannedDurationMs: durationMs,
      })
    },
    [state, settings.focusMinutes, settings.breakMinutes],
  )

  const applyPreset = React.useCallback(
    async (preset: PomodoroPreset, customFocus?: number, customBreak?: number) => {
      const nextFocus =
        preset === '25-5'
          ? 25
          : preset === '50-10'
            ? 50
            : Math.min(180, Math.max(1, Math.round(customFocus ?? settings.focusMinutes)))
      const nextBreak =
        preset === '25-5'
          ? 5
          : preset === '50-10'
            ? 10
            : Math.min(60, Math.max(1, Math.round(customBreak ?? settings.breakMinutes)))

      await patchSettings({
        pomodoroPreset: preset,
        focusMinutes: nextFocus,
        breakMinutes: nextBreak,
      })

      if (state.status === 'idle') {
        const durationMs = (state.phase === 'focus' ? nextFocus : nextBreak) * 60_000
        await saveActivePomodoro({
          ...state,
          remainingMs: durationMs,
          plannedDurationMs: durationMs,
        })
      }
    },
    [patchSettings, settings.focusMinutes, settings.breakMinutes, state],
  )

  const completeNow = React.useCallback(async () => {
    await completePhase(true)
  }, [completePhase])

  const setFocusMode = React.useCallback(
    async (enabled: boolean) => {
      await saveActivePomodoro({
        ...state,
        focusMode: enabled,
      })
    },
    [state],
  )

  const value = React.useMemo<PomodoroContextValue>(
    () => ({
      state,
      displayRemainingMs,
      progressRatio,
      selectedTask,
      selectTask,
      startForTask,
      start,
      pause,
      toggleStartPause,
      reset,
      switchPhase,
      applyPreset,
      completeNow,
      setFocusMode,
    }),
    [
      state,
      displayRemainingMs,
      progressRatio,
      selectedTask,
      selectTask,
      startForTask,
      start,
      pause,
      toggleStartPause,
      reset,
      switchPhase,
      applyPreset,
      completeNow,
      setFocusMode,
    ],
  )

  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>
}

export function usePomodoro(): PomodoroContextValue {
  const ctx = React.useContext(PomodoroContext)
  if (!ctx) {
    throw new Error('usePomodoro must be used within PomodoroProvider')
  }
  return ctx
}
