import * as React from 'react'
import { useAuth } from '@/features/auth/AuthContext'
import { useTheme } from '@/components/layout/ThemeProvider'
import { useToast } from '@/components/ui/toast'
import {
  DEFAULT_ACTIVE_POMODORO,
  DEFAULT_AI_PROMPT_DRAFT,
  DEFAULT_SETTINGS,
  type ActivePomodoroState,
  type AiPromptDraft,
  type AiTool,
  type AppSettings,
  type BackupPayload,
  type CalendarColor,
  type CalendarEvent,
  type CalendarRecurrence,
  type Course,
  type CourseColor,
  type CourseType,
  type Milestone,
  type PomodoroSession,
  type ProgressMode,
  type ScratchpadNote,
  type Subtask,
  type Task,
  type TaskCategory,
  type TaskPriority,
  type TimeBlock,
} from '@/db/types'
import { BACKUP_SCHEMA_VERSION, type ParsedBackup } from '@/db/backup'
import {
  clearAllSupabaseUserData,
  deleteAiToolRemote,
  deleteCalendarEventRemote,
  deleteCourseRemote,
  deleteScratchpadRemote,
  deleteTaskRemote,
  deleteTimeBlockRemote,
  fetchAllUserData,
  importBackupToSupabase,
  importLocalDexieToSupabase,
  insertSessionRemote,
  seedSampleDataToSupabase,
  upsertAiToolRemote,
  upsertCalendarEventRemote,
  upsertCourseRemote,
  upsertScratchpadRemote,
  upsertTaskRemote,
  upsertTimeBlockRemote,
  upsertUserSettingsRemote,
  type LocalDexieSummary,
} from '@/lib/supabaseRepository'
import { createId } from '@/lib/utils'
import { getTodayKey } from '@/lib/date'

export interface CreateTaskInput {
  title: string
  notes?: string
  category?: TaskCategory
  priority?: TaskPriority
  dueDate?: string | null
  courseId?: string | null
  subtasks?: Subtask[]
  estimatedMinutes?: number | null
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

export interface CreateTimeBlockInput {
  dateKey: string
  title: string
  startTime: string
  endTime: string
  category?: TaskCategory
}

export interface AddManualSessionInput {
  minutes: number
  dateKey: string
  label?: string
  taskId?: string | null
  courseId?: string | null
}

export interface CreateCalendarEventInput {
  title: string
  description?: string
  location?: string
  startAt: string
  endAt: string
  allDay?: boolean
  color?: CalendarColor
  recurrence?: CalendarRecurrence
  recurrenceDays?: number[]
  recurrenceUntil?: string | null
  reminders?: number[]
}

interface DataContextValue {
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
  loading: boolean
  hasHydratedRemote: boolean
  isOnline: boolean
  isSyncing: boolean
  lastSyncedAt: number | null
  syncError: string | null
  refreshData: (silent?: boolean) => Promise<void>
  // Tasks
  createTask: (input: CreateTaskInput) => Promise<Task>
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  toggleTaskCompleted: (id: string) => Promise<void>
  rescheduleOverdueTasksToToday: () => Promise<number>
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>
  addSubtask: (taskId: string, title: string) => Promise<void>
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>
  // Courses
  createCourse: (input: CreateCourseInput) => Promise<Course>
  updateCourse: (id: string, patch: Partial<Omit<Course, 'id' | 'createdAt'>>) => Promise<void>
  deleteCourse: (id: string) => Promise<void>
  toggleMilestone: (courseId: string, milestoneId: string) => Promise<void>
  // Time-blocks
  createTimeBlock: (input: CreateTimeBlockInput) => Promise<TimeBlock>
  updateTimeBlock: (
    id: string,
    patch: Partial<Omit<TimeBlock, 'id' | 'createdAt'>>,
  ) => Promise<void>
  deleteTimeBlock: (id: string) => Promise<void>
  // Scratchpad
  upsertScratchpadNote: (note: ScratchpadNote, immediate?: boolean) => void
  toggleScratchpadPinned: (id: string) => Promise<void>
  flushScratchpadNote: (id: string) => Promise<void>
  deleteScratchpadNote: (id: string) => Promise<void>
  // Calendar Events
  createCalendarEvent: (input: CreateCalendarEventInput) => Promise<CalendarEvent>
  updateCalendarEvent: (
    id: string,
    patch: Partial<Omit<CalendarEvent, 'id' | 'createdAt'>>,
  ) => Promise<void>
  deleteCalendarEvent: (id: string) => Promise<void>
  // AI Workbench
  createAiTool: (input: { name: string; note?: string }) => Promise<AiTool>
  startAiToolCooldown: (id: string, cooldownUntil: number, cooldownLabel: string) => Promise<void>
  setAiToolStatus: (id: string, status: 'ready' | 'low') => Promise<void>
  deleteAiTool: (id: string) => Promise<void>
  saveAiPromptDraft: (context: string, request: string, immediate?: boolean) => void
  flushAiPromptDraft: () => Promise<void>
  // Pomodoro & Telemetry
  saveActivePomodoro: (next: ActivePomodoroState) => Promise<void>
  recordFocusPomodoroSession: (session: PomodoroSession) => Promise<void>
  addManualFocusSession: (input: AddManualSessionInput) => Promise<PomodoroSession>
  // Settings & Data Management
  patchSettings: (patch: Partial<AppSettings>) => Promise<void>
  exportJsonBackup: () => void
  importJsonBackup: (
    backup: ParsedBackup,
    mode: 'merge' | 'replace',
  ) => Promise<{
    tasks: number
    courses: number
    sessions: number
    timeBlocks: number
    scratchpadNotes: number
    aiTools: number
  }>
  importLocalDexieData: () => Promise<LocalDexieSummary>
  seedSampleData: () => Promise<{
    coursesAdded: number
    tasksAdded: number
    sessionsAdded: number
    timeBlocksAdded: number
    notesAdded: number
  }>
  clearAllData: () => Promise<void>
}

const DataContext = React.createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const { syncThemeFromRemote } = useTheme()
  const { toast } = useToast()

  const userId = user?.id ?? null

  const [tasks, setTasks] = React.useState<Task[]>([])
  const [courses, setCourses] = React.useState<Course[]>([])
  const [sessions, setSessions] = React.useState<PomodoroSession[]>([])
  const [timeBlocks, setTimeBlocks] = React.useState<TimeBlock[]>([])
  const [scratchpadNotes, setScratchpadNotes] = React.useState<ScratchpadNote[]>([])
  const [calendarEvents, setCalendarEvents] = React.useState<CalendarEvent[]>([])
  const [aiTools, setAiTools] = React.useState<AiTool[]>([])
  const [settings, setSettings] = React.useState<AppSettings>(DEFAULT_SETTINGS)
  const [activePomodoro, setActivePomodoro] =
    React.useState<ActivePomodoroState>(DEFAULT_ACTIVE_POMODORO)
  const [aiPromptDraft, setAiPromptDraft] =
    React.useState<AiPromptDraft>(DEFAULT_AI_PROMPT_DRAFT)
  const [loading, setLoading] = React.useState<boolean>(false)
  const [hasHydratedRemote, setHasHydratedRemote] = React.useState<boolean>(false)
  const [isOnline, setIsOnline] = React.useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [isSyncing, setIsSyncing] = React.useState<boolean>(false)
  const [lastSyncedAt, setLastSyncedAt] = React.useState<number | null>(null)
  const [syncError, setSyncError] = React.useState<string | null>(null)
  const lastSyncedAtRef = React.useRef<number | null>(null)
  lastSyncedAtRef.current = lastSyncedAt
  const tabIdRef = React.useRef<string>(createId())
  const broadcastRef = React.useRef<BroadcastChannel | null>(null)

  const tasksRef = React.useRef(tasks)
  tasksRef.current = tasks
  const coursesRef = React.useRef(courses)
  coursesRef.current = courses
  const sessionsRef = React.useRef(sessions)
  sessionsRef.current = sessions
  const timeBlocksRef = React.useRef(timeBlocks)
  timeBlocksRef.current = timeBlocks
  const notesRef = React.useRef(scratchpadNotes)
  notesRef.current = scratchpadNotes
  const calendarEventsRef = React.useRef(calendarEvents)
  calendarEventsRef.current = calendarEvents
  const aiToolsRef = React.useRef(aiTools)
  aiToolsRef.current = aiTools
  const settingsRef = React.useRef(settings)
  settingsRef.current = settings
  const draftRef = React.useRef(aiPromptDraft)
  draftRef.current = aiPromptDraft

  const noteDebounceTimersRef = React.useRef<Map<string, number>>(new Map())
  const pendingNotesRef = React.useRef<Map<string, ScratchpadNote>>(new Map())
  const scratchpadSnapshotsRef = React.useRef<Map<string, ScratchpadNote | null>>(new Map())
  const draftDebounceRef = React.useRef<number | null>(null)
  const pendingDraftRef = React.useRef<AiPromptDraft | null>(null)

  const notifySyncError = React.useCallback(
    (err: unknown, contextLabel: string) => {
      const msg = err instanceof Error ? err.message : 'Lỗi đồng bộ Supabase'
      setSyncError(msg)
      toast({
        title: `Không thể lưu ${contextLabel}`,
        description: msg,
        variant: 'error',
      })
    },
    [toast],
  )

  const notifyOtherTabs = React.useCallback(() => {
    try {
      broadcastRef.current?.postMessage({ type: 'mutated', from: tabIdRef.current, userId })
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, [userId])

  const refreshData = React.useCallback(
    async (silent = false) => {
      if (!userId) {
        setTasks([])
        setCourses([])
        setSessions([])
        setTimeBlocks([])
        setScratchpadNotes([])
        setCalendarEvents([])
        setAiTools([])
        setSettings(DEFAULT_SETTINGS)
        setActivePomodoro(DEFAULT_ACTIVE_POMODORO)
        setAiPromptDraft(DEFAULT_AI_PROMPT_DRAFT)
        setSyncError(null)
        setLastSyncedAt(null)
        setHasHydratedRemote(false)
        return
      }

      if (!silent) setLoading(true)
      setIsSyncing(true)
      setSyncError(null)
      try {
        const hydrated = await fetchAllUserData(userId)
        setTasks(hydrated.tasks)
        setCourses(hydrated.courses)
        setSessions(hydrated.sessions)
        setTimeBlocks(hydrated.timeBlocks)
        setScratchpadNotes(hydrated.scratchpadNotes)
        setCalendarEvents(hydrated.calendarEvents)
        setAiTools(hydrated.aiTools)
        setSettings(hydrated.settings)
        setActivePomodoro(hydrated.activePomodoro)
        setAiPromptDraft(hydrated.aiPromptDraft)
        syncThemeFromRemote(hydrated.settings.theme)
        setLastSyncedAt(Date.now())
        setHasHydratedRemote(true)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không thể tải dữ liệu từ Supabase.'
        setSyncError(msg)
      } finally {
        if (!silent) setLoading(false)
        setIsSyncing(false)
      }
    },
    [userId, syncThemeFromRemote],
  )

  React.useEffect(() => {
    void refreshData(false)
  }, [refreshData])

  // Online/offline detection + stale tab refocus resync + cross-tab BroadcastChannel sync
  React.useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      toast({
        title: 'Đã kết nối lại Internet',
        description: 'Đang đồng bộ dữ liệu mới nhất với Supabase.',
        variant: 'success',
      })
      if (userId) void refreshData(true)
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && userId && navigator.onLine) {
        const stale =
          lastSyncedAtRef.current === null || Date.now() - lastSyncedAtRef.current > 45_000
        if (stale) void refreshData(true)
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('pph-sync')
        broadcastRef.current = channel
        channel.onmessage = (event) => {
          const data = event.data as { type?: string; from?: string; userId?: string } | null
          if (
            data &&
            data.type === 'mutated' &&
            data.from !== tabIdRef.current &&
            data.userId === userId
          ) {
            void refreshData(true)
          }
        }
      } catch {
        // Ignore unsupported BroadcastChannel
      }
    }

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
      if (channel) {
        channel.close()
        broadcastRef.current = null
      }
    }
  }, [userId, refreshData])

  // Flush any pending debounced note/draft edits on unmount or tab hide
  React.useEffect(() => {
    const flushAll = () => {
      if (!userId) return
      for (const [id, note] of pendingNotesRef.current.entries()) {
        const timer = noteDebounceTimersRef.current.get(id)
        if (timer) window.clearTimeout(timer)
        noteDebounceTimersRef.current.delete(id)
        pendingNotesRef.current.delete(id)
        void upsertScratchpadRemote(userId, note).catch(() => {})
      }
      if (pendingDraftRef.current) {
        if (draftDebounceRef.current) window.clearTimeout(draftDebounceRef.current)
        draftDebounceRef.current = null
        const draft = pendingDraftRef.current
        pendingDraftRef.current = null
        void upsertUserSettingsRemote(userId, { aiPromptDraft: draft }).catch(() => {})
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushAll()
    }
    window.addEventListener('beforeunload', flushAll)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      flushAll()
      window.removeEventListener('beforeunload', flushAll)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [userId])

  // --- Tasks ---
  const createTask = React.useCallback(
    async (input: CreateTaskInput): Promise<Task> => {
      if (!userId) throw new Error('Chưa đăng nhập')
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
        estimatedMinutes:
          typeof input.estimatedMinutes === 'number' &&
          Number.isFinite(input.estimatedMinutes) &&
          input.estimatedMinutes >= 5
            ? Math.min(480, Math.round(input.estimatedMinutes))
            : null,
        createdAt: now,
        updatedAt: now,
      }
      setTasks((prev) => [task, ...prev])
      try {
        await upsertTaskRemote(userId, task)
      } catch (err) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id))
        notifySyncError(err, 'nhiệm vụ')
        throw err
      }
      return task
    },
    [userId, notifySyncError],
  )

  const updateTask = React.useCallback(
    async (id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>) => {
      if (!userId) return
      const existing = tasksRef.current.find((t) => t.id === id)
      if (!existing) return
      const updated: Task = { ...existing, ...patch, updatedAt: Date.now() }
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)))
      try {
        await upsertTaskRemote(userId, updated)
      } catch (err) {
        setTasks((prev) => prev.map((t) => (t.id === id ? existing : t)))
        notifySyncError(err, 'nhiệm vụ')
      }
    },
    [userId, notifySyncError],
  )

  const deleteTask = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = tasksRef.current.find((t) => t.id === id)
      setTasks((prev) => prev.filter((t) => t.id !== id))
      try {
        await deleteTaskRemote(userId, id)
      } catch (err) {
        if (existing) setTasks((prev) => [existing, ...prev])
        notifySyncError(err, 'nhiệm vụ')
      }
    },
    [userId, notifySyncError],
  )

  const toggleTaskCompleted = React.useCallback(
    async (id: string) => {
      const existing = tasksRef.current.find((t) => t.id === id)
      if (!existing) return
      const completed = !existing.completed
      await updateTask(id, { completed, completedAt: completed ? Date.now() : null })
      notifyOtherTabs()
    },
    [updateTask, notifyOtherTabs],
  )

  const rescheduleOverdueTasksToToday = React.useCallback(async (): Promise<number> => {
    if (!userId) return 0
    const todayKey = getTodayKey()
    const overdue = tasksRef.current.filter(
      (t) => !t.completed && t.dueDate !== null && t.dueDate < todayKey,
    )
    if (overdue.length === 0) return 0

    const now = Date.now()
    const updatedMap = new Map<string, Task>(
      overdue.map((t) => [t.id, { ...t, dueDate: todayKey, updatedAt: now }]),
    )
    const prevTasks = tasksRef.current
    setTasks((prev) => prev.map((t) => updatedMap.get(t.id) ?? t))
    setIsSyncing(true)
    try {
      await Promise.all(
        Array.from(updatedMap.values()).map((t) => upsertTaskRemote(userId, t)),
      )
      setLastSyncedAt(Date.now())
      notifyOtherTabs()
      return overdue.length
    } catch (err) {
      setTasks(prevTasks)
      notifySyncError(err, 'dời hạn nhiệm vụ')
      return 0
    } finally {
      setIsSyncing(false)
    }
  }, [userId, notifySyncError, notifyOtherTabs])

  const toggleSubtask = React.useCallback(
    async (taskId: string, subtaskId: string) => {
      const existing = tasksRef.current.find((t) => t.id === taskId)
      if (!existing) return
      const subtasks = existing.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed } : s,
      )
      await updateTask(taskId, { subtasks })
    },
    [updateTask],
  )

  const addSubtask = React.useCallback(
    async (taskId: string, title: string) => {
      const trimmed = title.trim()
      if (!trimmed) return
      const existing = tasksRef.current.find((t) => t.id === taskId)
      if (!existing) return
      const subtasks: Subtask[] = [
        ...existing.subtasks,
        { id: createId(), title: trimmed, completed: false },
      ]
      await updateTask(taskId, { subtasks })
    },
    [updateTask],
  )

  const deleteSubtask = React.useCallback(
    async (taskId: string, subtaskId: string) => {
      const existing = tasksRef.current.find((t) => t.id === taskId)
      if (!existing) return
      const subtasks = existing.subtasks.filter((s) => s.id !== subtaskId)
      await updateTask(taskId, { subtasks })
    },
    [updateTask],
  )

  // --- Courses (study_items) ---
  const createCourse = React.useCallback(
    async (input: CreateCourseInput): Promise<Course> => {
      if (!userId) throw new Error('Chưa đăng nhập')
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
      setCourses((prev) => [course, ...prev])
      try {
        await upsertCourseRemote(userId, course)
      } catch (err) {
        setCourses((prev) => prev.filter((c) => c.id !== course.id))
        notifySyncError(err, 'môn học / đồ án')
        throw err
      }
      return course
    },
    [userId, notifySyncError],
  )

  const updateCourse = React.useCallback(
    async (id: string, patch: Partial<Omit<Course, 'id' | 'createdAt'>>) => {
      if (!userId) return
      const existing = coursesRef.current.find((c) => c.id === id)
      if (!existing) return
      const updated: Course = { ...existing, ...patch, updatedAt: Date.now() }
      setCourses((prev) => prev.map((c) => (c.id === id ? updated : c)))
      try {
        await upsertCourseRemote(userId, updated)
      } catch (err) {
        setCourses((prev) => prev.map((c) => (c.id === id ? existing : c)))
        notifySyncError(err, 'môn học / đồ án')
      }
    },
    [userId, notifySyncError],
  )

  const deleteCourse = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = coursesRef.current.find((c) => c.id === id)
      setCourses((prev) => prev.filter((c) => c.id !== id))
      setTasks((prev) => prev.map((t) => (t.courseId === id ? { ...t, courseId: null } : t)))
      try {
        await deleteCourseRemote(userId, id)
      } catch (err) {
        if (existing) setCourses((prev) => [existing, ...prev])
        notifySyncError(err, 'môn học / đồ án')
      }
    },
    [userId, notifySyncError],
  )

  const toggleMilestone = React.useCallback(
    async (courseId: string, milestoneId: string) => {
      const existing = coursesRef.current.find((c) => c.id === courseId)
      if (!existing) return
      const milestones = existing.milestones.map((m) =>
        m.id === milestoneId ? { ...m, completed: !m.completed } : m,
      )
      await updateCourse(courseId, { milestones })
    },
    [updateCourse],
  )

  // --- Time-blocks ---
  const createTimeBlock = React.useCallback(
    async (input: CreateTimeBlockInput): Promise<TimeBlock> => {
      if (!userId) throw new Error('Chưa đăng nhập')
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
      setTimeBlocks((prev) => [...prev, block])
      try {
        await upsertTimeBlockRemote(userId, block)
      } catch (err) {
        setTimeBlocks((prev) => prev.filter((b) => b.id !== block.id))
        notifySyncError(err, 'time-block')
        throw err
      }
      return block
    },
    [userId, notifySyncError],
  )

  const updateTimeBlock = React.useCallback(
    async (id: string, patch: Partial<Omit<TimeBlock, 'id' | 'createdAt'>>) => {
      if (!userId) return
      const existing = timeBlocksRef.current.find((b) => b.id === id)
      if (!existing) return
      const updated: TimeBlock = { ...existing, ...patch, updatedAt: Date.now() }
      setTimeBlocks((prev) => prev.map((b) => (b.id === id ? updated : b)))
      try {
        await upsertTimeBlockRemote(userId, updated)
      } catch (err) {
        setTimeBlocks((prev) => prev.map((b) => (b.id === id ? existing : b)))
        notifySyncError(err, 'time-block')
      }
    },
    [userId, notifySyncError],
  )

  const deleteTimeBlock = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = timeBlocksRef.current.find((b) => b.id === id)
      setTimeBlocks((prev) => prev.filter((b) => b.id !== id))
      try {
        await deleteTimeBlockRemote(userId, id)
      } catch (err) {
        if (existing) setTimeBlocks((prev) => [...prev, existing])
        notifySyncError(err, 'time-block')
      }
    },
    [userId, notifySyncError],
  )

  // --- Scratchpad (optimistic + snapshot rollback + debounced sync + explicit flush) ---
  const rollbackScratchpadNote = React.useCallback((id: string) => {
    if (!scratchpadSnapshotsRef.current.has(id)) return
    const snapshot = scratchpadSnapshotsRef.current.get(id) ?? null
    scratchpadSnapshotsRef.current.delete(id)
    setScratchpadNotes((prev) => {
      if (snapshot === null) return prev.filter((n) => n.id !== id)
      const exists = prev.some((n) => n.id === id)
      return exists ? prev.map((n) => (n.id === id ? snapshot : n)) : [snapshot, ...prev]
    })
  }, [])

  const flushScratchpadNote = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const timer = noteDebounceTimersRef.current.get(id)
      if (timer) {
        window.clearTimeout(timer)
        noteDebounceTimersRef.current.delete(id)
      }
      const pending = pendingNotesRef.current.get(id)
      if (!pending) return
      pendingNotesRef.current.delete(id)
      try {
        await upsertScratchpadRemote(userId, pending)
        scratchpadSnapshotsRef.current.delete(id)
        setLastSyncedAt(Date.now())
        notifyOtherTabs()
      } catch (err) {
        rollbackScratchpadNote(id)
        notifySyncError(err, 'ghi chú Scratchpad')
      }
    },
    [userId, notifySyncError, notifyOtherTabs, rollbackScratchpadNote],
  )

  const upsertScratchpadNote = React.useCallback(
    (note: ScratchpadNote, immediate = false) => {
      if (!userId) return
      if (!scratchpadSnapshotsRef.current.has(note.id)) {
        const existing = notesRef.current.find((n) => n.id === note.id) ?? null
        scratchpadSnapshotsRef.current.set(note.id, existing)
      }

      setScratchpadNotes((prev) => {
        const exists = prev.some((n) => n.id === note.id)
        return exists ? prev.map((n) => (n.id === note.id ? note : n)) : [note, ...prev]
      })

      pendingNotesRef.current.set(note.id, note)
      const prevTimer = noteDebounceTimersRef.current.get(note.id)
      if (prevTimer) window.clearTimeout(prevTimer)

      if (immediate) {
        noteDebounceTimersRef.current.delete(note.id)
        pendingNotesRef.current.delete(note.id)
        void upsertScratchpadRemote(userId, note)
          .then(() => {
            scratchpadSnapshotsRef.current.delete(note.id)
            setLastSyncedAt(Date.now())
            notifyOtherTabs()
          })
          .catch((err) => {
            rollbackScratchpadNote(note.id)
            notifySyncError(err, 'ghi chú Scratchpad')
          })
        return
      }

      const timer = window.setTimeout(() => {
        void flushScratchpadNote(note.id)
      }, 380)
      noteDebounceTimersRef.current.set(note.id, timer)
    },
    [userId, flushScratchpadNote, notifySyncError, notifyOtherTabs, rollbackScratchpadNote],
  )

  const toggleScratchpadPinned = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = notesRef.current.find((n) => n.id === id)
      if (!existing) return
      const updated: ScratchpadNote = {
        ...existing,
        pinned: !existing.pinned,
        updatedAt: Date.now(),
      }
      setScratchpadNotes((prev) => prev.map((n) => (n.id === id ? updated : n)))
      try {
        await upsertScratchpadRemote(userId, updated)
        setLastSyncedAt(Date.now())
        notifyOtherTabs()
      } catch (err) {
        setScratchpadNotes((prev) => prev.map((n) => (n.id === id ? existing : n)))
        notifySyncError(err, 'ghim ghi chú')
      }
    },
    [userId, notifySyncError, notifyOtherTabs],
  )

  const deleteScratchpadNote = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const timer = noteDebounceTimersRef.current.get(id)
      if (timer) {
        window.clearTimeout(timer)
        noteDebounceTimersRef.current.delete(id)
      }
      pendingNotesRef.current.delete(id)

      const existing = notesRef.current.find((n) => n.id === id)
      setScratchpadNotes((prev) => prev.filter((n) => n.id !== id))
      try {
        await deleteScratchpadRemote(userId, id)
      } catch (err) {
        if (existing) setScratchpadNotes((prev) => [existing, ...prev])
        notifySyncError(err, 'ghi chú Scratchpad')
      }
    },
    [userId, notifySyncError],
  )

  // --- Calendar Events ---
  const createCalendarEvent = React.useCallback(
    async (input: CreateCalendarEventInput): Promise<CalendarEvent> => {
      if (!userId) throw new Error('Chưa đăng nhập')
      const now = Date.now()
      const ev: CalendarEvent = {
        id: createId(),
        title: input.title.trim(),
        description: input.description?.trim() ?? '',
        location: input.location?.trim() ?? '',
        startAt: input.startAt,
        endAt: input.endAt,
        allDay: Boolean(input.allDay),
        color: input.color ?? 'study',
        recurrence: input.recurrence ?? 'none',
        recurrenceDays: input.recurrenceDays ?? [],
        recurrenceUntil: input.recurrenceUntil ?? null,
        reminders: input.reminders ?? [10],
        createdAt: now,
        updatedAt: now,
      }
      setCalendarEvents((prev) => [...prev, ev])
      try {
        await upsertCalendarEventRemote(userId, ev)
        setLastSyncedAt(Date.now())
        notifyOtherTabs()
      } catch (err) {
        setCalendarEvents((prev) => prev.filter((e) => e.id !== ev.id))
        notifySyncError(err, 'sự kiện lịch')
        throw err
      }
      return ev
    },
    [userId, notifySyncError, notifyOtherTabs],
  )

  const updateCalendarEvent = React.useCallback(
    async (id: string, patch: Partial<Omit<CalendarEvent, 'id' | 'createdAt'>>) => {
      if (!userId) return
      const existing = calendarEventsRef.current.find((e) => e.id === id)
      if (!existing) return
      const updated: CalendarEvent = { ...existing, ...patch, updatedAt: Date.now() }
      setCalendarEvents((prev) => prev.map((e) => (e.id === id ? updated : e)))
      try {
        await upsertCalendarEventRemote(userId, updated)
        setLastSyncedAt(Date.now())
        notifyOtherTabs()
      } catch (err) {
        setCalendarEvents((prev) => prev.map((e) => (e.id === id ? existing : e)))
        notifySyncError(err, 'sự kiện lịch')
      }
    },
    [userId, notifySyncError, notifyOtherTabs],
  )

  const deleteCalendarEvent = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = calendarEventsRef.current.find((e) => e.id === id)
      setCalendarEvents((prev) => prev.filter((e) => e.id !== id))
      try {
        await deleteCalendarEventRemote(userId, id)
        setLastSyncedAt(Date.now())
        notifyOtherTabs()
      } catch (err) {
        if (existing) setCalendarEvents((prev) => [...prev, existing])
        notifySyncError(err, 'sự kiện lịch')
      }
    },
    [userId, notifySyncError, notifyOtherTabs],
  )

  // --- AI Workbench ---
  const createAiTool = React.useCallback(
    async (input: { name: string; note?: string }): Promise<AiTool> => {
      if (!userId) throw new Error('Chưa đăng nhập')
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
      setAiTools((prev) => [...prev, tool])
      try {
        await upsertAiToolRemote(userId, tool)
      } catch (err) {
        setAiTools((prev) => prev.filter((t) => t.id !== tool.id))
        notifySyncError(err, 'công cụ AI')
        throw err
      }
      return tool
    },
    [userId, notifySyncError],
  )

  const startAiToolCooldown = React.useCallback(
    async (id: string, cooldownUntil: number, cooldownLabel: string) => {
      if (!userId) return
      const existing = aiToolsRef.current.find((t) => t.id === id)
      if (!existing) return
      const updated: AiTool = {
        ...existing,
        status: 'cooldown',
        cooldownUntil,
        cooldownLabel,
        updatedAt: Date.now(),
      }
      setAiTools((prev) => prev.map((t) => (t.id === id ? updated : t)))
      try {
        await upsertAiToolRemote(userId, updated)
      } catch (err) {
        setAiTools((prev) => prev.map((t) => (t.id === id ? existing : t)))
        notifySyncError(err, 'cooldown AI')
      }
    },
    [userId, notifySyncError],
  )

  const setAiToolStatus = React.useCallback(
    async (id: string, status: 'ready' | 'low') => {
      if (!userId) return
      const existing = aiToolsRef.current.find((t) => t.id === id)
      if (!existing) return
      const updated: AiTool = {
        ...existing,
        status,
        cooldownUntil: null,
        cooldownLabel: null,
        updatedAt: Date.now(),
      }
      setAiTools((prev) => prev.map((t) => (t.id === id ? updated : t)))
      try {
        await upsertAiToolRemote(userId, updated)
      } catch (err) {
        setAiTools((prev) => prev.map((t) => (t.id === id ? existing : t)))
        notifySyncError(err, 'trạng thái AI')
      }
    },
    [userId, notifySyncError],
  )

  const deleteAiTool = React.useCallback(
    async (id: string) => {
      if (!userId) return
      const existing = aiToolsRef.current.find((t) => t.id === id)
      setAiTools((prev) => prev.filter((t) => t.id !== id))
      try {
        await deleteAiToolRemote(userId, id)
      } catch (err) {
        if (existing) setAiTools((prev) => [...prev, existing])
        notifySyncError(err, 'công cụ AI')
      }
    },
    [userId, notifySyncError],
  )

  const flushAiPromptDraft = React.useCallback(async () => {
    if (!userId) return
    if (draftDebounceRef.current) {
      window.clearTimeout(draftDebounceRef.current)
      draftDebounceRef.current = null
    }
    const pending = pendingDraftRef.current
    if (!pending) return
    pendingDraftRef.current = null
    try {
      await upsertUserSettingsRemote(userId, { aiPromptDraft: pending })
    } catch (err) {
      notifySyncError(err, 'Prompt Staging')
    }
  }, [userId, notifySyncError])

  const saveAiPromptDraft = React.useCallback(
    (context: string, request: string, immediate = false) => {
      if (!userId) return
      const next: AiPromptDraft = { context, request, updatedAt: Date.now() }
      setAiPromptDraft(next)
      pendingDraftRef.current = next
      if (draftDebounceRef.current) window.clearTimeout(draftDebounceRef.current)

      if (immediate) {
        draftDebounceRef.current = null
        pendingDraftRef.current = null
        void upsertUserSettingsRemote(userId, { aiPromptDraft: next }).catch((err) =>
          notifySyncError(err, 'Prompt Staging'),
        )
        return
      }

      draftDebounceRef.current = window.setTimeout(() => {
        void flushAiPromptDraft()
      }, 400)
    },
    [userId, flushAiPromptDraft, notifySyncError],
  )

  // --- Settings, Pomodoro & Manual Sessions ---
  const patchSettings = React.useCallback(
    async (patch: Partial<AppSettings>) => {
      const prev = settingsRef.current
      const next: AppSettings = { ...prev, ...patch }
      setSettings(next)
      if (patch.theme) {
        syncThemeFromRemote(patch.theme)
      }
      if (!userId) return
      try {
        await upsertUserSettingsRemote(userId, { settings: next })
      } catch (err) {
        setSettings(prev)
        notifySyncError(err, 'cài đặt')
      }
    },
    [userId, syncThemeFromRemote, notifySyncError],
  )

  const saveActivePomodoro = React.useCallback(
    async (next: ActivePomodoroState) => {
      setActivePomodoro(next)
      if (!userId) return
      try {
        await upsertUserSettingsRemote(userId, { activePomodoro: next })
      } catch (err) {
        notifySyncError(err, 'trạng thái Pomodoro')
      }
    },
    [userId, notifySyncError],
  )

  const recordFocusPomodoroSession = React.useCallback(
    async (session: PomodoroSession) => {
      if (!userId) return
      // Idempotency guard
      if (sessionsRef.current.some((s) => s.id === session.id)) return

      setSessions((prev) => [session, ...prev])
      const linkedTask = session.taskId
        ? tasksRef.current.find((t) => t.id === session.taskId)
        : undefined
      let updatedTask: Task | undefined
      if (linkedTask) {
        updatedTask = {
          ...linkedTask,
          completedPomodoros: (linkedTask.completedPomodoros ?? 0) + 1,
          updatedAt: Date.now(),
        }
        setTasks((prev) => prev.map((t) => (t.id === linkedTask.id ? updatedTask! : t)))
      }

      try {
        await insertSessionRemote(userId, session)
        if (updatedTask) {
          await upsertTaskRemote(userId, updatedTask)
        }
      } catch (err) {
        notifySyncError(err, 'phiên Pomodoro')
      }
    },
    [userId, notifySyncError],
  )

  const addManualFocusSession = React.useCallback(
    async (input: AddManualSessionInput): Promise<PomodoroSession> => {
      if (!userId) throw new Error('Chưa đăng nhập')
      const mins = Math.min(360, Math.max(1, Math.round(input.minutes)))
      const task = input.taskId ? tasksRef.current.find((t) => t.id === input.taskId) : undefined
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
      setSessions((prev) => [session, ...prev])
      try {
        await insertSessionRemote(userId, session)
      } catch (err) {
        setSessions((prev) => prev.filter((s) => s.id !== session.id))
        notifySyncError(err, 'phiên thủ công')
        throw err
      }
      return session
    },
    [userId, notifySyncError],
  )

  // --- Backup / Seed / Local Migration ---
  const exportJsonBackup = React.useCallback(() => {
    const payload: BackupPayload = {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      app: 'personal-productivity-hub',
      exportedAt: new Date().toISOString(),
      data: {
        tasks: tasksRef.current,
        courses: coursesRef.current,
        pomodoroSessions: sessionsRef.current,
        timeBlocks: timeBlocksRef.current,
        scratchpadNotes: notesRef.current,
        calendarEvents: calendarEventsRef.current,
        aiTools: aiToolsRef.current,
        aiPromptDraft: draftRef.current,
        settings: settingsRef.current,
      },
    }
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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, [])

  const importJsonBackup = React.useCallback(
    async (backup: ParsedBackup, mode: 'merge' | 'replace') => {
      if (!userId) throw new Error('Chưa đăng nhập')
      const res = await importBackupToSupabase(userId, backup, mode)
      await refreshData()
      return res
    },
    [userId, refreshData],
  )

  const importLocalDexieData = React.useCallback(async () => {
    if (!userId) throw new Error('Chưa đăng nhập')
    const res = await importLocalDexieToSupabase(userId)
    await refreshData()
    return res
  }, [userId, refreshData])

  const seedSampleData = React.useCallback(async () => {
    if (!userId) throw new Error('Chưa đăng nhập')
    const res = await seedSampleDataToSupabase(userId)
    await refreshData()
    return res
  }, [userId, refreshData])

  const clearAllData = React.useCallback(async () => {
    if (!userId) throw new Error('Chưa đăng nhập')
    await clearAllSupabaseUserData(userId)
    await refreshData()
  }, [userId, refreshData])

  const value = React.useMemo<DataContextValue>(
    () => ({
      tasks,
      courses,
      sessions,
      timeBlocks,
      scratchpadNotes,
      calendarEvents,
      aiTools,
      settings,
      activePomodoro,
      aiPromptDraft,
      loading,
      hasHydratedRemote,
      isOnline,
      isSyncing,
      lastSyncedAt,
      syncError,
      refreshData,
      createTask,
      updateTask,
      deleteTask,
      toggleTaskCompleted,
      rescheduleOverdueTasksToToday,
      toggleSubtask,
      addSubtask,
      deleteSubtask,
      createCourse,
      updateCourse,
      deleteCourse,
      toggleMilestone,
      createTimeBlock,
      updateTimeBlock,
      deleteTimeBlock,
      upsertScratchpadNote,
      toggleScratchpadPinned,
      flushScratchpadNote,
      deleteScratchpadNote,
      createCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      createAiTool,
      startAiToolCooldown,
      setAiToolStatus,
      deleteAiTool,
      saveAiPromptDraft,
      flushAiPromptDraft,
      saveActivePomodoro,
      recordFocusPomodoroSession,
      addManualFocusSession,
      patchSettings,
      exportJsonBackup,
      importJsonBackup,
      importLocalDexieData,
      seedSampleData,
      clearAllData,
    }),
    [
      tasks,
      courses,
      sessions,
      timeBlocks,
      scratchpadNotes,
      calendarEvents,
      aiTools,
      settings,
      activePomodoro,
      aiPromptDraft,
      loading,
      hasHydratedRemote,
      isOnline,
      isSyncing,
      lastSyncedAt,
      syncError,
      refreshData,
      createTask,
      updateTask,
      deleteTask,
      toggleTaskCompleted,
      rescheduleOverdueTasksToToday,
      toggleSubtask,
      addSubtask,
      deleteSubtask,
      createCourse,
      updateCourse,
      deleteCourse,
      toggleMilestone,
      createTimeBlock,
      updateTimeBlock,
      deleteTimeBlock,
      upsertScratchpadNote,
      toggleScratchpadPinned,
      flushScratchpadNote,
      deleteScratchpadNote,
      createCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      createAiTool,
      startAiToolCooldown,
      setAiToolStatus,
      deleteAiTool,
      saveAiPromptDraft,
      flushAiPromptDraft,
      saveActivePomodoro,
      recordFocusPomodoroSession,
      addManualFocusSession,
      patchSettings,
      exportJsonBackup,
      importJsonBackup,
      importLocalDexieData,
      seedSampleData,
      clearAllData,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = React.useContext(DataContext)
  if (!ctx) {
    throw new Error('useData must be used within DataProvider')
  }
  return ctx
}
