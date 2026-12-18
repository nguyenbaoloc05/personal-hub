export type AgentDomain = 'calendar' | 'todo' | 'study' | 'scratchpad' | 'pomodoro' | 'web'

export const GEMINI_API_KEY_URL = 'https://aistudio.google.com/apikey'

export interface AgentMentionItem {
  id: AgentDomain
  tag: string
  label: string
  description: string
  example: string
}

export const AGENT_MENTIONS: AgentMentionItem[] = [
  {
    id: 'calendar',
    tag: '@calendar',
    label: 'Lịch & Nhắc nhở',
    description: 'Xem lịch trống, tạo sự kiện kèm báo trước, yêu cầu xóa lịch',
    example: '@calendar Tạo lịch Ôn vi xử lý 20h tối mai nhắc trước 15p',
  },
  {
    id: 'todo',
    tag: '@todo',
    label: 'Nhiệm vụ To-do',
    description: 'Xem, tạo task (P1–P4, deadline), đánh dấu xong hoặc xóa',
    example: '@todo Thêm task Nộp lab chương 4 ưu tiên P1 hạn ngày mai',
  },
  {
    id: 'pomodoro',
    tag: '@pomodoro',
    label: 'Pomodoro & Thống kê',
    description: 'Bật/tạm dừng đồng hồ Pomodoro ngay, xem phút tập trung',
    example: '@pomodoro Bắt đầu phiên tập trung 45 phút',
  },
  {
    id: 'study',
    tag: '@study',
    label: 'Học tập & Đồ án',
    description: 'Xem danh sách môn/đồ án, thêm mới hoặc cập nhật tiến độ %',
    example: '@study Cập nhật tiến độ môn Vi xử lý lên 75%',
  },
  {
    id: 'scratchpad',
    tag: '@scratchpad',
    label: 'Quick Scratchpad',
    description: 'Đọc lại hoặc lưu nhanh link, đoạn code, ý tưởng vào ghi chú',
    example: '@scratchpad Lưu ý tưởng: Tối ưu thuật toán xếp lịch auto-scheduler',
  },
]

export const QUICK_AGENT_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Xem lịch & task hôm nay',
    prompt: '@calendar @todo Xem lịch và các nhiệm vụ hôm nay của mình, gợi ý thứ tự làm hợp lý.',
  },
  {
    label: 'Tạo lịch ôn bài tối nay',
    prompt: '@calendar Tạo lịch "Ôn bài chuyên ngành" lúc 20h00 tối nay trong 90 phút, nhắc trước 15p.',
  },
  {
    label: 'Bật Pomodoro 25 phút',
    prompt: '@pomodoro Bắt đầu phiên tập trung 25 phút ngay bây giờ và cho xem thống kê hôm nay.',
  },
  {
    label: 'Thêm task P1 ngày mai',
    prompt: '@todo Tạo task "Hoàn thiện báo cáo tuần" mục Học tập, ưu tiên P1, hạn ngày mai, dự kiến 60 phút.',
  },
]

export interface ActiveMentionQuery {
  query: string
  startIndex: number
  endIndex: number
}

/**
 * Detects an active `@mention` token immediately before the caret so the
 * autocomplete popup opens cleanly at the start of text or after whitespace.
 */
export function detectActiveMentionQuery(
  text: string,
  cursorPos: number,
): ActiveMentionQuery | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, text.length))
  const before = text.slice(0, safeCursor)
  const match = before.match(/(?:^|\s)(@[a-zA-Z0-9_-]*)$/)
  if (!match) return null
  const token = match[1]
  const startIndex = safeCursor - token.length
  return {
    query: token.slice(1).toLowerCase(),
    startIndex,
    endIndex: safeCursor,
  }
}

export function filterAgentMentions(query: string): AgentMentionItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return AGENT_MENTIONS
  return AGENT_MENTIONS.filter(
    (item) =>
      item.id.includes(q) ||
      item.tag.toLowerCase().includes(q) ||
      item.label.toLowerCase().includes(q),
  )
}

export function insertMentionAtCursor(
  text: string,
  startIndex: number,
  endIndex: number,
  tag: string,
): { nextText: string; nextCursor: number } {
  const cleanTag = tag.startsWith('@') ? tag : `@${tag}`
  const before = text.slice(0, startIndex)
  const after = text.slice(endIndex)
  const needsTrailingSpace = !after.startsWith(' ')
  const insertion = needsTrailingSpace ? `${cleanTag} ` : cleanTag
  const nextText = `${before}${insertion}${after}`
  const nextCursor = before.length + insertion.length
  return { nextText, nextCursor }
}

export interface MentionToken {
  type: 'text' | 'mention'
  value: string
  domain?: AgentDomain
}

const KNOWN_TAGS_RE = /(@(?:calendar|todo|pomodoro|study|scratchpad)\b)/gi

export function tokenizeMentions(text: string): MentionToken[] {
  if (!text) return []
  const parts = text.split(KNOWN_TAGS_RE)
  const tokens: MentionToken[] = []
  for (const part of parts) {
    if (!part) continue
    const lower = part.toLowerCase()
    const matched = AGENT_MENTIONS.find((m) => m.tag === lower)
    if (matched) {
      tokens.push({ type: 'mention', value: matched.tag, domain: matched.id })
    } else {
      tokens.push({ type: 'text', value: part })
    }
  }
  return tokens
}

// ============================================================================
// Personal Gemini API Key & Model (Stored ONLY in browser localStorage)
// ============================================================================

export const USER_GEMINI_KEY_STORAGE = 'pph-user-gemini-api-key'
export const USER_GEMINI_MODEL_STORAGE = 'pph-user-gemini-model'
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

export const RECOMMENDED_GEMINI_MODELS: Array<{ id: string; label: string }> = [
  { id: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite (Mặc định)' },
  { id: 'gemini-3.6-flash', label: '3.6 Flash' },
  { id: 'gemini-3.8-flash', label: '3.8 Flash' },
  { id: 'gemini-2.5-flash', label: '2.5 Flash' },
]

export function sanitizeGeminiModelInput(raw: string): string {
  const cleaned = raw.trim().replace(/^models\//i, '')
  if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/.test(cleaned)) {
    return cleaned
  }
  return DEFAULT_GEMINI_MODEL
}

export function getStoredUserGeminiModel(): string {
  if (typeof window === 'undefined') return DEFAULT_GEMINI_MODEL
  try {
    const raw = window.localStorage.getItem(USER_GEMINI_MODEL_STORAGE) ?? ''
    return raw.trim() ? sanitizeGeminiModelInput(raw) : DEFAULT_GEMINI_MODEL
  } catch {
    return DEFAULT_GEMINI_MODEL
  }
}

export function setStoredUserGeminiModel(raw: string): string {
  const cleaned = raw.trim() ? sanitizeGeminiModelInput(raw) : DEFAULT_GEMINI_MODEL
  if (typeof window === 'undefined') return cleaned
  try {
    if (cleaned === DEFAULT_GEMINI_MODEL) {
      window.localStorage.removeItem(USER_GEMINI_MODEL_STORAGE)
    } else {
      window.localStorage.setItem(USER_GEMINI_MODEL_STORAGE, cleaned)
    }
  } catch {
    // Ignore restricted storage environments
  }
  return cleaned
}

export function formatModelBadgeLabel(model: string): string {
  const clean = sanitizeGeminiModelInput(model)
  return clean.replace(/^gemini-/i, '')
}

export function formatFriendlyAgentError(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return 'Không thể kết nối Hub Agent lúc này. Vui lòng thử lại.'

  // Extract nested JSON message if an upstream error leaked a JSON blob
  const jsonStart = trimmed.indexOf('{')
  if (jsonStart !== -1) {
    const prefix = trimmed.slice(0, jsonStart).trim()
    const maybeJson = trimmed.slice(jsonStart)
    try {
      const parsed = JSON.parse(maybeJson) as {
        error?: { message?: unknown; code?: unknown }
        message?: unknown
      }
      const extracted =
        typeof parsed?.error?.message === 'string'
          ? parsed.error.message
          : typeof parsed?.message === 'string'
            ? parsed.message
            : ''
      if (extracted.trim()) {
        const cleanExtracted = extracted.replace(/\s+/g, ' ').trim().slice(0, 180)
        return prefix ? `${prefix.replace(/[:\s]+$/, '')}: ${cleanExtracted}` : cleanExtracted
      }
    } catch {
      // Not valid JSON — fall through cleanly
    }
  }

  return trimmed.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').slice(0, 220)
}

export function getStoredUserGeminiKey(): string {
  if (typeof window === 'undefined') return ''
  try {
    return (window.localStorage.getItem(USER_GEMINI_KEY_STORAGE) ?? '').trim()
  } catch {
    return ''
  }
}

export function setStoredUserGeminiKey(raw: string): string {
  const cleaned = raw.trim()
  if (typeof window === 'undefined') return cleaned
  try {
    if (cleaned) {
      window.localStorage.setItem(USER_GEMINI_KEY_STORAGE, cleaned)
    } else {
      window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE)
    }
  } catch {
    // Ignore restricted storage environments
  }
  return cleaned
}

export function maskApiKeyPreview(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 10) return '•'.repeat(trimmed.length)
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`
}

export function validateGeminiApiKeyInput(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return 'Vui lòng dán Gemini API Key của bạn.'
  }
  if (/\s/.test(trimmed) || trimmed.length < 20) {
    return 'Mã API Key chưa đúng định dạng (thường bắt đầu bằng AIza... và dài khoảng 39 ký tự).'
  }
  return null
}
