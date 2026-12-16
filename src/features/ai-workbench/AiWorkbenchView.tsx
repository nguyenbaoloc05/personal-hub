import * as React from 'react'
import { Badge } from '@/components/ui/badge'
import type { AiTool } from '@/db/types'
import { AiQuotaTracker } from './AiQuotaTracker'
import { PromptStagingPanel } from './PromptStagingPanel'

interface AiWorkbenchViewProps {
  tools: AiTool[]
}

export function AiWorkbenchView({ tools }: AiWorkbenchViewProps) {
  const [now, setNow] = React.useState(() => Date.now())

  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(id)
  }, [])

  const summary = React.useMemo(() => {
    let ready = 0
    let low = 0
    let cooldown = 0
    for (const t of tools) {
      if (t.status === 'cooldown' && t.cooldownUntil !== null && t.cooldownUntil > now) {
        cooldown++
      } else if (t.status === 'low') {
        low++
      } else {
        ready++
      }
    }
    return { ready, low, cooldown }
  }, [tools, now])

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">AI Workbench</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Theo dõi hạn mức hồi quota AI theo thời gian thực và gom prompt 1 lượt kèm ước lượng
            token.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono">
          <Badge
            variant="outline"
            className="border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 tabular-nums"
          >
            {summary.ready} READY
          </Badge>
          {summary.low > 0 && (
            <Badge
              variant="outline"
              className="border-yellow-500/35 bg-yellow-500/10 text-yellow-700 dark:text-yellow-300 tabular-nums"
            >
              {summary.low} LOW
            </Badge>
          )}
          <Badge
            variant="outline"
            className="border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 tabular-nums"
          >
            {summary.cooldown} COOLDOWN
          </Badge>
        </div>
      </div>

      {/* Main 2-Column Workbench Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12 items-start">
        <div className="xl:col-span-5 min-w-0">
          <AiQuotaTracker tools={tools} />
        </div>
        <div className="xl:col-span-7 min-w-0">
          <PromptStagingPanel />
        </div>
      </div>
    </div>
  )
}
