import { APP_STATE_KEYS, db } from './database'
import type {
  AiPromptDraft,
  AiTool,
  Course,
  CourseColor,
  CourseType,
  Milestone,
  PomodoroSession,
  ProgressMode,
  ScratchpadNote,
  Subtask,
  Task,
  TaskCategory,
  TaskPriority,
  TimeBlock,
} from './types'
import { createId } from '@/lib/utils'

export interface CreateTaskInput {
  title: string
  notes?: string
  category?: TaskCategory
  priority?: TaskPriority
  dueDate?: string | null
  courseId?: string | null
  subtasks?: Subtask[]
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const now = Date.now()
  const task: Task = {
    id: createId(),
    title: input.title.trim(),
    notes: input.notes?.trim() ?? '',
    category: input.category ?? 'Học tập',
    priority: input.priority ?? 'P2',
    dueDate: input.dueDate ?? null,
    completed: false,
    completedAt: null,
    subtasks: input.subtasks ?? [],
    courseId: input.courseId ?? null,
    completedPomodoros: 0,
    createdAt: now,
    updatedAt: now,
  }
  await db.tasks.add(task)
  return task
}

export async function updateTask(
  id: string,
  patch: Partial<Omit<Task, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.tasks.update(id, {
    ...patch,
    updatedAt: Date.now(),
  })
}

export async function toggleTaskCompleted(id: string): Promise<void> {
  const existing = await db.tasks.get(id)
  if (!existing) return
  const completed = !existing.completed
  await db.tasks.update(id, {
    completed,
    completedAt: completed ? Date.now() : null,
    updatedAt: Date.now(),
  })
}

export async function toggleSubtask(taskId: string, subtaskId: string): Promise<void> {
  const existing = await db.tasks.get(taskId)
  if (!existing) return
  const subtasks = existing.subtasks.map((s) =>
    s.id === subtaskId ? { ...s, completed: !s.completed } : s,
  )
  await db.tasks.update(taskId, { subtasks, updatedAt: Date.now() })
}

export async function addSubtask(taskId: string, title: string): Promise<void> {
  const trimmed = title.trim()
  if (!trimmed) return
  const existing = await db.tasks.get(taskId)
  if (!existing) return
  const subtasks: Subtask[] = [
    ...existing.subtasks,
    { id: createId(), title: trimmed, completed: false },
  ]
  await db.tasks.update(taskId, { subtasks, updatedAt: Date.now() })
}

export async function deleteSubtask(taskId: string, subtaskId: string): Promise<void> {
  const existing = await db.tasks.get(taskId)
  if (!existing) return
  const subtasks = existing.subtasks.filter((s) => s.id !== subtaskId)
  await db.tasks.update(taskId, { subtasks, updatedAt: Date.now() })
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.delete(id)
}

export interface CreateCourseInput {
  name: string
  code?: string
  type?: CourseType
  color?: CourseColor
  deadline?: string | null
  progressMode?: ProgressMode
  manualProgress?: number
  milestones?: Milestone[]
  notes?: string
}

export async function createCourse(input: CreateCourseInput): Promise<Course> {
  const now = Date.now()
  const course: Course = {
    id: createId(),
    name: input.name.trim(),
    code: input.code?.trim() ?? '',
    type: input.type ?? 'Môn học',
    color: input.color ?? 'indigo',
    deadline: input.deadline ?? null,
    progressMode: input.progressMode ?? 'auto',
    manualProgress: input.manualProgress ?? 0,
    milestones: input.milestones ?? [],
    notes: input.notes?.trim() ?? '',
    createdAt: now,
    updatedAt: now,
  }
  await db.courses.add(course)
  return course
}

export async function updateCourse(
  id: string,
  patch: Partial<Omit<Course, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.courses.update(id, {
    ...patch,
    updatedAt: Date.now(),
  })
}

export async function toggleMilestone(courseId: string, milestoneId: string): Promise<void> {
  const existing = await db.courses.get(courseId)
  if (!existing) return
  const milestones = existing.milestones.map((m) =>
    m.id === milestoneId ? { ...m, completed: !m.completed } : m,
  )
  await db.courses.update(courseId, { milestones, updatedAt: Date.now() })
}

export async function deleteCourse(id: string): Promise<void> {
  await db.transaction('rw', db.courses, db.tasks, async () => {
    await db.courses.delete(id)
    await db.tasks.where('courseId').equals(id).modify({ courseId: null, updatedAt: Date.now() })
  })
}

export interface CreateTimeBlockInput {
  dateKey: string
  title: string
  startTime: string
  endTime: string
  category?: TaskCategory
}

export async function createTimeBlock(input: CreateTimeBlockInput): Promise<TimeBlock> {
  const now = Date.now()
  const block: TimeBlock = {
    id: createId(),
    dateKey: input.dateKey,
    title: input.title.trim(),
    startTime: input.startTime,
    endTime: input.endTime,
    category: input.category ?? 'Đồ án',
    createdAt: now,
    updatedAt: now,
  }
  await db.timeBlocks.add(block)
  return block
}

export async function updateTimeBlock(
  id: string,
  patch: Partial<Omit<TimeBlock, 'id' | 'createdAt'>>,
): Promise<void> {
  await db.timeBlocks.update(id, {
    ...patch,
    updatedAt: Date.now(),
  })
}

export async function deleteTimeBlock(id: string): Promise<void> {
  await db.timeBlocks.delete(id)
}

export async function createScratchpadNote(content = ''): Promise<ScratchpadNote> {
  const now = Date.now()
  const note: ScratchpadNote = {
    id: createId(),
    content,
    createdAt: now,
    updatedAt: now,
  }
  await db.scratchpadNotes.add(note)
  return note
}

export async function updateScratchpadNote(id: string, content: string): Promise<void> {
  await db.scratchpadNotes.update(id, {
    content,
    updatedAt: Date.now(),
  })
}

export async function deleteScratchpadNote(id: string): Promise<void> {
  await db.scratchpadNotes.delete(id)
}

export async function createAiTool(input: { name: string; note?: string }): Promise<AiTool> {
  const now = Date.now()
  const tool: AiTool = {
    id: createId(),
    name: input.name.trim(),
    note: input.note?.trim() ?? '',
    status: 'ready',
    cooldownUntil: null,
    cooldownLabel: null,
    createdAt: now,
    updatedAt: now,
  }
  await db.aiTools.add(tool)
  return tool
}

export async function startAiToolCooldown(
  id: string,
  cooldownUntil: number,
  cooldownLabel: string,
): Promise<void> {
  await db.aiTools.update(id, {
    status: 'cooldown',
    cooldownUntil,
    cooldownLabel,
    updatedAt: Date.now(),
  })
}

export async function setAiToolStatus(
  id: string,
  status: 'ready' | 'low',
): Promise<void> {
  await db.aiTools.update(id, {
    status,
    cooldownUntil: null,
    cooldownLabel: null,
    updatedAt: Date.now(),
  })
}

export async function deleteAiTool(id: string): Promise<void> {
  await db.aiTools.delete(id)
}

export async function saveAiPromptDraft(context: string, request: string): Promise<void> {
  const value: AiPromptDraft = {
    context,
    request,
    updatedAt: Date.now(),
  }
  await db.appState.put({
    key: APP_STATE_KEYS.AI_PROMPT_DRAFT,
    value,
  })
}

export interface AddManualSessionInput {
  minutes: number
  dateKey: string
  label?: string
  taskId?: string | null
  courseId?: string | null
}

export async function addManualFocusSession(
  input: AddManualSessionInput,
): Promise<PomodoroSession> {
  const mins = Math.min(360, Math.max(1, Math.round(input.minutes)))
  const task = input.taskId ? await db.tasks.get(input.taskId) : undefined
  const courseId = input.courseId ?? task?.courseId ?? null
  const label = input.label?.trim() || task?.title || 'Manual Focus Session'

  const session: PomodoroSession = {
    id: createId(),
    taskId: task?.id ?? null,
    taskTitleSnapshot: label,
    courseId,
    categorySnapshot: task?.category ?? null,
    mode: 'focus',
    plannedMinutes: mins,
    actualMinutes: mins,
    completedAt: Date.now(),
    dateKey: input.dateKey,
  }
  await db.pomodoroSessions.add(session)
  return session
}
