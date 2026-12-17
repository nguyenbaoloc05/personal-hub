import { Activity, GraduationCap, Sparkles } from 'lucide-react'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { StudyView } from './StudyView'
import { DeskTelemetryPanel } from '@/features/analytics/DeskTelemetryPanel'
import { FocusStatsPanel } from '@/features/analytics/FocusStatsPanel'
import { WeeklyWrappedContent } from '@/features/analytics/WeeklyWrappedContent'
import { cn } from '@/lib/utils'

export type StudyAnalyticsSubTab = 'study' | 'stats' | 'wrapped'

interface StudyAnalyticsHubViewProps {
  subTab: StudyAnalyticsSubTab
  onSubTabChange: (tab: StudyAnalyticsSubTab) => void
  courses: Course[]
  tasks: Task[]
  sessions: PomodoroSession[]
  onStartPomodoroForTask: (task: Task) => void
}

export function StudyAnalyticsHubView({
  subTab,
  onSubTabChange,
  courses,
  tasks,
  sessions,
  onStartPomodoroForTask,
}: StudyAnalyticsHubViewProps) {
  return (
    <div className="space-y-4" data-testid="study-analytics-hub-view">
      {/* Slim Linear-style Segmented Control */}
      <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
        <div
          role="tablist"
          aria-label="Học tập và thống kê"
          className="inline-flex items-center rounded-lg border border-border/80 bg-muted/50 p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'study'}
            data-testid="study-subtab-courses"
            onClick={() => onSubTabChange('study')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'study'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <GraduationCap className={cn('size-3.5', subTab === 'study' && 'text-primary')} />
            <span>Học tập</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'stats'}
            data-testid="study-subtab-stats"
            onClick={() => onSubTabChange('stats')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'stats'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Activity className={cn('size-3.5', subTab === 'stats' && 'text-primary')} />
            <span>Thống kê</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'wrapped'}
            data-testid="study-subtab-wrapped"
            onClick={() => onSubTabChange('wrapped')}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all cursor-pointer',
              subTab === 'wrapped'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Sparkles className={cn('size-3.5', subTab === 'wrapped' && 'text-primary')} />
            <span>Tổng kết tuần</span>
          </button>
        </div>
      </div>

      {subTab === 'study' && (
        <StudyView
          courses={courses}
          tasks={tasks}
          sessions={sessions}
          onStartPomodoroForTask={onStartPomodoroForTask}
          hideEmbeddedAnalytics
          onOpenWrappedTab={() => onSubTabChange('wrapped')}
        />
      )}

      {subTab === 'stats' && (
        <div className="space-y-5">
          <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />
          <FocusStatsPanel sessions={sessions} courses={courses} tasks={tasks} />
        </div>
      )}

      {subTab === 'wrapped' && (
        <div className="mx-auto max-w-2xl">
          <WeeklyWrappedContent sessions={sessions} tasks={tasks} courses={courses} inline />
        </div>
      )}
    </div>
  )
}
