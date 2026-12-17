import type { CalendarEvent, Task, TaskPriority, TimeBlock } from '@/db/types'
import { toLocalDateKey } from '@/lib/date'
import { expandCalendarEventsForRange } from './calendarUtils'
import { minutesToHHMM, parseHHMMToMinutes } from '@/features/command-center/timeBlockUtils'

export interface AutoScheduleOptions {
  workStart: string // HH:mm, default '07:30'
  workEnd: string // HH:mm, default '22:30'
  breakBufferMinutes: number // default 10
  defaultTaskMinutes: number // default 45
  onlyDueTodayOrOverdue?: boolean
  startFromWorkStart?: boolean
}

export const DEFAULT_AUTO_SCHEDULE_OPTIONS: AutoScheduleOptions = {
  workStart: '07:30',
  workEnd: '22:30',
  breakBufferMinutes: 10,
  defaultTaskMinutes: 45,
  onlyDueTodayOrOverdue: false,
  startFromWorkStart: false,
}

export interface ProposedScheduleBlock {
  taskId: string
  taskTitle: string
  priority: TaskPriority
  category: Task['category']
  dueDate: string | null
  durationMinutes: number
  startMinutes: number
  endMinutes: number
  startTime: string // HH:mm
  endTime: string // HH:mm
  startAtIso: string
  endAtIso: string
}

export interface AutoScheduleResult {
  dateKey: string
  effectiveStartMinutes: number
  workEndMinutes: number
  busyIntervalsCount: number
  freeGapsCount: number
  proposedBlocks: ProposedScheduleBlock[]
  unscheduledTasks: Array<{ task: Task; durationMinutes: number; reason: string }>
  totalScheduledMinutes: number
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  P1: 0,
  P2: 1,
  P3: 2,
  P4: 3,
}

function ceilTo5Min(minutes: number): number {
  return Math.ceil(minutes / 5) * 5
}

function mergeIntervals(intervals: Array<[number, number]>): Array<[number, number]> {
  if (intervals.length === 0) return []
  const sorted = [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const merged: Array<[number, number]> = [sorted[0]]
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i]
    const last = merged[merged.length - 1]
    if (s <= last[1]) {
      last[1] = Math.max(last[1], e)
    } else {
      merged.push([s, e])
    }
  }
  return merged
}

/**
 * Pure Smart Auto-Scheduler:
 * Finds free time gaps today around fixed `calendar_events` (including recurring)
 * and `time_blocks`, then greedily schedules incomplete tasks ordered by:
 * 1) Priority (P1 -> P4)
 * 2) Nearest deadline (overdue & today first, upcoming next, Inbox last)
 * 3) Estimated duration (`task.estimatedMinutes ?? defaultTaskMinutes`)
 */
export function generateAutoSchedule(
  tasks: Task[],
  calendarEvents: CalendarEvent[],
  timeBlocks: TimeBlock[],
  now: Date = new Date(),
  options: Partial<AutoScheduleOptions> = {},
): AutoScheduleResult {
  const cfg: AutoScheduleOptions = { ...DEFAULT_AUTO_SCHEDULE_OPTIONS, ...options }
  const todayKey = toLocalDateKey(now)
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  const dayStartMs = dayStart.getTime()

  const workStartMin = Math.max(0, Math.min(23 * 60, parseHHMMToMinutes(cfg.workStart)))
  const workEndMin = Math.max(workStartMin + 15, Math.min(24 * 60, parseHHMMToMinutes(cfg.workEnd)))
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const effectiveStartMin = cfg.startFromWorkStart
    ? workStartMin
    : Math.max(workStartMin, ceilTo5Min(nowMinutes))

  // 1. Collect all fixed busy intervals today from Calendar Events & TimeBlocks
  const todayOccurrences = expandCalendarEventsForRange(calendarEvents, dayStart, dayEnd)
  const rawBusy: Array<[number, number]> = []
  const alreadyScheduledTitles = new Set<string>()
  const alreadyScheduledTaskIds = new Set<string>()

  for (const occ of todayOccurrences) {
    alreadyScheduledTitles.add(occ.event.title.trim().toLowerCase())
    const idMatch = occ.event.description.match(/\[task:([a-zA-Z0-9-]+)\]/)
    if (idMatch) alreadyScheduledTaskIds.add(idMatch[1])

    if (occ.event.allDay) continue
    const sMin = Math.max(0, Math.floor((occ.startMs - dayStartMs) / 60_000))
    const eMin = Math.min(24 * 60, Math.ceil((occ.endMs - dayStartMs) / 60_000))
    if (eMin > sMin) rawBusy.push([sMin, eMin])
  }

  for (const b of timeBlocks) {
    if (b.dateKey !== todayKey) continue
    const sMin = parseHHMMToMinutes(b.startTime)
    const eMin = parseHHMMToMinutes(b.endTime)
    if (eMin > sMin) rawBusy.push([sMin, eMin])
  }

  const busy = mergeIntervals(rawBusy)

  // 2. Subtract busy intervals from [effectiveStartMin, workEndMin] to compute free gaps
  const freeGaps: Array<{ start: number; end: number }> = []
  if (effectiveStartMin < workEndMin) {
    let cursor = effectiveStartMin
    for (const [bStart, bEnd] of busy) {
      if (bEnd <= cursor) continue
      if (bStart >= workEndMin) break
      if (bStart > cursor) {
        freeGaps.push({ start: cursor, end: Math.min(bStart, workEndMin) })
      }
      cursor = Math.max(cursor, bEnd)
    }
    if (cursor < workEndMin) {
      freeGaps.push({ start: cursor, end: workEndMin })
    }
  }

  // 3. Filter and prioritize candidate incomplete tasks
  const candidates = tasks
    .filter((t) => {
      if (t.completed) return false
      if (alreadyScheduledTaskIds.has(t.id)) return false
      if (alreadyScheduledTitles.has(t.title.trim().toLowerCase())) return false
      if (cfg.onlyDueTodayOrOverdue) {
        return t.dueDate !== null && t.dueDate <= todayKey
      }
      return true
    })
    .sort((a, b) => {
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
      if (pDiff !== 0) return pDiff

      // Nearest deadline first; null (Inbox) goes after dated tasks
      if (a.dueDate && b.dueDate) {
        const dDiff = a.dueDate.localeCompare(b.dueDate)
        if (dDiff !== 0) return dDiff
      } else if (a.dueDate) {
        return -1
      } else if (b.dueDate) {
        return 1
      }

      const durA = a.estimatedMinutes ?? cfg.defaultTaskMinutes
      const durB = b.estimatedMinutes ?? cfg.defaultTaskMinutes
      if (durA !== durB) return durA - durB

      return a.createdAt - b.createdAt
    })

  // 4. Greedy slot placement across free gaps with break buffer
  const workingGaps = freeGaps.map((g) => ({ ...g }))
  const proposedBlocks: ProposedScheduleBlock[] = []
  const unscheduledTasks: Array<{ task: Task; durationMinutes: number; reason: string }> = []
  const buffer = Math.max(0, Math.min(30, Math.round(cfg.breakBufferMinutes)))

  for (const task of candidates) {
    const duration = Math.max(
      10,
      Math.min(240, Math.round(task.estimatedMinutes ?? cfg.defaultTaskMinutes)),
    )

    let placed = false
    for (const gap of workingGaps) {
      if (gap.end - gap.start >= duration) {
        const startMin = gap.start
        const endMin = startMin + duration
        const startDateObj = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          Math.floor(startMin / 60),
          startMin % 60,
          0,
          0,
        )
        const endDateObj = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          Math.floor(endMin / 60),
          endMin % 60,
          0,
          0,
        )

        proposedBlocks.push({
          taskId: task.id,
          taskTitle: task.title,
          priority: task.priority,
          category: task.category,
          dueDate: task.dueDate,
          durationMinutes: duration,
          startMinutes: startMin,
          endMinutes: endMin,
          startTime: minutesToHHMM(startMin),
          endTime: minutesToHHMM(endMin),
          startAtIso: startDateObj.toISOString(),
          endAtIso: endDateObj.toISOString(),
        })

        gap.start = endMin + buffer
        placed = true
        break
      }
    }

    if (!placed) {
      unscheduledTasks.push({
        task,
        durationMinutes: duration,
        reason:
          effectiveStartMin >= workEndMin
            ? 'Đã hết khung giờ làm việc hôm nay'
            : `Không còn khoảng trống ≥ ${duration}p`,
      })
    }
  }

  proposedBlocks.sort((a, b) => a.startMinutes - b.startMinutes)

  return {
    dateKey: todayKey,
    effectiveStartMinutes: effectiveStartMin,
    workEndMinutes: workEndMin,
    busyIntervalsCount: busy.length,
    freeGapsCount: freeGaps.length,
    proposedBlocks,
    unscheduledTasks,
    totalScheduledMinutes: proposedBlocks.reduce((sum, b) => sum + b.durationMinutes, 0),
  }
}
