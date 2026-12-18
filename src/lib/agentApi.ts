import { supabase } from '@/lib/supabase'
import {
  formatFriendlyAgentError,
  getStoredUserGeminiKey,
  getStoredUserGeminiModel,
  type AgentDomain,
} from '@/features/agent/agentUtils'

export interface WebGroundingSource {
  title: string
  url: string
}

export interface AgentToolAction {
  id: string
  tool: string
  domain: AgentDomain
  kind: 'read' | 'write' | 'confirm' | 'client'
  status: 'executed' | 'pending_confirmation' | 'confirmed' | 'cancelled' | 'error'
  summary: string
  detail?: string
  targetId?: string
  sources?: WebGroundingSource[]
}

export class AgentApiError extends Error {
  public readonly code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.name = 'AgentApiError'
    this.code = code
  }
}

export interface AgentClientAction {
  type: 'start_pomodoro' | 'pause_pomodoro'
  minutes?: number
  taskId?: string | null
  taskTitle?: string | null
}

export interface AgentMessageRecord {
  id: string
  role: 'user' | 'assistant'
  content: string
  toolActions: AgentToolAction[]
  createdAt: string
}

export interface AgentChatResponse {
  userMessage: AgentMessageRecord
  assistantMessage: AgentMessageRecord
  toolActions: AgentToolAction[]
  clientActions: AgentClientAction[]
  mutatedDomains: AgentDomain[]
  keySource: 'user' | 'server' | 'none'
  model?: string
}

export interface AgentConfirmResponse {
  ok: boolean
  action: AgentToolAction
  toolActions?: AgentToolAction[]
  mutatedDomains: AgentDomain[]
}

function getEdgeFunctionEndpoint(): { url: string; apiKey: string } {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
  const apiKey =
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ?? ''
  return {
    url: `${supabaseUrl.replace(/\/$/, '')}/functions/v1/hub-agent`,
    apiKey,
  }
}

function mapMessageRow(row: Record<string, unknown>): AgentMessageRecord {
  return {
    id: String(row.id),
    role: row.role === 'assistant' ? 'assistant' : 'user',
    content: typeof row.content === 'string' ? row.content : '',
    toolActions: Array.isArray(row.tool_actions)
      ? (row.tool_actions as AgentToolAction[])
      : [],
    createdAt:
      typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
  }
}

export async function fetchAgentMessages(userId: string): Promise<AgentMessageRecord[]> {
  const { data, error } = await supabase
    .from('agent_messages')
    .select('id, role, content, tool_actions, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(80)

  if (error) {
    throw new Error(error.message)
  }
  return (data ?? []).map((row) => mapMessageRow(row as Record<string, unknown>))
}

export async function clearAgentMessages(userId: string): Promise<void> {
  const { error } = await supabase.from('agent_messages').delete().eq('user_id', userId)
  if (error) {
    throw new Error(error.message)
  }
}

async function getAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session?.access_token) {
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
  }
  return data.session.access_token
}

export async function sendAgentMessage(
  message: string,
  options?: { webSearch?: boolean; model?: string },
): Promise<AgentChatResponse> {
  const personalKey = getStoredUserGeminiKey()
  if (!personalKey) {
    throw new AgentApiError(
      'Vui lòng nhập Gemini API Key cá nhân miễn phí để kích hoạt Hub Agent.',
      'MISSING_USER_API_KEY',
    )
  }

  const activeModel = (options?.model?.trim() || getStoredUserGeminiModel()).trim()
  const token = await getAccessToken()
  const { url, apiKey } = getEdgeFunctionEndpoint()
  if (!url || !apiKey) {
    throw new AgentApiError('Thiếu cấu hình Supabase URL / Publishable Key.')
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: apiKey,
    Authorization: `Bearer ${token}`,
    'x-user-gemini-key': personalKey,
    'x-user-gemini-model': activeModel,
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: 'chat',
      message,
      model: activeModel,
      webSearch: Boolean(options?.webSearch),
    }),
  })

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const rawErrText =
      typeof payload.error === 'string'
        ? payload.error
        : `Không thể kết nối Hub Agent (HTTP ${res.status}).`
    const code = typeof payload.code === 'string' ? payload.code : undefined
    throw new AgentApiError(formatFriendlyAgentError(rawErrText), code)
  }

  return {
    userMessage: mapMessageRow((payload.userMessage as Record<string, unknown>) ?? {}),
    assistantMessage: mapMessageRow((payload.assistantMessage as Record<string, unknown>) ?? {}),
    toolActions: Array.isArray(payload.toolActions)
      ? (payload.toolActions as AgentToolAction[])
      : [],
    clientActions: Array.isArray(payload.clientActions)
      ? (payload.clientActions as AgentClientAction[])
      : [],
    mutatedDomains: Array.isArray(payload.mutatedDomains)
      ? (payload.mutatedDomains as AgentDomain[])
      : [],
    keySource:
      payload.keySource === 'user' || payload.keySource === 'server'
        ? payload.keySource
        : 'none',
    model: typeof payload.model === 'string' ? payload.model : activeModel,
  }
}

export async function confirmAgentAction(params: {
  messageId: string
  actionId: string
  decision: 'confirm' | 'cancel'
}): Promise<AgentConfirmResponse> {
  const token = await getAccessToken()
  const { url, apiKey } = getEdgeFunctionEndpoint()

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: apiKey,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      mode: 'confirm_action',
      messageId: params.messageId,
      actionId: params.actionId,
      decision: params.decision,
    }),
  })

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    const errText =
      typeof payload.error === 'string'
        ? payload.error
        : `Không thể xử lý xác nhận (HTTP ${res.status}).`
    throw new Error(errText)
  }

  return {
    ok: Boolean(payload.ok),
    action: payload.action as AgentToolAction,
    toolActions: Array.isArray(payload.toolActions)
      ? (payload.toolActions as AgentToolAction[])
      : undefined,
    mutatedDomains: Array.isArray(payload.mutatedDomains)
      ? (payload.mutatedDomains as AgentDomain[])
      : [],
  }
}
