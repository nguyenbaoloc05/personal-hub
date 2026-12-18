import * as React from 'react'
import type {
  ActivePomodoroState,
  PomodoroPhase,
  PomodoroPreset,
  Task,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { useAuth } from '@/features/auth/AuthContext'
import { useToast } from '@/components/ui/toast'
import { formatClock, getTodayKey } from '@/lib/date'
import { formatHubDocumentTitle } from '@/lib/hubName'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { emitPomodoroStartGesture } from '@/lib/focusAudioBridge'
import { playChime, sendDesktopNotification, unlockAudio } from '@/lib/sound'
import { createId } from '@/lib/utils'

interface PomodoroContextValue {
  state: ActivePomodoroState
  displayRemainingMs: number
  progressRatio: number
  selectedTask: Task | null
  selectTask: (taskId: string | null) => Promise<void>
  startForTask: (taskId: string) => Promise<void>
  startCustomFocus: (minutes: number, taskId?: string | null) => Promise<void>
  start: () => Promise<void>
  pause: () => Promise<void>
  toggleStartPause: () => Promise<void>
  reset: () => Promise<void>
  extendMinutes: (minutes: number) => Promise<void>
  switchPhase: (phase: PomodoroPhase) => Promise<void>
  applyPreset: (
    preset: PomodoroPreset,
    focusMinutes?: number,
    breakMinutes?: number,
  ) => Promise<void>
  completeNow: () => Promise<void>
  setFocusMode: (enabled: boolean) => Promise<void>
}

const PomodoroContext = React.createContext<PomodoroContextValue | null>(null)

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const {
    tasks,
    settings,
    activePomodoro: state,
    patchSettings,
    saveActivePomodoro,
    recordFocusPomodoroSession,
  } = useData()
  const { displayHubName } = useAuth()
  const { toast } = useToast()

  const selectedTask = React.useMemo(
    () => (state.selectedTaskId ? tasks.find((t) => t.id === state.selectedTaskId) ?? null : null),
    [tasks, state.selectedTaskId],
  )

  const [now, setNow] = React.useState(() => Date.now())
  const completingSessionIdsRef = React.useRef<Set<string>>(new Set())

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

  React.useEffect(() => {
    document.title = formatHubDocumentTitle(displayHubName, {
      status: state.status,
      phase: state.phase,
      clock: formatClock(displayRemainingMs),
    })
  }, [state.status, state.phase, displayRemainingMs, displayHubName])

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
          const plannedMinutes = Math.max(1, Math.round(state.plannedDurationMs / 60_000))
          const elapsedMs = Math.max(0, state.plannedDurationMs - displayRemainingMs)
          const actualMinutes = early
            ? Math.max(1, Math.round(elapsedMs / 60_000))
            : plannedMinutes

          await recordFocusPomodoroSession({
            id: sessionId,
            taskId: selectedTask?.id ?? null,
            taskTitleSnapshot: selectedTask?.title ?? null,
            courseId: selectedTask?.courseId ?? null,
            categorySnapshot: selectedTask?.category ?? null,
            mode: 'focus',
            plannedMinutes,
            actualMinutes,
            completedAt: Date.now(),
            dateKey: getTodayKey(),
          })

          await saveActivePomodoro({
            sessionId: null,
            status: 'idle',
            phase: 'break',
            selectedTaskId: state.selectedTaskId,
            startedAt: null,
            endTimestamp: null,
            remainingMs: breakMs,
            plannedDurationMs: breakMs,
            focusMode: state.focusMode,
          })

          if (settings.soundEnabled) {
            playChime('focus-complete')
          }

          sendDesktopNotification(
            'Hoàn thành phiên tập trung!',
            selectedTask
              ? `+${actualMinutes} phút cho "${selectedTask.title}". Chuyển sang nghỉ giải lao nhé!`
              : `Đã hoàn thành ${actualMinutes} phút tập trung. Nghỉ giải lao thôi!`,
          )

          emitDynamicIslandAlert({
            kind: 'pomodoro',
            title: 'Hoàn thành phiên Focus!',
            subtitle: selectedTask
              ? `+${actualMinutes}p • ${selectedTask.title}`
              : `+${actualMinutes} phút tập trung • Nghỉ giải lao nhé!`,
          })

          toast({
            title: 'Hoàn thành phiên tập trung!',
            description: selectedTask
              ? `Đã cộng +1 phiên (${actualMinutes} phút) cho "${selectedTask.title}".`
              : `Đã lưu ${actualMinutes} phút tập trung vào tài khoản.`,
            variant: 'success',
          })
        } else {
          await saveActivePomodoro({
            sessionId: null,
            status: 'idle',
            phase: 'focus',
            selectedTaskId: state.selectedTaskId,
            startedAt: null,
            endTimestamp: null,
            remainingMs: focusMs,
            plannedDurationMs: focusMs,
            focusMode: state.focusMode,
          })

          if (settings.soundEnabled) {
            playChime('break-complete')
          }

          sendDesktopNotification(
            'Hết giờ nghỉ giải lao',
            'Sẵn sàng quay lại phiên tập trung tiếp theo!',
          )

          emitDynamicIslandAlert({
            kind: 'pomodoro',
            title: 'Hết giờ nghỉ giải lao',
            subtitle: 'Sẵn sàng cho phiên tập trung tiếp theo!',
          })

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
      selectedTask,
      settings.focusMinutes,
      settings.breakMinutes,
      settings.soundEnabled,
      recordFocusPomodoroSession,
      saveActivePomodoro,
      toast,
    ],
  )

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
    [state, saveActivePomodoro],
  )

  const start = React.useCallback(async () => {
    unlockAudio()
    emitPomodoroStartGesture(state.phase)
    const baseRemaining =
      state.remainingMs > 0
        ? state.remainingMs
        : (state.phase === 'focus' ? settings.focusMinutes : settings.breakMinutes) * 60_000
    const planned = state.plannedDurationMs > 0 ? state.plannedDurationMs : baseRemaining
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
  }, [state, settings.focusMinutes, settings.breakMinutes, saveActivePomodoro])

  const startForTask = React.useCallback(
    async (taskId: string) => {
      unlockAudio()
      emitPomodoroStartGesture('focus')
      const focusMs = settings.focusMinutes * 60_000
      const startTime = Date.now()

      if (
        state.status === 'running' &&
        state.phase === 'focus' &&
        state.selectedTaskId === taskId
      ) {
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
    [
      settings.focusMinutes,
      state.status,
      state.phase,
      state.selectedTaskId,
      state.focusMode,
      saveActivePomodoro,
    ],
  )

  const startCustomFocus = React.useCallback(
    async (minutes: number, taskId?: string | null) => {
      unlockAudio()
      emitPomodoroStartGesture('focus')
      const clamped = Math.min(180, Math.max(1, Math.round(minutes)))
      const durationMs = clamped * 60_000
      const startTime = Date.now()
      const nextTaskId = taskId !== undefined ? taskId : state.selectedTaskId

      await saveActivePomodoro({
        sessionId: createId(),
        status: 'running',
        phase: 'focus',
        selectedTaskId: nextTaskId,
        startedAt: startTime,
        endTimestamp: startTime + durationMs,
        remainingMs: durationMs,
        plannedDurationMs: durationMs,
        focusMode: state.focusMode,
      })

      toast({
        title: `Bắt đầu phiên Focus ${clamped} phút`,
        description: 'Chúc bạn tập trung sâu — Break Zone đã tự động khóa.',
        variant: 'success',
      })
    },
    [state.selectedTaskId, state.focusMode, saveActivePomodoro, toast],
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
  }, [state, saveActivePomodoro])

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
  }, [state, settings.focusMinutes, settings.breakMinutes, saveActivePomodoro])

  const extendMinutes = React.useCallback(
    async (minutes: number) => {
      const deltaMs = minutes * 60_000
      if (state.status === 'running' && state.endTimestamp) {
        const nextEnd = state.endTimestamp + deltaMs
        const nextRemaining = Math.max(0, nextEnd - Date.now())
        await saveActivePomodoro({
          ...state,
          endTimestamp: nextEnd,
          remainingMs: nextRemaining,
          plannedDurationMs: state.plannedDurationMs + deltaMs,
        })
      } else {
        await saveActivePomodoro({
          ...state,
          remainingMs: state.remainingMs + deltaMs,
          plannedDurationMs: state.plannedDurationMs + deltaMs,
        })
      }
      toast({
        title: `Đã gia hạn thêm +${minutes} phút`,
        description: state.phase === 'focus' ? 'Giữ vững nhịp Deep Work!' : 'Thêm chút thời gian nghỉ ngơi.',
      })
    },
    [state, saveActivePomodoro, toast],
  )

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
    [state, settings.focusMinutes, settings.breakMinutes, saveActivePomodoro],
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
    [patchSettings, settings.focusMinutes, settings.breakMinutes, state, saveActivePomodoro],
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
    [state, saveActivePomodoro],
  )

  const value = React.useMemo<PomodoroContextValue>(
    () => ({
      state,
      displayRemainingMs,
      progressRatio,
      selectedTask,
      selectTask,
      startForTask,
      startCustomFocus,
      start,
      pause,
      toggleStartPause,
      reset,
      extendMinutes,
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
      startCustomFocus,
      start,
      pause,
      toggleStartPause,
      reset,
      extendMinutes,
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
