import type { Course, CourseColor, Task } from '@/db/types'

export const COURSE_COLOR_STYLES: Record<
  CourseColor,
  {
    label: string
    dot: string
    bar: string
    softBadge: string
  }
> = {
  indigo: {
    label: 'Indigo',
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-500',
    softBadge: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
  },
  emerald: {
    label: 'Emerald',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    softBadge: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
  },
  amber: {
    label: 'Amber',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    softBadge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  rose: {
    label: 'Rose',
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    softBadge: 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25',
  },
  cyan: {
    label: 'Cyan',
    dot: 'bg-cyan-500',
    bar: 'bg-cyan-500',
    softBadge: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border-cyan-500/25',
  },
  violet: {
    label: 'Violet',
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
    softBadge: 'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25',
  },
}

export interface CourseProgressResult {
  percent: number
  completedItems: number
  totalItems: number
}

export function computeCourseProgress(
  course: Course,
  linkedTasks: Task[],
): CourseProgressResult {
  if (course.progressMode === 'manual') {
    return {
      percent: Math.min(100, Math.max(0, Math.round(course.manualProgress))),
      completedItems: 0,
      totalItems: 0,
    }
  }

  const totalMilestones = course.milestones.length
  const doneMilestones = course.milestones.filter((m) => m.completed).length
  const totalTasks = linkedTasks.length
  const doneTasks = linkedTasks.filter((t) => t.completed).length

  const totalItems = totalMilestones + totalTasks
  const completedItems = doneMilestones + doneTasks
  const percent = totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100)

  return { percent, completedItems, totalItems }
}
