import * as React from 'react'
import { Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { DeskTelemetryPanel } from './DeskTelemetryPanel'
import { FocusStatsPanel } from './FocusStatsPanel'
import { WeeklyWrappedDialog } from './WeeklyWrappedDialog'

interface TelemetryViewProps {
  sessions: PomodoroSession[]
  tasks: Task[]
  courses: Course[]
}

export function TelemetryView({ sessions, tasks, courses }: TelemetryViewProps) {
  const [wrappedOpen, setWrappedOpen] = React.useState(false)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Laptop Desk Telemetry
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Theo dõi Contribution Heatmap 12 tuần gần nhất, Daily Minimum Streak và tổng thời gian tập
            trung.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setWrappedOpen(true)}
          data-testid="telemetry-open-wrapped-btn"
          className="gap-1.5 self-start sm:self-auto border-primary/35 bg-primary/[0.08] text-primary hover:bg-primary/15"
        >
          <Sparkles className="size-3.5" />
          Tổng kết tuần
        </Button>
      </div>

      <DeskTelemetryPanel sessions={sessions} tasks={tasks} courses={courses} />
      <FocusStatsPanel sessions={sessions} courses={courses} tasks={tasks} />

      <WeeklyWrappedDialog
        open={wrappedOpen}
        onOpenChange={setWrappedOpen}
        sessions={sessions}
        tasks={tasks}
        courses={courses}
      />
    </div>
  )
}
