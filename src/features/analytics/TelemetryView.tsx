import type { Course, PomodoroSession, Task } from '@/db/types'
import { DeskTelemetryPanel } from './DeskTelemetryPanel'
import { FocusStatsPanel } from './FocusStatsPanel'

interface TelemetryViewProps {
  sessions: PomodoroSession[]
  tasks: Task[]
  courses: Course[]
}

export function TelemetryView({ sessions, tasks, courses }: TelemetryViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Laptop Desk Telemetry
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Theo dõi Contribution Heatmap 12 tuần gần nhất, Daily Minimum Streak và tổng thời gian tập
          trung.
        </p>
      </div>

      <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />
      <FocusStatsPanel sessions={sessions} courses={courses} tasks={tasks} />
    </div>
  )
}
