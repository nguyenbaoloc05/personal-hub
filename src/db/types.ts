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
export const THEME_MODES = [
  'engineer-dark',
  'academic-paper',
  'botanical-lab',
  'blossom-lavender',
  'oceanic-pro',
  'midnight-glow',
] as const
export type ThemeMode = (typeof THEME_MODES)[number]

export const DARK_THEMES: ReadonlySet<ThemeMode> = new Set(['engineer-dark', 'midnight-glow'])

export type LayoutMode = 'clean' | 'command-center'

export type NavTab =
  | 'dashboard'
  | 'calendar'
  | 'todo'
  | 'pomodoro'
  | 'study'
  | 'telemetry'
  | 'collab'
  | 'ai'
  | 'scratchpad'
  | 'settings'
export type AiToolStatus = 'ready' | 'low' | 'cooldown'

export const CALENDAR_COLORS = ['study', 'work', 'project', 'sport', 'personal', 'auto'] as const
export type CalendarColor = (typeof CALENDAR_COLORS)[number]

export const CALENDAR_RECURRENCES = ['none', 'daily', 'weekly', 'monthly'] as const
export type CalendarRecurrence = (typeof CALENDAR_RECURRENCES)[number]

export function normalizeThemeMode(raw: unknown): ThemeMode {
  if (raw === 'engineer-dark' || raw === 'dark') return 'engineer-dark'
  if (raw === 'academic-paper') return 'academic-paper'
  if (raw === 'botanical-lab') return 'botanical-lab'
  if (raw === 'blossom-lavender') return 'blossom-lavender'
  if (raw === 'oceanic-pro' || raw === 'minimal-calm' || raw === 'light') return 'oceanic-pro'
  if (raw === 'midnight-glow' || raw === 'midnight-nord') return 'midnight-glow'
  return 'engineer-dark'
}

export function normalizeLayoutMode(raw: unknown): LayoutMode {
  return raw === 'clean' ? 'clean' : 'command-center'
}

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
  estimatedMinutes?: number | null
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

export interface LaunchLink {
  id: string
  name: string
  subtitle: string
  url: string
}

export interface FocusPlaylistItem {
  id: string
  title: string
  url: string
  videoId: string | null
  playlistId: string | null
  category?: string
}

export interface AppSettings {
  theme: ThemeMode
  layoutMode: LayoutMode
  soundEnabled: boolean
  pomodoroPreset: PomodoroPreset
  focusMinutes: number
  breakMinutes: number
  dailyFocusGoalMinutes: number
  workLinks: LaunchLink[]
  breakLinks: LaunchLink[]
  focusPlaylists: FocusPlaylistItem[]
  onboardingCompleted: boolean
  dynamicIslandEnabled: boolean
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

export interface TimeBlock {
  id: string
  dateKey: string // YYYY-MM-DD local date
  title: string
  startTime: string // HH:mm (24h)
  endTime: string // HH:mm (24h)
  category: TaskCategory
  createdAt: number
  updatedAt: number
}

export interface ScratchpadNote {
  id: string
  content: string
  pinned?: boolean
  createdAt: number
  updatedAt: number
}

export interface CalendarEvent {
  id: string
  title: string
  description: string
  location: string
  startAt: string // ISO timestamptz
  endAt: string // ISO timestamptz
  allDay: boolean
  color: CalendarColor
  recurrence: CalendarRecurrence
  recurrenceDays: number[] // JS weekday: 0=CN, 1=T2..6=T7
  recurrenceUntil: string | null // YYYY-MM-DD
  reminders: number[] // minutes before startAt, e.g. [0, 10, 30]
  createdAt: number
  updatedAt: number
}

export interface AiTool {
  id: string
  name: string
  note: string
  status: AiToolStatus
  cooldownUntil: number | null
  cooldownLabel: string | null
  createdAt: number
  updatedAt: number
}

export interface AiPromptDraft {
  context: string
  request: string
  updatedAt: number
}

export interface UserProfileLite {
  id: string
  username: string
  avatarUrl: string | null
}

export interface StudyRoom {
  id: string
  code: string
  name: string
  createdBy: string
  createdAt: number
}

export interface StudyRoomLeaderboardEntry {
  userId: string
  username: string
  avatarUrl: string | null
  joinedAt: number
  minutes7d: number
  sessions7d: number
}

export interface TeamProject {
  id: string
  name: string
  description: string
  createdBy: string
  createdAt: number
}

export interface TeamProjectMember {
  userId: string
  username: string
  avatarUrl: string | null
  role: 'owner' | 'member'
  joinedAt: number
}

export type TeamTaskStatus = 'todo' | 'doing' | 'done'

export interface TeamTask {
  id: string
  projectId: string
  title: string
  status: TeamTaskStatus
  priority: TaskPriority
  assigneeId: string | null
  dueDate: string | null
  createdBy: string
  createdAt: number
  updatedAt: number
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
    timeBlocks?: TimeBlock[]
    scratchpadNotes?: ScratchpadNote[]
    calendarEvents?: CalendarEvent[]
    aiTools?: AiTool[]
    aiPromptDraft?: AiPromptDraft
    settings?: AppSettings
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'engineer-dark',
  layoutMode: 'command-center',
  soundEnabled: true,
  pomodoroPreset: '25-5',
  focusMinutes: 25,
  breakMinutes: 5,
  dailyFocusGoalMinutes: 60,
  onboardingCompleted: true,
  dynamicIslandEnabled: true,
  workLinks: [
    {
      id: 'blackboard',
      name: 'Blackboard HCMIU',
      subtitle: 'Cổng học tập & bài tập IU',
      url: 'https://blackboard.hcmiu.edu.vn/webapps/login/?new_loc=%2Fwebapps%2Fportal%2Fexecute%2FdefaultTab',
    },
    {
      id: 'gmail',
      name: 'Gmail',
      subtitle: 'Hộp thư công việc & trường học',
      url: 'https://mail.google.com',
    },
    {
      id: 'chatgpt',
      name: 'ChatGPT',
      subtitle: 'Trợ lý code & tra cứu nhanh',
      url: 'https://chatgpt.com',
    },
    {
      id: 'gemini',
      name: 'Gemini',
      subtitle: 'Nghiên cứu & phân tích tài liệu',
      url: 'https://gemini.google.com',
    },
  ],
  breakLinks: [
    {
      id: 'youtube',
      name: 'YouTube',
      subtitle: 'Video giải trí trong giờ nghỉ',
      url: 'https://youtube.com',
    },
    {
      id: 'facebook',
      name: 'Facebook',
      subtitle: 'Mạng xã hội & tin nhắn',
      url: 'https://facebook.com',
    },
  ],
  focusPlaylists: [
    {
      id: 'yt-lofi-study',
      title: 'Lofi Girl — Beats to Study / Relax',
      url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
      videoId: 'jfKfPfyJRdk',
      playlistId: null,
      category: 'Lo-fi',
    },
    {
      id: 'yt-lofi-synthwave',
      title: 'Lofi Girl — Synthwave Radio (Coding)',
      url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
      videoId: '4xDzrJKXOOY',
      playlistId: null,
      category: 'Synthwave',
    },
    {
      id: 'yt-lofi-session',
      title: '1 A.M Study Session — Lo-fi Chill',
      url: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
      videoId: 'lTRiuFIWV54',
      playlistId: null,
      category: 'Piano / Chill',
    },
    {
      id: 'yt-best-lofi',
      title: 'Best of Lofi Hip Hop — Deep Focus Mix',
      url: 'https://www.youtube.com/watch?v=n61ULEU7CO0',
      videoId: 'n61ULEU7CO0',
      playlistId: null,
      category: 'Ambient',
    },
  ],
}

export const DEFAULT_AI_PROMPT_DRAFT: AiPromptDraft = {
  context: '',
  request: '',
  updatedAt: 0,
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
