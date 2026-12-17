import type { PomodoroPhase } from '@/db/types'

type StartGestureListener = (phase: PomodoroPhase) => void

const startGestureListeners = new Set<StartGestureListener>()

/**
 * Allows FocusAudioProvider to unlock Web Audio & YouTube playback synchronously
 * inside the exact click stack of Pomodoro's Start buttons (before any async await),
 * satisfying strict browser autoplay policies.
 */
export function subscribePomodoroStartGesture(listener: StartGestureListener): () => void {
  startGestureListeners.add(listener)
  return () => {
    startGestureListeners.delete(listener)
  }
}

export function emitPomodoroStartGesture(phase: PomodoroPhase): void {
  for (const listener of startGestureListeners) {
    try {
      listener(phase)
    } catch {
      // Never let audio hook errors interfere with Pomodoro timer controls
    }
  }
}
