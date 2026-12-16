import Dexie, { type EntityTable } from 'dexie'
import {
  DEFAULT_ACTIVE_POMODORO,
  DEFAULT_SETTINGS,
  type ActivePomodoroState,
  type AppSettings,
  type AppStateEntry,
  type Course,
  type PomodoroSession,
  type Task,
} from './types'

export class PersonalHubDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>
  courses!: EntityTable<Course, 'id'>
  pomodoroSessions!: EntityTable<PomodoroSession, 'id'>
  appState!: EntityTable<AppStateEntry, 'key'>

  constructor() {
    super('PersonalProductivityHubDB')
    this.version(1).stores({
      tasks: 'id, category, priority, dueDate, completed, courseId, createdAt',
      courses: 'id, type, deadline, createdAt',
      pomodoroSessions: 'id, taskId, courseId, mode, dateKey, completedAt',
      appState: 'key',
    })
  }
}

export const db = new PersonalHubDB()

export const APP_STATE_KEYS = {
  SETTINGS: 'settings',
  ACTIVE_POMODORO: 'activePomodoro',
} as const

export async function getSettings(): Promise<AppSettings> {
  const row = await db.appState.get(APP_STATE_KEYS.SETTINGS)
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return { ...DEFAULT_SETTINGS }
  }
  return { ...DEFAULT_SETTINGS, ...(row.value as Partial<AppSettings>) }
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings()
  const next: AppSettings = { ...current, ...patch }
  await db.appState.put({ key: APP_STATE_KEYS.SETTINGS, value: next })
  return next
}

export async function getActivePomodoro(): Promise<ActivePomodoroState> {
  const row = await db.appState.get(APP_STATE_KEYS.ACTIVE_POMODORO)
  if (!row || typeof row.value !== 'object' || row.value === null) {
    return { ...DEFAULT_ACTIVE_POMODORO }
  }
  return { ...DEFAULT_ACTIVE_POMODORO, ...(row.value as Partial<ActivePomodoroState>) }
}

export async function saveActivePomodoro(state: ActivePomodoroState): Promise<void> {
  await db.appState.put({ key: APP_STATE_KEYS.ACTIVE_POMODORO, value: state })
}
