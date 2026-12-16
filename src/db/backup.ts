import { APP_STATE_KEYS, db, getSettings } from './database'
import {
  COURSE_COLORS,
  COURSE_TYPES,
  DEFAULT_ACTIVE_POMODORO,
  DEFAULT_AI_PROMPT_DRAFT,
  DEFAULT_SETTINGS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type AiPromptDraft,
  type AiTool,
  type AppSettings,
  type BackupPayload,
  type Course,
  type PomodoroSession,
  type ScratchpadNote,
  type Task,
  type TimeBlock,
} from './types'

export const BACKUP_SCHEMA_VERSION = 3

export async function createBackupPayload(): Promise<BackupPayload> {
  const [tasks, courses, pomodoroSessions, timeBlocks, scratchpadNotes, aiTools, draftRow, settings] =
    await Promise.all([
      db.tasks.toArray(),
      db.courses.toArray(),
      db.pomodoroSessions.toArray(),
      db.timeBlocks.toArray(),
      db.scratchpadNotes.toArray(),
      db.aiTools.toArray(),
      db.appState.get(APP_STATE_KEYS.AI_PROMPT_DRAFT),
      getSettings(),
    ])

  const aiPromptDraft: AiPromptDraft =
    draftRow && typeof draftRow.value === 'object' && draftRow.value !== null
      ? { ...DEFAULT_AI_PROMPT_DRAFT, ...(draftRow.value as Partial<AiPromptDraft>) }
      : { ...DEFAULT_AI_PROMPT_DRAFT }

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    app: 'personal-productivity-hub',
    exportedAt: new Date().toISOString(),
    data: {
      tasks,
      courses,
      pomodoroSessions,
      timeBlocks,
      scratchpadNotes,
      aiTools,
      aiPromptDraft,
      settings,
    },
  }
}

export async function exportDataAsJsonFile(): Promise<void> {
  const payload = await createBackupPayload()
  const json = JSON.stringify(payload, null, 2)
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const stamp = new Date().toISOString().slice(0, 10)

  const link = document.createElement('a')
  link.href = url
  link.download = `personal-hub-backup-${stamp}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizeTask(raw: unknown): Task | null {
  if (!isObject(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.title !== 'string') return null
  const category = TASK_CATEGORIES.includes(raw.category as Task['category'])
    ? (raw.category as Task['category'])
    : 'Cá nhân'
  const priority = TASK_PRIORITIES.includes(raw.priority as Task['priority'])
    ? (raw.priority as Task['priority'])
    : 'P3'

  const subtasks = Array.isArray(raw.subtasks)
    ? raw.subtasks
        .filter(
          (s): s is Record<string, unknown> =>
            isObject(s) && typeof s.id === 'string' && typeof s.title === 'string',
        )
        .map((s) => ({
          id: s.id as string,
          title: s.title as string,
          completed: Boolean(s.completed),
        }))
    : []

  const now = Date.now()
  return {
    id: raw.id,
    title: raw.title,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    category,
    priority,
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : null,
    completed: Boolean(raw.completed),
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : null,
    subtasks,
    courseId: typeof raw.courseId === 'string' ? raw.courseId : null,
    completedPomodoros:
      typeof raw.completedPomodoros === 'number' && Number.isFinite(raw.completedPomodoros)
        ? Math.max(0, Math.floor(raw.completedPomodoros))
        : 0,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  }
}

function sanitizeCourse(raw: unknown): Course | null {
  if (!isObject(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null
  const type = COURSE_TYPES.includes(raw.type as Course['type'])
    ? (raw.type as Course['type'])
    : 'Môn học'
  const color = COURSE_COLORS.includes(raw.color as Course['color'])
    ? (raw.color as Course['color'])
    : 'indigo'

  const milestones = Array.isArray(raw.milestones)
    ? raw.milestones
        .filter(
          (m): m is Record<string, unknown> =>
            isObject(m) && typeof m.id === 'string' && typeof m.title === 'string',
        )
        .map((m) => ({
          id: m.id as string,
          title: m.title as string,
          completed: Boolean(m.completed),
        }))
    : []

  const now = Date.now()
  return {
    id: raw.id,
    name: raw.name,
    code: typeof raw.code === 'string' ? raw.code : '',
    type,
    color,
    deadline: typeof raw.deadline === 'string' ? raw.deadline : null,
    progressMode: raw.progressMode === 'manual' ? 'manual' : 'auto',
    manualProgress:
      typeof raw.manualProgress === 'number' && Number.isFinite(raw.manualProgress)
        ? Math.min(100, Math.max(0, Math.round(raw.manualProgress)))
        : 0,
    milestones,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  }
}

function sanitizeSession(raw: unknown): PomodoroSession | null {
  if (!isObject(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.dateKey !== 'string') return null
  return {
    id: raw.id,
    taskId: typeof raw.taskId === 'string' ? raw.taskId : null,
    taskTitleSnapshot: typeof raw.taskTitleSnapshot === 'string' ? raw.taskTitleSnapshot : null,
    courseId: typeof raw.courseId === 'string' ? raw.courseId : null,
    categorySnapshot: TASK_CATEGORIES.includes(raw.categorySnapshot as Task['category'])
      ? (raw.categorySnapshot as Task['category'])
      : null,
    mode: raw.mode === 'break' ? 'break' : 'focus',
    plannedMinutes:
      typeof raw.plannedMinutes === 'number' && raw.plannedMinutes > 0 ? raw.plannedMinutes : 25,
    actualMinutes:
      typeof raw.actualMinutes === 'number' && raw.actualMinutes >= 0 ? raw.actualMinutes : 25,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : Date.now(),
    dateKey: raw.dateKey,
  }
}

const TIME_RE = /^\d{2}:\d{2}$/

function sanitizeTimeBlock(raw: unknown): TimeBlock | null {
  if (!isObject(raw)) return null
  if (
    typeof raw.id !== 'string' ||
    typeof raw.dateKey !== 'string' ||
    typeof raw.title !== 'string' ||
    typeof raw.startTime !== 'string' ||
    typeof raw.endTime !== 'string'
  ) {
    return null
  }
  if (!TIME_RE.test(raw.startTime) || !TIME_RE.test(raw.endTime)) return null
  const category = TASK_CATEGORIES.includes(raw.category as Task['category'])
    ? (raw.category as Task['category'])
    : 'Đồ án'
  const now = Date.now()
  return {
    id: raw.id,
    dateKey: raw.dateKey,
    title: raw.title,
    startTime: raw.startTime,
    endTime: raw.endTime,
    category,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  }
}

function sanitizeScratchpadNote(raw: unknown): ScratchpadNote | null {
  if (!isObject(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.content !== 'string') return null
  const now = Date.now()
  return {
    id: raw.id,
    content: raw.content,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  }
}

function sanitizeAiTool(raw: unknown): AiTool | null {
  if (!isObject(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null
  const status =
    raw.status === 'low' || raw.status === 'cooldown' ? raw.status : 'ready'
  const now = Date.now()
  return {
    id: raw.id,
    name: raw.name,
    note: typeof raw.note === 'string' ? raw.note : '',
    status,
    cooldownUntil: typeof raw.cooldownUntil === 'number' ? raw.cooldownUntil : null,
    cooldownLabel: typeof raw.cooldownLabel === 'string' ? raw.cooldownLabel : null,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
  }
}

export interface ParsedBackup {
  tasks: Task[]
  courses: Course[]
  pomodoroSessions: PomodoroSession[]
  timeBlocks: TimeBlock[]
  scratchpadNotes: ScratchpadNote[]
  aiTools: AiTool[]
  aiPromptDraft?: AiPromptDraft
  settings?: AppSettings
}

export function parseAndValidateBackup(jsonText: string): ParsedBackup {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new Error('File không phải định dạng JSON hợp lệ.')
  }

  if (!isObject(parsed) || !isObject(parsed.data)) {
    throw new Error('Cấu trúc file backup không hợp lệ (thiếu trường data).')
  }

  const data = parsed.data
  if (
    !Array.isArray(data.tasks) ||
    !Array.isArray(data.courses) ||
    !Array.isArray(data.pomodoroSessions)
  ) {
    throw new Error('File backup thiếu danh sách tasks, courses hoặc pomodoroSessions.')
  }

  const tasks = data.tasks.map(sanitizeTask).filter((t): t is Task => t !== null)
  const courses = data.courses.map(sanitizeCourse).filter((c): c is Course => c !== null)
  const pomodoroSessions = data.pomodoroSessions
    .map(sanitizeSession)
    .filter((s): s is PomodoroSession => s !== null)
  const timeBlocks = Array.isArray(data.timeBlocks)
    ? data.timeBlocks.map(sanitizeTimeBlock).filter((b): b is TimeBlock => b !== null)
    : []
  const scratchpadNotes = Array.isArray(data.scratchpadNotes)
    ? data.scratchpadNotes
        .map(sanitizeScratchpadNote)
        .filter((n): n is ScratchpadNote => n !== null)
    : []
  const aiTools = Array.isArray(data.aiTools)
    ? data.aiTools.map(sanitizeAiTool).filter((t): t is AiTool => t !== null)
    : []

  let aiPromptDraft: AiPromptDraft | undefined
  if (isObject(data.aiPromptDraft)) {
    aiPromptDraft = {
      context: typeof data.aiPromptDraft.context === 'string' ? data.aiPromptDraft.context : '',
      request: typeof data.aiPromptDraft.request === 'string' ? data.aiPromptDraft.request : '',
      updatedAt:
        typeof data.aiPromptDraft.updatedAt === 'number'
          ? data.aiPromptDraft.updatedAt
          : Date.now(),
    }
  }

  let settings: AppSettings | undefined
  if (isObject(data.settings)) {
    settings = {
      ...DEFAULT_SETTINGS,
      theme: data.settings.theme === 'light' ? 'light' : 'dark',
      soundEnabled:
        typeof data.settings.soundEnabled === 'boolean'
          ? data.settings.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      pomodoroPreset:
        data.settings.pomodoroPreset === '50-10' || data.settings.pomodoroPreset === 'custom'
          ? data.settings.pomodoroPreset
          : '25-5',
      focusMinutes:
        typeof data.settings.focusMinutes === 'number' && data.settings.focusMinutes >= 1
          ? Math.min(180, Math.round(data.settings.focusMinutes))
          : 25,
      breakMinutes:
        typeof data.settings.breakMinutes === 'number' && data.settings.breakMinutes >= 1
          ? Math.min(60, Math.round(data.settings.breakMinutes))
          : 5,
      dailyFocusGoalMinutes:
        typeof data.settings.dailyFocusGoalMinutes === 'number' &&
        data.settings.dailyFocusGoalMinutes >= 10
          ? Math.min(480, Math.round(data.settings.dailyFocusGoalMinutes))
          : 60,
      workLinks: Array.isArray(data.settings.workLinks)
        ? data.settings.workLinks
            .filter(
              (l): l is Record<string, unknown> =>
                isObject(l) && typeof l.name === 'string' && typeof l.url === 'string',
            )
            .map((l) => ({
              id: typeof l.id === 'string' && l.id ? l.id : crypto.randomUUID(),
              name: String(l.name),
              subtitle: typeof l.subtitle === 'string' ? l.subtitle : '',
              url: String(l.url),
            }))
        : DEFAULT_SETTINGS.workLinks,
      breakLinks: Array.isArray(data.settings.breakLinks)
        ? data.settings.breakLinks
            .filter(
              (l): l is Record<string, unknown> =>
                isObject(l) && typeof l.name === 'string' && typeof l.url === 'string',
            )
            .map((l) => ({
              id: typeof l.id === 'string' && l.id ? l.id : crypto.randomUUID(),
              name: String(l.name),
              subtitle: typeof l.subtitle === 'string' ? l.subtitle : '',
              url: String(l.url),
            }))
        : DEFAULT_SETTINGS.breakLinks,
    }
  }

  return {
    tasks,
    courses,
    pomodoroSessions,
    timeBlocks,
    scratchpadNotes,
    aiTools,
    aiPromptDraft,
    settings,
  }
}

export async function importBackupData(
  backup: ParsedBackup,
  mode: 'merge' | 'replace',
): Promise<{
  tasks: number
  courses: number
  sessions: number
  timeBlocks: number
  scratchpadNotes: number
  aiTools: number
}> {
  await db.transaction(
    'rw',
    [
      db.tasks,
      db.courses,
      db.pomodoroSessions,
      db.timeBlocks,
      db.scratchpadNotes,
      db.aiTools,
      db.appState,
    ],
    async () => {
      if (mode === 'replace') {
        await db.tasks.clear()
        await db.courses.clear()
        await db.pomodoroSessions.clear()
        await db.timeBlocks.clear()
        await db.scratchpadNotes.clear()
        if (backup.aiTools.length > 0) {
          await db.aiTools.clear()
        }
        await db.appState.put({
          key: APP_STATE_KEYS.ACTIVE_POMODORO,
          value: { ...DEFAULT_ACTIVE_POMODORO },
        })
      }

      if (backup.courses.length > 0) await db.courses.bulkPut(backup.courses)
      if (backup.tasks.length > 0) await db.tasks.bulkPut(backup.tasks)
      if (backup.pomodoroSessions.length > 0) {
        await db.pomodoroSessions.bulkPut(backup.pomodoroSessions)
      }
      if (backup.timeBlocks.length > 0) await db.timeBlocks.bulkPut(backup.timeBlocks)
      if (backup.scratchpadNotes.length > 0) {
        await db.scratchpadNotes.bulkPut(backup.scratchpadNotes)
      }
      if (backup.aiTools.length > 0) {
        await db.aiTools.bulkPut(backup.aiTools)
        await db.appState.put({ key: APP_STATE_KEYS.AI_TOOLS_INITIALIZED, value: true })
      }
      if (backup.aiPromptDraft && mode === 'replace') {
        await db.appState.put({
          key: APP_STATE_KEYS.AI_PROMPT_DRAFT,
          value: backup.aiPromptDraft,
        })
      }
      if (backup.settings && mode === 'replace') {
        await db.appState.put({
          key: APP_STATE_KEYS.SETTINGS,
          value: backup.settings,
        })
      }
    },
  )

  return {
    tasks: backup.tasks.length,
    courses: backup.courses.length,
    sessions: backup.pomodoroSessions.length,
    timeBlocks: backup.timeBlocks.length,
    scratchpadNotes: backup.scratchpadNotes.length,
    aiTools: backup.aiTools.length,
  }
}

export async function clearAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.tasks,
      db.courses,
      db.pomodoroSessions,
      db.timeBlocks,
      db.scratchpadNotes,
      db.aiTools,
      db.appState,
    ],
    async () => {
      await db.tasks.clear()
      await db.courses.clear()
      await db.pomodoroSessions.clear()
      await db.timeBlocks.clear()
      await db.scratchpadNotes.clear()
      await db.appState.put({
        key: APP_STATE_KEYS.ACTIVE_POMODORO,
        value: { ...DEFAULT_ACTIVE_POMODORO },
      })
      await db.appState.put({
        key: APP_STATE_KEYS.AI_PROMPT_DRAFT,
        value: { ...DEFAULT_AI_PROMPT_DRAFT },
      })
    },
  )
}
