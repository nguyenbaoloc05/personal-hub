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
    badgeClass: 'badge-prio-p1',
    rank: 1,
  },
  P2: {
    label: 'P2',
    description: 'Cao',
    badgeClass: 'badge-prio-p2',
    rank: 2,
  },
  P3: {
    label: 'P3',
    description: 'Trung bình',
    badgeClass: 'badge-prio-p3',
    rank: 3,
  },
  P4: {
    label: 'P4',
    description: 'Thấp',
    badgeClass: 'badge-prio-p4',
    rank: 4,
  },
}

export const CATEGORY_META: Record<TaskCategory, { badgeClass: string }> = {
  'Học tập': {
    badgeClass: 'badge-cat-study',
  },
  'Đồ án': {
    badgeClass: 'badge-cat-project',
  },
  'Công việc': {
    badgeClass: 'badge-cat-work',
  },
  'Cá nhân': {
    badgeClass: 'badge-cat-personal',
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
