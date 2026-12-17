export const MAX_HUB_NAME_LENGTH = 48

export function sanitizeHubNameInput(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.replace(/\s+/g, ' ').trim()
  if (!normalized) return null
  return normalized.slice(0, MAX_HUB_NAME_LENGTH)
}

export function getDefaultHubName(username: string | null | undefined): string {
  const clean = typeof username === 'string' ? username.trim() : ''
  return clean ? `${clean}'s HUB` : 'Personal Hub'
}

export function resolveHubDisplayName(
  hubName: string | null | undefined,
  username: string | null | undefined,
): string {
  const custom = sanitizeHubNameInput(hubName)
  if (custom) return custom
  return getDefaultHubName(username)
}

export function formatHubDocumentTitle(
  hubDisplayName: string,
  pomodoro?: {
    status: 'idle' | 'running' | 'paused'
    phase: 'focus' | 'break'
    clock: string
  },
): string {
  const safeName = hubDisplayName.trim() || 'Personal Hub'
  if (!pomodoro || pomodoro.status === 'idle') {
    return safeName
  }
  const phaseLabel = pomodoro.phase === 'focus' ? 'Focus' : 'Break'
  if (pomodoro.status === 'running') {
    return `${pomodoro.clock} • ${phaseLabel} — ${safeName}`
  }
  return `Paused ${pomodoro.clock} • ${phaseLabel} — ${safeName}`
}
