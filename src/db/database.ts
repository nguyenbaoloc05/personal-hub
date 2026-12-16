import Dexie, { type EntityTable } from 'dexie'
import {
  DEFAULT_ACTIVE_POMODORO,
  DEFAULT_SETTINGS,
  type ActivePomodoroState,
  type AiTool,
  type AppSettings,
  type AppStateEntry,
  type Course,
  type PomodoroSession,
  type ScratchpadNote,
  type Task,
  type TimeBlock,
} from './types'
import { createId } from '@/lib/utils'

export class PersonalHubDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>
  courses!: EntityTable<Course, 'id'>
  pomodoroSessions!: EntityTable<PomodoroSession, 'id'>
  appState!: EntityTable<AppStateEntry, 'key'>
  timeBlocks!: EntityTable<TimeBlock, 'id'>
  scratchpadNotes!: EntityTable<ScratchpadNote, 'id'>
  aiTools!: EntityTable<AiTool, 'id'>

  constructor() {
    super('PersonalProductivityHubDB')
    this.version(1).stores({
      tasks: 'id, category, priority, dueDate, completed, courseId, createdAt',
      courses: 'id, type, deadline, createdAt',
      pomodoroSessions: 'id, taskId, courseId, mode, dateKey, completedAt',
      appState: 'key',
    })
    this.version(2).stores({
      tasks: 'id, category, priority, dueDate, completed, courseId, createdAt',
      courses: 'id, type, deadline, createdAt',
      pomodoroSessions: 'id, taskId, courseId, mode, dateKey, completedAt',
      appState: 'key',
      timeBlocks: 'id, dateKey, startTime, endTime, category, createdAt',
      scratchpadNotes: 'id, updatedAt, createdAt',
    })
    this.version(3).stores({
      tasks: 'id, category, priority, dueDate, completed, courseId, createdAt',
      courses: 'id, type, deadline, createdAt',
      pomodoroSessions: 'id, taskId, courseId, mode, dateKey, completedAt',
      appState: 'key',
      timeBlocks: 'id, dateKey, startTime, endTime, category, createdAt',
      scratchpadNotes: 'id, updatedAt, createdAt',
      aiTools: 'id, status, cooldownUntil, createdAt',
    })
  }
}

export const db = new PersonalHubDB()

export const APP_STATE_KEYS = {
  SETTINGS: 'settings',
  ACTIVE_POMODORO: 'activePomodoro',
  AI_PROMPT_DRAFT: 'aiPromptDraft',
  AI_TOOLS_INITIALIZED: 'aiToolsInitialized',
} as const

export const DEFAULT_AI_TOOL_SEEDS: Array<{ name: string; note: string }> = [
  { name: 'ChatGPT', note: 'Coding & quick Q&A' },
  { name: 'Gemini', note: 'Long-context & research' },
  { name: 'Antigravity', note: 'Agentic workspace IDE' },
  { name: 'Claude', note: 'Architecture & refactoring' },
]

export async function ensureDefaultAiTools(): Promise<void> {
  await db.transaction('rw', db.aiTools, db.appState, async () => {
    const initialized = await db.appState.get(APP_STATE_KEYS.AI_TOOLS_INITIALIZED)
    if (initialized?.value === true) return

    const count = await db.aiTools.count()
    if (count === 0) {
      const now = Date.now()
      const defaults: AiTool[] = DEFAULT_AI_TOOL_SEEDS.map((item, idx) => ({
        id: createId(),
        name: item.name,
        note: item.note,
        status: 'ready',
        cooldownUntil: null,
        cooldownLabel: null,
        createdAt: now + idx,
        updatedAt: now + idx,
      }))
      await db.aiTools.bulkAdd(defaults)
    }

    await db.appState.put({ key: APP_STATE_KEYS.AI_TOOLS_INITIALIZED, value: true })
  })
}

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
