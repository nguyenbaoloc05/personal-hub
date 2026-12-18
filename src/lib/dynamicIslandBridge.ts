import type { NavTab } from '@/db/types'

export type DynamicIslandAlertKind = 'pomodoro' | 'calendar' | 'agent' | 'cheer' | 'system'

export interface DynamicIslandAlertInput {
  kind: DynamicIslandAlertKind
  title: string
  subtitle?: string
  emoji?: string
  durationMs?: number
  actionTab?: NavTab
}

export interface DynamicIslandAlert extends DynamicIslandAlertInput {
  id: string
  createdAt: number
  durationMs: number
}

type IslandAlertListener = (alert: DynamicIslandAlert) => void

const islandAlertListeners = new Set<IslandAlertListener>()

let alertSeq = 0

function createAlertId(): string {
  alertSeq += 1
  return `island-alert-${Date.now()}-${alertSeq}`
}

/**
 * Subscribe to live alerts emitted across Orbit (Pomodoro, Calendar, AI Agent, Study Room).
 */
export function subscribeDynamicIslandAlerts(listener: IslandAlertListener): () => void {
  islandAlertListeners.add(listener)
  return () => {
    islandAlertListeners.delete(listener)
  }
}

/**
 * Emit a live alert to Dynamic Island. Safe to call even when Dynamic Island is hidden/unmounted.
 */
export function emitDynamicIslandAlert(input: DynamicIslandAlertInput): DynamicIslandAlert {
  const alert: DynamicIslandAlert = {
    ...input,
    id: createAlertId(),
    createdAt: Date.now(),
    durationMs:
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs) && input.durationMs >= 1500
        ? Math.round(input.durationMs)
        : 4000,
  }

  for (const listener of islandAlertListeners) {
    try {
      listener(alert)
    } catch {
      // Never let UI alert handlers interfere with core Pomodoro / Calendar / Agent flows
    }
  }

  return alert
}
