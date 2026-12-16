export const TASK_CATEGORIES = ['Học tập', 'Đồ án', 'Công việc', 'Cá nhân'] as const
export type TaskCategory = (typeof TASK_CATEGORIES)[number]

export const TASK_PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

export const COURSE_TYPES = ['Môn học', 'Đồ án'] as const
export type CourseType = (typeof COURSE_TYPES)[number]

export const COURSE_COLORS = ['indigo', 'emerald', 'amber', 'rose', 'cyan', 'violet'] as const
export type CourseColor = (typeof COURSE_COLORS)[number]

export type ProgressMode = 'auto' | 'manual'
export type PomodoroPreset = '25-5' | '50-10' | 'custom'
export type PomodoroPhase = 'focus' | 'break'
export type PomodoroStatus = 'idle' | 'running' | 'paused'
export type ThemeMode = 'dark' | 'light'

export type NavTab = 'todo' | 'pomodoro' | 'study' | 'settings'

export interface Subtask {
  id: string
  title: string
  completed: boolean
}

export interface Task {
  id: string
  title: string
  notes: string
  category: TaskCategory
  priority: TaskPriority
  dueDate: string | null // YYYY-MM-DD local date, null = Inbox
  completed: boolean
  completedAt: number | null
  subtasks: Subtask[]
  courseId: string | null
  completedPomodoros: number
  createdAt: number
  updatedAt: number
}

export interface Milestone {
  id: string
  title: string
  completed: boolean
}

export interface Course {
  id: string
  name: string
  code: string
  type: CourseType
  color: CourseColor
  deadline: string | null // YYYY-MM-DD
  progressMode: ProgressMode
  manualProgress: number // 0 - 100
  milestones: Milestone[]
  notes: string
  createdAt: number
  updatedAt: number
}

export interface PomodoroSession {
  id: string
  taskId: string | null
  taskTitleSnapshot: string | null
  courseId: string | null
  categorySnapshot: TaskCategory | null
  mode: PomodoroPhase
  plannedMinutes: number
  actualMinutes: number
  completedAt: number
  dateKey: string // YYYY-MM-DD local date
}

export interface AppSettings {
  theme: ThemeMode
  soundEnabled: boolean
  pomodoroPreset: PomodoroPreset
  focusMinutes: number
  breakMinutes: number
}

export interface ActivePomodoroState {
  sessionId: string | null
  status: PomodoroStatus
  phase: PomodoroPhase
  selectedTaskId: string | null
  startedAt: number | null
  endTimestamp: number | null
  remainingMs: number
  plannedDurationMs: number
  focusMode: boolean
}

export interface AppStateEntry {
  key: string
  value: unknown
}

export interface BackupPayload {
  schemaVersion: number
  app: 'personal-productivity-hub'
  exportedAt: string
  data: {
    tasks: Task[]
    courses: Course[]
    pomodoroSessions: PomodoroSession[]
    settings?: AppSettings
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  soundEnabled: true,
  pomodoroPreset: '25-5',
  focusMinutes: 25,
  breakMinutes: 5,
}

export const DEFAULT_ACTIVE_POMODORO: ActivePomodoroState = {
  sessionId: null,
  status: 'idle',
  phase: 'focus',
  selectedTaskId: null,
  startedAt: null,
  endTimestamp: null,
  remainingMs: 25 * 60 * 1000,
  plannedDurationMs: 25 * 60 * 1000,
  focusMode: false,
}
