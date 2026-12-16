import type { PomodoroPhase, PomodoroStatus, ScratchpadNote } from '@/db/types'
import { QuickLaunchDock } from './QuickLaunchDock'
import { QuickScratchpad } from './QuickScratchpad'

interface ScratchpadViewProps {
  notes: ScratchpadNote[]
  pomodoroStatus: PomodoroStatus
  pomodoroPhase: PomodoroPhase
}

export function ScratchpadView({
  notes,
  pomodoroStatus,
  pomodoroPhase,
}: ScratchpadViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Scratchpad &amp; Quick Launch
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Ghi chú dán nhanh đồng bộ Supabase và bộ lối tắt web cá nhân hóa (Work &amp; Break Zone).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 min-w-0">
          <QuickScratchpad notes={notes} />
        </div>
        <div className="lg:col-span-7 min-w-0">
          <QuickLaunchDock pomodoroStatus={pomodoroStatus} pomodoroPhase={pomodoroPhase} />
        </div>
      </div>
    </div>
  )
}
