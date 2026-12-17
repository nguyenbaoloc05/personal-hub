import { Radio, Timer } from 'lucide-react'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { PomodoroView } from './PomodoroView'
import { StudyRoomPanel } from '@/features/collab/StudyRoomPanel'
import { cn } from '@/lib/utils'

export type FocusSubTab = 'pomodoro' | 'room'

interface FocusHubViewProps {
  subTab: FocusSubTab
  onSubTabChange: (tab: FocusSubTab) => void
  tasks: Task[]
  courses: Course[]
  sessions: PomodoroSession[]
}

export function FocusHubView({
  subTab,
  onSubTabChange,
  tasks,
  courses,
  sessions,
}: FocusHubViewProps) {
  return (
    <div className="space-y-4" data-testid="focus-hub-view">
      {/* Slim Linear-style Segmented Control */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Chế độ tập trung"
          className="inline-flex items-center rounded-lg border border-border/80 bg-muted/50 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pomodoro'}
            data-testid="focus-subtab-pomodoro"
            onClick={() => onSubTabChange('pomodoro')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'pomodoro'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Timer className={cn('size-3.5', subTab === 'pomodoro' && 'text-primary')} />
            <span>Pomodoro</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'room'}
            data-testid="focus-subtab-room"
            onClick={() => onSubTabChange('room')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'room'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Radio className={cn('size-3.5', subTab === 'room' && 'text-primary')} />
            <span>Phòng học chung</span>
          </button>
        </div>
      </div>

      {subTab === 'pomodoro' ? (
        <PomodoroView tasks={tasks} courses={courses} sessions={sessions} />
      ) : (
        <StudyRoomPanel />
      )}
    </div>
  )
}
