import { supabase } from './supabase'
import { APP_STATE_KEYS, db as localDb, DEFAULT_AI_TOOL_SEEDS } from '@/db/database'
import {
  DEFAULT_ACTIVE_POMODORO,
  DEFAULT_AI_PROMPT_DRAFT,
  DEFAULT_SETTINGS,
  CALENDAR_COLORS,
  CALENDAR_RECURRENCES,
  normalizeLayoutMode,
  normalizeThemeMode,
  type ActivePomodoroState,
  type AiPromptDraft,
  type AiTool,
  type AiToolStatus,
  type AppSettings,
  type CalendarColor,
  type CalendarEvent,
  type CalendarRecurrence,
  type Course,
  type CourseColor,
  type CourseType,
  type LaunchLink,
  type Milestone,
  type PomodoroPhase,
  type PomodoroPreset,
  type PomodoroSession,
  type ProgressMode,
  type ScratchpadNote,
  type Subtask,
  type Task,
  type TaskCategory,
  type TaskPriority,
  type TimeBlock,
} from '@/db/types'
import { DEFAULT_BREAK_LINKS, DEFAULT_WORK_LINKS } from '@/features/command-center/launchConfig'
import { DEFAULT_FOCUS_PLAYLISTS, sanitizeFocusPlaylists } from './youtubeUtils'
import type { ParsedBackup } from '@/db/backup'
import { addDaysToKey, getTodayKey } from './date'
import { createId } from './utils'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function ensureUuid(raw: string | null | undefined): string {
  if (raw && UUID_RE.test(raw)) return raw
  return createId()
}

function toMs(iso: string | null | undefined, fallback = Date.now()): number {
  if (!iso) return fallback
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : fallback
}

function toIso(ms: number | null | undefined): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null
  return new Date(ms).toISOString()
}

function sanitizeLaunchLinks(raw: unknown, fallback: LaunchLink[]): LaunchLink[] {
  if (raw === null || raw === undefined) return fallback.map((l) => ({ ...l }))
  if (!Array.isArray(raw)) return fallback.map((l) => ({ ...l }))
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Record<string, unknown>).name === 'string' &&
        typeof (item as Record<string, unknown>).url === 'string',
    )
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createId(),
      name: String(item.name).trim(),
      subtitle: typeof item.subtitle === 'string' ? item.subtitle.trim() : '',
      url: String(item.url).trim(),
    }))
    .filter((l) => l.name.length > 0 && l.url.length > 0)
}

// ---------------------------------------------------------------------------
// Row Mappers (PostgreSQL snake_case <-> App camelCase)
// ---------------------------------------------------------------------------

function mapCourseRow(row: Record<string, unknown>): Course {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    code: String(row.code ?? ''),
    type: (row.type === 'Đồ án' ? 'Đồ án' : 'Môn học') as CourseType,
    color: (row.color as CourseColor) ?? 'indigo',
    deadline: typeof row.deadline === 'string' ? row.deadline : null,
    progressMode: (row.progress_mode === 'manual' ? 'manual' : 'auto') as ProgressMode,
    manualProgress: Number(row.manual_progress ?? 0),
    milestones: Array.isArray(row.milestones) ? (row.milestones as Milestone[]) : [],
    notes: String(row.notes ?? ''),
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function courseToRow(userId: string, c: Course) {
  return {
    id: c.id,
    user_id: userId,
    name: c.name,
    code: c.code,
    type: c.type,
    color: c.color,
    deadline: c.deadline,
    progress_mode: c.progressMode,
    manual_progress: c.manualProgress,
    milestones: c.milestones,
    notes: c.notes,
    created_at: new Date(c.createdAt).toISOString(),
    updated_at: new Date(c.updatedAt).toISOString(),
  }
}

function mapTaskRow(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    notes: String(row.notes ?? ''),
    category: (row.category as TaskCategory) ?? 'Học tập',
    priority: (row.priority as TaskPriority) ?? 'P2',
    dueDate: typeof row.due_date === 'string' ? row.due_date : null,
    completed: Boolean(row.completed),
    completedAt: row.completed_at ? toMs(row.completed_at as string) : null,
    subtasks: Array.isArray(row.subtasks) ? (row.subtasks as Subtask[]) : [],
    courseId: typeof row.course_id === 'string' ? row.course_id : null,
    completedPomodoros: Number(row.completed_pomodoros ?? 0),
    estimatedMinutes:
      typeof row.estimated_minutes === 'number' &&
      Number.isFinite(row.estimated_minutes) &&
      row.estimated_minutes >= 5
        ? Math.min(480, Math.round(row.estimated_minutes))
        : null,
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function taskToRow(userId: string, t: Task) {
  return {
    id: t.id,
    user_id: userId,
    title: t.title,
    notes: t.notes,
    category: t.category,
    priority: t.priority,
    due_date: t.dueDate,
    completed: t.completed,
    completed_at: toIso(t.completedAt),
    subtasks: t.subtasks,
    course_id: t.courseId,
    completed_pomodoros: t.completedPomodoros,
    estimated_minutes:
      typeof t.estimatedMinutes === 'number' &&
      Number.isFinite(t.estimatedMinutes) &&
      t.estimatedMinutes >= 5
        ? Math.min(480, Math.round(t.estimatedMinutes))
        : null,
    created_at: new Date(t.createdAt).toISOString(),
    updated_at: new Date(t.updatedAt).toISOString(),
  }
}

function mapSessionRow(row: Record<string, unknown>): PomodoroSession {
  return {
    id: String(row.id),
    taskId: typeof row.task_id === 'string' ? row.task_id : null,
    taskTitleSnapshot:
      typeof row.task_title_snapshot === 'string' ? row.task_title_snapshot : null,
    courseId: typeof row.course_id === 'string' ? row.course_id : null,
    categorySnapshot:
      typeof row.category_snapshot === 'string'
        ? (row.category_snapshot as TaskCategory)
        : null,
    mode: (row.mode === 'break' ? 'break' : 'focus') as PomodoroPhase,
    plannedMinutes: Number(row.planned_minutes ?? 25),
    actualMinutes: Number(row.actual_minutes ?? 25),
    completedAt: toMs(row.completed_at as string),
    dateKey: String(row.date_key ?? getTodayKey()),
  }
}

function sessionToRow(userId: string, s: PomodoroSession) {
  return {
    id: s.id,
    user_id: userId,
    task_id: s.taskId,
    task_title_snapshot: s.taskTitleSnapshot,
    course_id: s.courseId,
    category_snapshot: s.categorySnapshot,
    mode: s.mode,
    planned_minutes: s.plannedMinutes,
    actual_minutes: s.actualMinutes,
    completed_at: new Date(s.completedAt).toISOString(),
    date_key: s.dateKey,
  }
}

function mapTimeBlockRow(row: Record<string, unknown>): TimeBlock {
  return {
    id: String(row.id),
    dateKey: String(row.date_key ?? getTodayKey()),
    title: String(row.title ?? ''),
    startTime: String(row.start_time ?? '09:00'),
    endTime: String(row.end_time ?? '10:00'),
    category: (row.category as TaskCategory) ?? 'Đồ án',
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function timeBlockToRow(userId: string, b: TimeBlock) {
  return {
    id: b.id,
    user_id: userId,
    date_key: b.dateKey,
    title: b.title,
    start_time: b.startTime,
    end_time: b.endTime,
    category: b.category,
    created_at: new Date(b.createdAt).toISOString(),
    updated_at: new Date(b.updatedAt).toISOString(),
  }
}

function mapScratchpadRow(row: Record<string, unknown>): ScratchpadNote {
  return {
    id: String(row.id),
    content: String(row.content ?? ''),
    pinned: Boolean(row.pinned),
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function scratchpadToRow(userId: string, n: ScratchpadNote) {
  return {
    id: n.id,
    user_id: userId,
    content: n.content,
    pinned: Boolean(n.pinned),
    created_at: new Date(n.createdAt).toISOString(),
    updated_at: new Date(n.updatedAt).toISOString(),
  }
}

function mapCalendarEventRow(row: Record<string, unknown>): CalendarEvent {
  const rawColor = String(row.color ?? 'study')
  const color: CalendarColor = (CALENDAR_COLORS as readonly string[]).includes(rawColor)
    ? (rawColor as CalendarColor)
    : 'study'
  const rawRec = String(row.recurrence ?? 'none')
  const recurrence: CalendarRecurrence = (CALENDAR_RECURRENCES as readonly string[]).includes(rawRec)
    ? (rawRec as CalendarRecurrence)
    : 'none'
  const recurrenceDays = Array.isArray(row.recurrence_days)
    ? row.recurrence_days
        .map((v) => Number(v))
        .filter((v) => Number.isInteger(v) && v >= 0 && v <= 6)
    : []
  const reminders = Array.isArray(row.reminders)
    ? row.reminders
        .map((v) => Number(v))
        .filter((v) => Number.isFinite(v) && v >= 0 && v <= 43200)
    : [10]

  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    location: String(row.location ?? ''),
    startAt: String(row.start_at ?? new Date().toISOString()),
    endAt: String(row.end_at ?? new Date().toISOString()),
    allDay: Boolean(row.all_day),
    color,
    recurrence,
    recurrenceDays,
    recurrenceUntil:
      typeof row.recurrence_until === 'string' && row.recurrence_until
        ? row.recurrence_until.slice(0, 10)
        : null,
    reminders,
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function calendarEventToRow(userId: string, ev: CalendarEvent) {
  return {
    id: ev.id,
    user_id: userId,
    title: ev.title,
    description: ev.description,
    location: ev.location,
    start_at: ev.startAt,
    end_at: ev.endAt,
    all_day: ev.allDay,
    color: ev.color,
    recurrence: ev.recurrence,
    recurrence_days: ev.recurrenceDays,
    recurrence_until: ev.recurrenceUntil,
    reminders: ev.reminders,
    created_at: new Date(ev.createdAt).toISOString(),
    updated_at: new Date(ev.updatedAt).toISOString(),
  }
}

function mapAiToolRow(row: Record<string, unknown>): AiTool {
  const status: AiToolStatus =
    row.status === 'low' || row.status === 'cooldown' ? row.status : 'ready'
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    note: String(row.note ?? ''),
    status,
    cooldownUntil: row.cooldown_until ? toMs(row.cooldown_until as string) : null,
    cooldownLabel: typeof row.cooldown_label === 'string' ? row.cooldown_label : null,
    createdAt: toMs(row.created_at as string),
    updatedAt: toMs(row.updated_at as string),
  }
}

function aiToolToRow(userId: string, t: AiTool) {
  return {
    id: t.id,
    user_id: userId,
    name: t.name,
    note: t.note,
    status: t.status,
    cooldown_until: toIso(t.cooldownUntil),
    cooldown_label: t.cooldownLabel,
    created_at: new Date(t.createdAt).toISOString(),
    updated_at: new Date(t.updatedAt).toISOString(),
  }
}

function mapSettingsRow(row: Record<string, unknown> | null): {
  settings: AppSettings
  activePomodoro: ActivePomodoroState
  aiPromptDraft: AiPromptDraft
  aiToolsInitialized: boolean
} {
  if (!row) {
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        onboardingCompleted: false,
        workLinks: DEFAULT_WORK_LINKS.map((l) => ({ ...l })),
        breakLinks: DEFAULT_BREAK_LINKS.map((l) => ({ ...l })),
        focusPlaylists: DEFAULT_FOCUS_PLAYLISTS.map((p) => ({ ...p })),
      },
      activePomodoro: { ...DEFAULT_ACTIVE_POMODORO },
      aiPromptDraft: { ...DEFAULT_AI_PROMPT_DRAFT },
      aiToolsInitialized: false,
    }
  }

  const focusMinutes = Math.min(180, Math.max(1, Number(row.focus_minutes ?? 25)))
  const breakMinutes = Math.min(60, Math.max(1, Number(row.break_minutes ?? 5)))
  const preset: PomodoroPreset =
    row.pomodoro_preset === '50-10' || row.pomodoro_preset === 'custom'
      ? row.pomodoro_preset
      : '25-5'

  const settings: AppSettings = {
    theme: normalizeThemeMode(row.theme),
    layoutMode: normalizeLayoutMode(row.layout_mode),
    soundEnabled: typeof row.sound_enabled === 'boolean' ? row.sound_enabled : true,
    pomodoroPreset: preset,
    focusMinutes,
    breakMinutes,
    dailyFocusGoalMinutes: Math.min(
      480,
      Math.max(10, Number(row.daily_focus_goal_minutes ?? 60)),
    ),
    workLinks: sanitizeLaunchLinks(row.work_links, DEFAULT_WORK_LINKS),
    breakLinks: sanitizeLaunchLinks(row.break_links, DEFAULT_BREAK_LINKS),
    focusPlaylists: sanitizeFocusPlaylists(row.focus_playlists, DEFAULT_FOCUS_PLAYLISTS),
    onboardingCompleted:
      typeof row.onboarding_completed === 'boolean' ? row.onboarding_completed : true,
    dynamicIslandEnabled:
      typeof row.dynamic_island_enabled === 'boolean' ? row.dynamic_island_enabled : true,
  }

  const activePomodoro: ActivePomodoroState =
    row.active_pomodoro && typeof row.active_pomodoro === 'object'
      ? {
          ...DEFAULT_ACTIVE_POMODORO,
          remainingMs: focusMinutes * 60_000,
          plannedDurationMs: focusMinutes * 60_000,
          ...(row.active_pomodoro as Partial<ActivePomodoroState>),
        }
      : {
          ...DEFAULT_ACTIVE_POMODORO,
          remainingMs: focusMinutes * 60_000,
          plannedDurationMs: focusMinutes * 60_000,
        }

  const aiPromptDraft: AiPromptDraft =
    row.ai_prompt_draft && typeof row.ai_prompt_draft === 'object'
      ? { ...DEFAULT_AI_PROMPT_DRAFT, ...(row.ai_prompt_draft as Partial<AiPromptDraft>) }
      : { ...DEFAULT_AI_PROMPT_DRAFT }

  return {
    settings,
    activePomodoro,
    aiPromptDraft,
    aiToolsInitialized: Boolean(row.ai_tools_initialized),
  }
}

// ---------------------------------------------------------------------------
// Initial Load & Account Bootstrapping
// ---------------------------------------------------------------------------

export interface HydratedUserData {
  tasks: Task[]
  courses: Course[]
  sessions: PomodoroSession[]
  timeBlocks: TimeBlock[]
  scratchpadNotes: ScratchpadNote[]
  calendarEvents: CalendarEvent[]
  aiTools: AiTool[]
  settings: AppSettings
  activePomodoro: ActivePomodoroState
  aiPromptDraft: AiPromptDraft
}

export async function fetchAllUserData(userId: string): Promise<HydratedUserData> {
  const [
    coursesRes,
    tasksRes,
    sessionsRes,
    timeBlocksRes,
    notesRes,
    calendarRes,
    aiRes,
    settingsRes,
  ] = await Promise.all([
    supabase.from('study_items').select('*').eq('user_id', userId),
    supabase.from('tasks').select('*').eq('user_id', userId),
    supabase.from('pomodoro_sessions').select('*').eq('user_id', userId),
    supabase.from('time_blocks').select('*').eq('user_id', userId),
    supabase.from('scratchpad_notes').select('*').eq('user_id', userId),
    supabase.from('calendar_events').select('*').eq('user_id', userId),
    supabase.from('ai_quotas').select('*').eq('user_id', userId),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ])

  const firstError =
    coursesRes.error ||
    tasksRes.error ||
    sessionsRes.error ||
    timeBlocksRes.error ||
    notesRes.error ||
    calendarRes.error ||
    aiRes.error ||
    settingsRes.error

  if (firstError) {
    throw new Error(firstError.message)
  }

  const courses = (coursesRes.data ?? []).map((r) => mapCourseRow(r as Record<string, unknown>))
  const tasks = (tasksRes.data ?? []).map((r) => mapTaskRow(r as Record<string, unknown>))
  const sessions = (sessionsRes.data ?? []).map((r) =>
    mapSessionRow(r as Record<string, unknown>),
  )
  const timeBlocks = (timeBlocksRes.data ?? []).map((r) =>
    mapTimeBlockRow(r as Record<string, unknown>),
  )
  const scratchpadNotes = (notesRes.data ?? []).map((r) =>
    mapScratchpadRow(r as Record<string, unknown>),
  )
  const calendarEvents = (calendarRes.data ?? []).map((r) =>
    mapCalendarEventRow(r as Record<string, unknown>),
  )
  let aiTools = (aiRes.data ?? []).map((r) => mapAiToolRow(r as Record<string, unknown>))

  const mappedSettings = mapSettingsRow(
    (settingsRes.data as Record<string, unknown> | null) ?? null,
  )

  // Initialize user_settings row, first-time default links & default AI tools for a fresh account
  let needsSettingsUpsert =
    !settingsRes.data ||
    (settingsRes.data as Record<string, unknown>).work_links === null ||
    (settingsRes.data as Record<string, unknown>).break_links === null
  if (!mappedSettings.aiToolsInitialized && aiTools.length === 0) {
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
    const { error: seedAiErr } = await supabase
      .from('ai_quotas')
      .insert(defaults.map((t) => aiToolToRow(userId, t)))
    if (!seedAiErr) {
      aiTools = defaults
      needsSettingsUpsert = true
    }
  }

  if (needsSettingsUpsert) {
    await supabase.from('user_settings').upsert(
      {
        user_id: userId,
        theme: mappedSettings.settings.theme,
        layout_mode: mappedSettings.settings.layoutMode,
        sound_enabled: mappedSettings.settings.soundEnabled,
        pomodoro_preset: mappedSettings.settings.pomodoroPreset,
        focus_minutes: mappedSettings.settings.focusMinutes,
        break_minutes: mappedSettings.settings.breakMinutes,
        daily_focus_goal_minutes: mappedSettings.settings.dailyFocusGoalMinutes,
        work_links: mappedSettings.settings.workLinks,
        break_links: mappedSettings.settings.breakLinks,
        focus_playlists: mappedSettings.settings.focusPlaylists,
        active_pomodoro: mappedSettings.activePomodoro,
        ai_prompt_draft: mappedSettings.aiPromptDraft,
        ai_tools_initialized: true,
        onboarding_completed: mappedSettings.settings.onboardingCompleted,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
  }

  return {
    tasks,
    courses,
    sessions,
    timeBlocks,
    scratchpadNotes,
    calendarEvents,
    aiTools,
    settings: mappedSettings.settings,
    activePomodoro: mappedSettings.activePomodoro,
    aiPromptDraft: mappedSettings.aiPromptDraft,
  }
}

// ---------------------------------------------------------------------------
// Granular Persistence Helpers
// ---------------------------------------------------------------------------

export async function upsertTaskRemote(userId: string, task: Task): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .upsert(taskToRow(userId, task), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteTaskRemote(userId: string, taskId: string): Promise<void> {
  const { error } = await supabase
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function upsertCourseRemote(userId: string, course: Course): Promise<void> {
  const { error } = await supabase
    .from('study_items')
    .upsert(courseToRow(userId, course), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteCourseRemote(userId: string, courseId: string): Promise<void> {
  const { error } = await supabase
    .from('study_items')
    .delete()
    .eq('id', courseId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function insertSessionRemote(
  userId: string,
  session: PomodoroSession,
): Promise<void> {
  const { error } = await supabase
    .from('pomodoro_sessions')
    .upsert(sessionToRow(userId, session), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function upsertTimeBlockRemote(userId: string, block: TimeBlock): Promise<void> {
  const { error } = await supabase
    .from('time_blocks')
    .upsert(timeBlockToRow(userId, block), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteTimeBlockRemote(userId: string, blockId: string): Promise<void> {
  const { error } = await supabase
    .from('time_blocks')
    .delete()
    .eq('id', blockId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function upsertScratchpadRemote(
  userId: string,
  note: ScratchpadNote,
): Promise<void> {
  const { error } = await supabase
    .from('scratchpad_notes')
    .upsert(scratchpadToRow(userId, note), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteScratchpadRemote(userId: string, noteId: string): Promise<void> {
  const { error } = await supabase
    .from('scratchpad_notes')
    .delete()
    .eq('id', noteId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function upsertCalendarEventRemote(
  userId: string,
  event: CalendarEvent,
): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .upsert(calendarEventToRow(userId, event), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteCalendarEventRemote(
  userId: string,
  eventId: string,
): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .delete()
    .eq('id', eventId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function upsertAiToolRemote(userId: string, tool: AiTool): Promise<void> {
  const { error } = await supabase
    .from('ai_quotas')
    .upsert(aiToolToRow(userId, tool), { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

export async function deleteAiToolRemote(userId: string, toolId: string): Promise<void> {
  const { error } = await supabase
    .from('ai_quotas')
    .delete()
    .eq('id', toolId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function upsertUserSettingsRemote(
  userId: string,
  patch: Partial<{
    settings: AppSettings
    activePomodoro: ActivePomodoroState
    aiPromptDraft: AiPromptDraft
  }>,
): Promise<void> {
  const payload: Record<string, unknown> = {
    user_id: userId,
    updated_at: new Date().toISOString(),
  }
  if (patch.settings) {
    payload.theme = patch.settings.theme
    payload.layout_mode = patch.settings.layoutMode
    payload.sound_enabled = patch.settings.soundEnabled
    payload.pomodoro_preset = patch.settings.pomodoroPreset
    payload.focus_minutes = patch.settings.focusMinutes
    payload.break_minutes = patch.settings.breakMinutes
    payload.daily_focus_goal_minutes = patch.settings.dailyFocusGoalMinutes
    payload.work_links = patch.settings.workLinks
    payload.break_links = patch.settings.breakLinks
    payload.focus_playlists = patch.settings.focusPlaylists
    payload.onboarding_completed = patch.settings.onboardingCompleted
    payload.dynamic_island_enabled = patch.settings.dynamicIslandEnabled
  }
  if (patch.activePomodoro) {
    payload.active_pomodoro = patch.activePomodoro
  }
  if (patch.aiPromptDraft) {
    payload.ai_prompt_draft = patch.aiPromptDraft
  }

  const { error } = await supabase
    .from('user_settings')
    .upsert(payload, { onConflict: 'user_id' })
  if (error) throw new Error(error.message)
}

// ---------------------------------------------------------------------------
// Import Local IndexedDB (Dexie) -> Current Supabase Account
// ---------------------------------------------------------------------------

export interface LocalDexieSummary {
  tasks: number
  courses: number
  sessions: number
  timeBlocks: number
  scratchpadNotes: number
  aiTools: number
  total: number
}

export async function readLocalDexieSummary(): Promise<LocalDexieSummary> {
  try {
    const [tasks, courses, sessions, timeBlocks, scratchpadNotes, aiTools] = await Promise.all([
      localDb.tasks.count(),
      localDb.courses.count(),
      localDb.pomodoroSessions.count(),
      localDb.timeBlocks.count(),
      localDb.scratchpadNotes.count(),
      localDb.aiTools.count(),
    ])
    return {
      tasks,
      courses,
      sessions,
      timeBlocks,
      scratchpadNotes,
      aiTools,
      total: tasks + courses + sessions + timeBlocks + scratchpadNotes + aiTools,
    }
  } catch {
    return {
      tasks: 0,
      courses: 0,
      sessions: 0,
      timeBlocks: 0,
      scratchpadNotes: 0,
      aiTools: 0,
      total: 0,
    }
  }
}

export async function importLocalDexieToSupabase(userId: string): Promise<LocalDexieSummary> {
  const [tasks, courses, sessions, timeBlocks, scratchpadNotes, aiTools, settingsRow, draftRow] =
    await Promise.all([
      localDb.tasks.toArray(),
      localDb.courses.toArray(),
      localDb.pomodoroSessions.toArray(),
      localDb.timeBlocks.toArray(),
      localDb.scratchpadNotes.toArray(),
      localDb.aiTools.toArray(),
      localDb.appState.get(APP_STATE_KEYS.SETTINGS),
      localDb.appState.get(APP_STATE_KEYS.AI_PROMPT_DRAFT),
    ])

  // Remap IDs to guaranteed valid UUIDs so PostgreSQL uuid columns accept every legacy record
  const courseIdMap = new Map<string, string>()
  const normalizedCourses = courses.map((c) => {
    const id = ensureUuid(c.id)
    courseIdMap.set(c.id, id)
    return { ...c, id }
  })

  const taskIdMap = new Map<string, string>()
  const normalizedTasks = tasks.map((t) => {
    const id = ensureUuid(t.id)
    taskIdMap.set(t.id, id)
    return {
      ...t,
      id,
      courseId: t.courseId ? (courseIdMap.get(t.courseId) ?? null) : null,
    }
  })

  const normalizedSessions = sessions.map((s) => ({
    ...s,
    id: ensureUuid(s.id),
    taskId: s.taskId ? (taskIdMap.get(s.taskId) ?? null) : null,
    courseId: s.courseId ? (courseIdMap.get(s.courseId) ?? null) : null,
  }))

  const normalizedBlocks = timeBlocks.map((b) => ({ ...b, id: ensureUuid(b.id) }))
  const normalizedNotes = scratchpadNotes.map((n) => ({ ...n, id: ensureUuid(n.id) }))
  const normalizedAi = aiTools.map((a) => ({ ...a, id: ensureUuid(a.id) }))

  // Upsert in FK-safe order: study_items -> tasks -> pomodoro_sessions
  if (normalizedCourses.length > 0) {
    const { error } = await supabase
      .from('study_items')
      .upsert(normalizedCourses.map((c) => courseToRow(userId, c)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (normalizedTasks.length > 0) {
    const { error } = await supabase
      .from('tasks')
      .upsert(normalizedTasks.map((t) => taskToRow(userId, t)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (normalizedSessions.length > 0) {
    const { error } = await supabase
      .from('pomodoro_sessions')
      .upsert(normalizedSessions.map((s) => sessionToRow(userId, s)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (normalizedBlocks.length > 0) {
    const { error } = await supabase
      .from('time_blocks')
      .upsert(normalizedBlocks.map((b) => timeBlockToRow(userId, b)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (normalizedNotes.length > 0) {
    const { error } = await supabase
      .from('scratchpad_notes')
      .upsert(normalizedNotes.map((n) => scratchpadToRow(userId, n)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (normalizedAi.length > 0) {
    const { error } = await supabase
      .from('ai_quotas')
      .upsert(normalizedAi.map((a) => aiToolToRow(userId, a)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  // Also migrate local settings & prompt draft if present
  const settingsPatch: Record<string, unknown> = {}
  if (settingsRow && typeof settingsRow.value === 'object' && settingsRow.value !== null) {
    const localSettings = settingsRow.value as Partial<AppSettings>
    if (localSettings.dailyFocusGoalMinutes) {
      settingsPatch.daily_focus_goal_minutes = localSettings.dailyFocusGoalMinutes
    }
    if (localSettings.focusMinutes) settingsPatch.focus_minutes = localSettings.focusMinutes
    if (localSettings.breakMinutes) settingsPatch.break_minutes = localSettings.breakMinutes
    if (localSettings.pomodoroPreset) settingsPatch.pomodoro_preset = localSettings.pomodoroPreset
  }
  if (draftRow && typeof draftRow.value === 'object' && draftRow.value !== null) {
    settingsPatch.ai_prompt_draft = draftRow.value
  }
  if (Object.keys(settingsPatch).length > 0) {
    await supabase
      .from('user_settings')
      .upsert(
        { user_id: userId, ...settingsPatch, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      )
  }

  return {
    tasks: normalizedTasks.length,
    courses: normalizedCourses.length,
    sessions: normalizedSessions.length,
    timeBlocks: normalizedBlocks.length,
    scratchpadNotes: normalizedNotes.length,
    aiTools: normalizedAi.length,
    total:
      normalizedTasks.length +
      normalizedCourses.length +
      normalizedSessions.length +
      normalizedBlocks.length +
      normalizedNotes.length +
      normalizedAi.length,
  }
}

// ---------------------------------------------------------------------------
// JSON Backup Import / Seed / Clear against Supabase
// ---------------------------------------------------------------------------

export async function clearAllSupabaseUserData(userId: string): Promise<void> {
  // Delete child rows first to satisfy foreign keys
  const deletes = [
    supabase.from('pomodoro_sessions').delete().eq('user_id', userId),
    supabase.from('tasks').delete().eq('user_id', userId),
    supabase.from('time_blocks').delete().eq('user_id', userId),
    supabase.from('scratchpad_notes').delete().eq('user_id', userId),
    supabase.from('calendar_events').delete().eq('user_id', userId),
  ]
  for (const op of deletes) {
    const { error } = await op
    if (error) throw new Error(error.message)
  }
  const { error: studyErr } = await supabase.from('study_items').delete().eq('user_id', userId)
  if (studyErr) throw new Error(studyErr.message)

  await upsertUserSettingsRemote(userId, {
    activePomodoro: { ...DEFAULT_ACTIVE_POMODORO },
    aiPromptDraft: { ...DEFAULT_AI_PROMPT_DRAFT },
  })
}

export async function importBackupToSupabase(
  userId: string,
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
  if (mode === 'replace') {
    await clearAllSupabaseUserData(userId)
    if (backup.aiTools.length > 0) {
      await supabase.from('ai_quotas').delete().eq('user_id', userId)
    }
  }

  const courseIdMap = new Map<string, string>()
  const courses = backup.courses.map((c) => {
    const id = ensureUuid(c.id)
    courseIdMap.set(c.id, id)
    return { ...c, id }
  })

  const taskIdMap = new Map<string, string>()
  const tasks = backup.tasks.map((t) => {
    const id = ensureUuid(t.id)
    taskIdMap.set(t.id, id)
    return {
      ...t,
      id,
      courseId: t.courseId ? (courseIdMap.get(t.courseId) ?? null) : null,
    }
  })

  const sessions = backup.pomodoroSessions.map((s) => ({
    ...s,
    id: ensureUuid(s.id),
    taskId: s.taskId ? (taskIdMap.get(s.taskId) ?? null) : null,
    courseId: s.courseId ? (courseIdMap.get(s.courseId) ?? null) : null,
  }))
  const timeBlocks = backup.timeBlocks.map((b) => ({ ...b, id: ensureUuid(b.id) }))
  const scratchpadNotes = backup.scratchpadNotes.map((n) => ({ ...n, id: ensureUuid(n.id) }))
  const calendarEvents = backup.calendarEvents.map((e) => ({ ...e, id: ensureUuid(e.id) }))
  const aiTools = backup.aiTools.map((a) => ({ ...a, id: ensureUuid(a.id) }))

  if (courses.length > 0) {
    const { error } = await supabase
      .from('study_items')
      .upsert(courses.map((c) => courseToRow(userId, c)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (tasks.length > 0) {
    const { error } = await supabase
      .from('tasks')
      .upsert(tasks.map((t) => taskToRow(userId, t)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (sessions.length > 0) {
    const { error } = await supabase
      .from('pomodoro_sessions')
      .upsert(sessions.map((s) => sessionToRow(userId, s)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (timeBlocks.length > 0) {
    const { error } = await supabase
      .from('time_blocks')
      .upsert(timeBlocks.map((b) => timeBlockToRow(userId, b)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (scratchpadNotes.length > 0) {
    const { error } = await supabase
      .from('scratchpad_notes')
      .upsert(scratchpadNotes.map((n) => scratchpadToRow(userId, n)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (calendarEvents.length > 0) {
    const { error } = await supabase
      .from('calendar_events')
      .upsert(calendarEvents.map((e) => calendarEventToRow(userId, e)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
  if (aiTools.length > 0) {
    const { error } = await supabase
      .from('ai_quotas')
      .upsert(aiTools.map((a) => aiToolToRow(userId, a)), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }

  if (mode === 'replace' && (backup.settings || backup.aiPromptDraft)) {
    await upsertUserSettingsRemote(userId, {
      settings: backup.settings,
      aiPromptDraft: backup.aiPromptDraft,
    })
  }

  return {
    tasks: tasks.length,
    courses: courses.length,
    sessions: sessions.length,
    timeBlocks: timeBlocks.length,
    scratchpadNotes: scratchpadNotes.length,
    aiTools: aiTools.length,
  }
}

function formatMinutesAsHHMM(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 55, Math.max(0, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export async function seedSampleDataToSupabase(userId: string): Promise<{
  coursesAdded: number
  tasksAdded: number
  sessionsAdded: number
  timeBlocksAdded: number
  notesAdded: number
}> {
  const today = getTodayKey()
  const now = Date.now()

  const courseWebId = createId()
  const courseAlgoId = createId()
  const courseAiId = createId()

  const courses: Course[] = [
    {
      id: courseWebId,
      name: 'Đồ án Web Quản lý Cá nhân',
      code: 'DA-WEB',
      type: 'Đồ án',
      color: 'indigo',
      deadline: addDaysToKey(today, 9),
      progressMode: 'auto',
      manualProgress: 65,
      milestones: [
        { id: createId(), title: 'Thiết kế giao diện & luồng sử dụng chính', completed: true },
        { id: createId(), title: 'Hoàn thiện bảng quản lý công việc & AI Workbench', completed: true },
        { id: createId(), title: 'Tích hợp biểu đồ thống kê tập trung 12 tuần', completed: false },
        { id: createId(), title: 'Viết báo cáo và kiểm thử hoàn thiện', completed: false },
      ],
      notes: 'Tự động đồng bộ đa thiết bị theo từng tài khoản cá nhân.',
      createdAt: now - 6 * 86_400_000,
      updatedAt: now,
    },
    {
      id: courseAlgoId,
      name: 'Cấu trúc Dữ liệu & Giải thuật',
      code: 'IT3011',
      type: 'Môn học',
      color: 'emerald',
      deadline: addDaysToKey(today, 3),
      progressMode: 'auto',
      manualProgress: 75,
      milestones: [
        { id: createId(), title: 'Ôn tập Cây nhị phân & Heap', completed: true },
        { id: createId(), title: 'Luyện tập Đồ thị (BFS/DFS/Dijkstra)', completed: true },
        { id: createId(), title: 'Giải đề thi thử Quy hoạch động', completed: false },
      ],
      notes: 'Thi cuối kỳ tập trung vào phần đồ thị và quy hoạch động.',
      createdAt: now - 10 * 86_400_000,
      updatedAt: now,
    },
    {
      id: courseAiId,
      name: 'Nhập môn Học máy (Machine Learning)',
      code: 'IT4409',
      type: 'Môn học',
      color: 'amber',
      deadline: addDaysToKey(today, 14),
      progressMode: 'manual',
      manualProgress: 45,
      milestones: [
        { id: createId(), title: 'Hoàn thành Lab Linear & Logistic Regression', completed: true },
        { id: createId(), title: 'Đọc slide Decision Tree & Random Forest', completed: false },
      ],
      notes: 'Chuẩn bị notebook Kaggle trước buổi seminar.',
      createdAt: now - 12 * 86_400_000,
      updatedAt: now,
    },
  ]

  const task1Id = createId()
  const task2Id = createId()
  const task3Id = createId()
  const task4Id = createId()
  const task5Id = createId()
  const task6Id = createId()

  const tasks: Task[] = [
    {
      id: task1Id,
      title: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      notes: 'Bổ sung sơ đồ kiến trúc và ảnh chụp giao diện chính.',
      category: 'Đồ án',
      priority: 'P1',
      dueDate: today,
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Vẽ sơ đồ cơ sở dữ liệu', completed: true },
        { id: createId(), title: 'Mô tả luồng đăng nhập & ghi chú nhanh', completed: false },
        { id: createId(), title: 'Rà soát lỗi chính tả', completed: false },
      ],
      courseId: courseWebId,
      completedPomodoros: 3,
      createdAt: now - 2 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task2Id,
      title: 'Giải 5 bài đồ thị Dijkstra & MST',
      notes: 'Luyện cài đặt bằng Priority Queue trong 45 phút.',
      category: 'Học tập',
      priority: 'P1',
      dueDate: today,
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Ôn lại template Dijkstra', completed: true },
        { id: createId(), title: 'Giải 3 bài trung bình trên LeetCode', completed: false },
      ],
      courseId: courseAlgoId,
      completedPomodoros: 2,
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: task3Id,
      title: 'Chuẩn bị slide demo tiến độ tuần này',
      notes: 'Tóm tắt 5 slide ngắn gọn cho buổi họp nhóm.',
      category: 'Công việc',
      priority: 'P2',
      dueDate: addDaysToKey(today, 2),
      completed: false,
      completedAt: null,
      subtasks: [
        { id: createId(), title: 'Tổng hợp kết quả sprint', completed: true },
        { id: createId(), title: 'Liệt kê rủi ro & kế hoạch tuần tới', completed: false },
      ],
      courseId: null,
      completedPomodoros: 1,
      createdAt: now - 86_400_000,
      updatedAt: now,
    },
    {
      id: task4Id,
      title: 'Đọc chương Random Forest & Gradient Boosting',
      notes: 'Ghi chú lại ưu nhược điểm và siêu tham số chính.',
      category: 'Học tập',
      priority: 'P2',
      dueDate: addDaysToKey(today, 4),
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: courseAiId,
      completedPomodoros: 0,
      createdAt: now - 3 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task5Id,
      title: 'Sắp xếp lại danh sách sách cần đọc tháng này',
      notes: 'Ý tưởng lưu nhanh vào Inbox để xử lý cuối tuần.',
      category: 'Cá nhân',
      priority: 'P3',
      dueDate: null,
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: null,
      completedPomodoros: 0,
      createdAt: now - 4 * 86_400_000,
      updatedAt: now,
    },
    {
      id: task6Id,
      title: 'Thiết lập khung dự án & đồng bộ tài khoản',
      notes: 'Đã hoàn tất bước khởi tạo và kiểm thử cơ bản.',
      category: 'Đồ án',
      priority: 'P2',
      dueDate: addDaysToKey(today, -1),
      completed: true,
      completedAt: now - 86_400_000,
      subtasks: [{ id: createId(), title: 'Kiểm tra bảo mật phân quyền dữ liệu', completed: true }],
      courseId: courseWebId,
      completedPomodoros: 2,
      createdAt: now - 5 * 86_400_000,
      updatedAt: now - 86_400_000,
    },
  ]

  const sessions: PomodoroSession[] = [
    {
      id: createId(),
      taskId: task1Id,
      taskTitleSnapshot: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      courseId: courseWebId,
      categorySnapshot: 'Đồ án',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 2 * 3_600_000,
      dateKey: today,
    },
    {
      id: createId(),
      taskId: task2Id,
      taskTitleSnapshot: 'Giải 5 bài đồ thị Dijkstra & MST',
      courseId: courseAlgoId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 3_600_000,
      dateKey: today,
    },
    {
      id: createId(),
      taskId: task1Id,
      taskTitleSnapshot: 'Hoàn thiện báo cáo chương 2 Đồ án Web',
      courseId: courseWebId,
      categorySnapshot: 'Đồ án',
      mode: 'focus',
      plannedMinutes: 50,
      actualMinutes: 50,
      completedAt: now - 86_400_000,
      dateKey: addDaysToKey(today, -1),
    },
    {
      id: createId(),
      taskId: task3Id,
      taskTitleSnapshot: 'Chuẩn bị slide demo tiến độ tuần này',
      courseId: null,
      categorySnapshot: 'Công việc',
      mode: 'focus',
      plannedMinutes: 25,
      actualMinutes: 25,
      completedAt: now - 2 * 86_400_000,
      dateKey: addDaysToKey(today, -2),
    },
    {
      id: createId(),
      taskId: task2Id,
      taskTitleSnapshot: 'Giải 5 bài đồ thị Dijkstra & MST',
      courseId: courseAlgoId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 50,
      actualMinutes: 50,
      completedAt: now - 3 * 86_400_000,
      dateKey: addDaysToKey(today, -3),
    },
  ]

  const historicalOffsets: Array<{ daysAgo: number; minutes: number; label: string }> = [
    { daysAgo: 1, minutes: 25, label: 'Deep Work: Đồ án Web' },
    { daysAgo: 2, minutes: 50, label: 'Ôn tập Cấu trúc Dữ liệu' },
    { daysAgo: 3, minutes: 25, label: 'Luyện tập Quy hoạch động' },
    { daysAgo: 4, minutes: 75, label: 'Hoàn thiện tính năng đồng bộ lịch' },
    { daysAgo: 6, minutes: 45, label: 'Đọc tài liệu Machine Learning' },
    { daysAgo: 8, minutes: 90, label: 'Sprint hoàn thiện UI' },
    { daysAgo: 9, minutes: 60, label: 'Giải bài tập thuật toán' },
    { daysAgo: 11, minutes: 35, label: 'Review slide seminar' },
    { daysAgo: 14, minutes: 80, label: 'Thiết kế hệ thống' },
    { daysAgo: 16, minutes: 65, label: 'Lab Linear Regression' },
    { daysAgo: 22, minutes: 95, label: 'Deep Work: Đồ án' },
    { daysAgo: 30, minutes: 70, label: 'Luyện đề thuật toán' },
    { daysAgo: 41, minutes: 60, label: 'Học TypeScript nâng cao' },
    { daysAgo: 55, minutes: 85, label: 'Code đồ án môn học' },
  ]

  for (const h of historicalOffsets) {
    sessions.push({
      id: createId(),
      taskId: null,
      taskTitleSnapshot: h.label,
      courseId: courseWebId,
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: h.minutes,
      actualMinutes: h.minutes,
      completedAt: now - h.daysAgo * 86_400_000,
      dateKey: addDaysToKey(today, -h.daysAgo),
    })
  }

  const nowDate = new Date()
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes()
  const block1Start = Math.max(0, nowMinutes - 15)
  const block1End = Math.min(23 * 60 + 40, Math.max(block1Start + 30, nowMinutes + 45))
  const block2Start = Math.min(23 * 60 + 42, block1End + 15)
  const block2End = Math.min(23 * 60 + 55, block2Start + 60)

  const timeBlocks: TimeBlock[] = [
    {
      id: createId(),
      dateKey: today,
      title: 'Deep Work: Hoàn thiện báo cáo Đồ án Web',
      startTime: formatMinutesAsHHMM(block1Start),
      endTime: formatMinutesAsHHMM(block1End),
      category: 'Đồ án',
      createdAt: now - 3_600_000,
      updatedAt: now,
    },
  ]
  if (block2End > block2Start + 5) {
    timeBlocks.push({
      id: createId(),
      dateKey: today,
      title: 'Luyện giải 5 bài Đồ thị (Dijkstra & MST)',
      startTime: formatMinutesAsHHMM(block2Start),
      endTime: formatMinutesAsHHMM(block2End),
      category: 'Học tập',
      createdAt: now - 3_000_000,
      updatedAt: now,
    })
  }

  const scratchpadNotes: ScratchpadNote[] = [
    {
      id: createId(),
      content: 'npm run build && git status -sb\n# Kiểm tra .env.local không bị commit trước khi push',
      createdAt: now - 1_800_000,
      updatedAt: now - 1_200_000,
    },
    {
      id: createId(),
      content: 'Mẹo học tập: Chia phiên Pomodoro 50/10 kết hợp Brown Noise giúp tập trung sâu hơn khi đọc tài liệu dài.',
      createdAt: now - 600_000,
      updatedAt: now - 300_000,
    },
  ]

  const { error: cErr } = await supabase
    .from('study_items')
    .insert(courses.map((c) => courseToRow(userId, c)))
  if (cErr) throw new Error(cErr.message)

  const { error: tErr } = await supabase
    .from('tasks')
    .insert(tasks.map((t) => taskToRow(userId, t)))
  if (tErr) throw new Error(tErr.message)

  const { error: sErr } = await supabase
    .from('pomodoro_sessions')
    .insert(sessions.map((s) => sessionToRow(userId, s)))
  if (sErr) throw new Error(sErr.message)

  const { error: bErr } = await supabase
    .from('time_blocks')
    .insert(timeBlocks.map((b) => timeBlockToRow(userId, b)))
  if (bErr) throw new Error(bErr.message)

  const { error: nErr } = await supabase
    .from('scratchpad_notes')
    .insert(scratchpadNotes.map((n) => scratchpadToRow(userId, n)))
  if (nErr) throw new Error(nErr.message)

  return {
    coursesAdded: courses.length,
    tasksAdded: tasks.length,
    sessionsAdded: sessions.length,
    timeBlocksAdded: timeBlocks.length,
    notesAdded: scratchpadNotes.length,
  }
}
