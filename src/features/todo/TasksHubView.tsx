import { CheckSquare, FolderKanban } from 'lucide-react'
import type { Course, Task } from '@/db/types'
import { TodoView } from './TodoView'
import { TeamSpacePanel } from '@/features/collab/TeamSpacePanel'
import { cn } from '@/lib/utils'

export type TasksSubTab = 'personal' | 'team'

interface TasksHubViewProps {
  subTab: TasksSubTab
  onSubTabChange: (tab: TasksSubTab) => void
  tasks: Task[]
  courses: Course[]
  activePomodoroTaskId: string | null
  onOpenQuickCapture: () => void
  onStartPomodoroForTask: (task: Task) => void
}

export function TasksHubView({
  subTab,
  onSubTabChange,
  tasks,
  courses,
  activePomodoroTaskId,
  onOpenQuickCapture,
  onStartPomodoroForTask,
}: TasksHubViewProps) {
  return (
    <div className="space-y-4" data-testid="tasks-hub-view">
      {/* Slim Linear-style Segmented Control */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân loại nhiệm vụ"
          className="inline-flex items-center rounded-lg border border-border/80 bg-muted/50 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'personal'}
            data-testid="tasks-subtab-personal"
            onClick={() => onSubTabChange('personal')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'personal'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <CheckSquare className={cn('size-3.5', subTab === 'personal' && 'text-primary')} />
            <span>Cá nhân</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'team'}
            data-testid="tasks-subtab-team"
            onClick={() => onSubTabChange('team')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'team'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FolderKanban className={cn('size-3.5', subTab === 'team' && 'text-primary')} />
            <span>Dự án nhóm</span>
          </button>
        </div>
      </div>

      {subTab === 'personal' ? (
        <TodoView
          tasks={tasks}
          courses={courses}
          activePomodoroTaskId={activePomodoroTaskId}
          onOpenQuickCapture={onOpenQuickCapture}
          onStartPomodoroForTask={onStartPomodoroForTask}
        />
      ) : (
        <TeamSpacePanel />
      )}
    </div>
  )
}
