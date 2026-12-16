import type { Task, TaskCategory, TaskPriority } from '@/db/types'
import { getTodayKey } from '@/lib/date'

export type TaskFilter = 'today' | 'upcoming' | 'inbox' | 'all' | 'completed'

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; description: string; badgeClass: string; rank: number }
> = {
  P1: {
    label: 'P1',
    description: 'Khẩn cấp',
    badgeClass: 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400',
    rank: 1,
  },
  P2: {
    label: 'P2',
    description: 'Cao',
    badgeClass: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-400',
    rank: 2,
  },
  P3: {
    label: 'P3',
    description: 'Trung bình',
    badgeClass: 'border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-400',
    rank: 3,
  },
  P4: {
    label: 'P4',
    description: 'Thấp',
    badgeClass: 'border-border bg-muted/60 text-muted-foreground',
    rank: 4,
  },
}

export const CATEGORY_META: Record<TaskCategory, { badgeClass: string }> = {
  'Học tập': {
    badgeClass: 'border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
  },
  'Đồ án': {
    badgeClass: 'border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-300',
  },
  'Công việc': {
    badgeClass: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  'Cá nhân': {
    badgeClass: 'border-zinc-500/25 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
  },
}

export function isTaskInFilter(task: Task, filter: TaskFilter, todayKey = getTodayKey()): boolean {
  switch (filter) {
    case 'today':
      return !task.completed && task.dueDate !== null && task.dueDate <= todayKey
    case 'upcoming':
      return !task.completed && task.dueDate !== null && task.dueDate > todayKey
    case 'inbox':
      return !task.completed && task.dueDate === null
    case 'completed':
      return task.completed
    case 'all':
      return !task.completed
  }
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1
    }
    const pDiff = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank
    if (pDiff !== 0) return pDiff
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate)
    }
    if (a.dueDate && !b.dueDate) return -1
    if (!a.dueDate && b.dueDate) return 1
    return b.createdAt - a.createdAt
  })
}
