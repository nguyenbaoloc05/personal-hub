import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-user-gemini-key, x-user-gemini-model',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
const MAX_TOOL_STEPS = 5
const VN_TIMEZONE = 'Asia/Ho_Chi_Minh'
const VN_OFFSET = '+07:00'

function sanitizeGeminiModel(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_GEMINI_MODEL
  const cleaned = raw.trim().replace(/^models\//i, '')
  if (/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/.test(cleaned)) {
    return cleaned
  }
  return DEFAULT_GEMINI_MODEL
}

function buildGeminiEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
}

function extractCleanGeminiErrorMessage(rawText: string): string {
  const trimmed = rawText.trim()
  if (!trimmed) return 'Không nhận được chi tiết lỗi từ máy chủ Gemini.'
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: unknown; status?: unknown }
      message?: unknown
    }
    const candidate =
      typeof parsed?.error?.message === 'string'
        ? parsed.error.message
        : typeof parsed?.message === 'string'
          ? parsed.message
          : ''
    if (candidate.trim()) {
      return candidate.replace(/\s+/g, ' ').trim().slice(0, 180)
    }
  } catch {
    // Not JSON — fall through to clean text fallback
  }
  return trimmed
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 180)
}

type AgentDomain = 'calendar' | 'todo' | 'study' | 'scratchpad' | 'pomodoro' | 'web'

interface WebGroundingSource {
  title: string
  url: string
}

interface AgentToolAction {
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

interface ClientAction {
  type: 'start_pomodoro' | 'pause_pomodoro'
  minutes?: number
  taskId?: string | null
  taskTitle?: string | null
}

interface GeminiPart {
  text?: string
  thought?: boolean
  thoughtSignature?: string
  functionCall?: {
    name: string
    args?: Record<string, unknown>
  }
  functionResponse?: {
    name: string
    response: Record<string, unknown>
  }
}

interface GeminiContent {
  role: 'user' | 'model'
  parts: GeminiPart[]
}

const WEEKDAY_VN: Record<string, string> = {
  Sun: 'Chủ Nhật',
  Mon: 'Thứ Hai',
  Tue: 'Thứ Ba',
  Wed: 'Thứ Tư',
  Thu: 'Thứ Năm',
  Fri: 'Thứ Sáu',
  Sat: 'Thứ Bảy',
}

const VALID_CATEGORIES = ['Học tập', 'Đồ án', 'Công việc', 'Cá nhân'] as const
const VALID_PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const
const VALID_CALENDAR_COLORS = ['study', 'work', 'project', 'sport', 'personal', 'auto'] as const
const VALID_RECURRENCES = ['none', 'daily', 'weekly', 'monthly'] as const

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function getVietnamDateParts(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  })
  const map: Record<string, string> = {}
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = p.value
  }
  const hour = String(Number(map.hour) % 24).padStart(2, '0')
  const dateKey = `${map.year}-${map.month}-${map.day}`
  const timeStr = `${hour}:${map.minute}`
  const weekdayVn = WEEKDAY_VN[map.weekday] ?? map.weekday
  return {
    dateKey,
    timeStr,
    weekdayVn,
    isoVn: `${dateKey}T${hour}:${map.minute}:${map.second}${VN_OFFSET}`,
  }
}

function buildVietnamCalendarReference(now: Date): string {
  const today = getVietnamDateParts(now)
  const lines: string[] = [
    `Thời gian hiện tại (Asia/Ho_Chi_Minh, UTC+7): ${today.weekdayVn}, ${today.dateKey} lúc ${today.timeStr} (ISO: ${today.isoVn}).`,
    'Bảng ngày tham chiếu 7 ngày tới theo giờ Việt Nam:',
  ]
  for (let offset = 0; offset <= 7; offset++) {
    const d = new Date(now.getTime() + offset * 86_400_000)
    const parts = getVietnamDateParts(d)
    const tag = offset === 0 ? ' (Hôm nay)' : offset === 1 ? ' (Ngày mai)' : ''
    lines.push(`- ${parts.weekdayVn}${tag}: ${parts.dateKey}`)
  }
  return lines.join('\n')
}

function formatVnDateTimeShort(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = getVietnamDateParts(d)
  const [, m, day] = p.dateKey.split('-')
  return `${p.timeStr} ${day}/${m}`
}

function normalizeIsoVn(raw: unknown, fallbackEndFromIso?: string): string | null {
  if (typeof raw !== 'string' || !raw.trim()) {
    if (fallbackEndFromIso) {
      const start = new Date(fallbackEndFromIso)
      if (!Number.isNaN(start.getTime())) {
        return new Date(start.getTime() + 60 * 60_000).toISOString()
      }
    }
    return null
  }
  const s = raw.trim()
  // If date-only YYYY-MM-DD, interpret as 00:00 +07:00
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00${VN_OFFSET}`)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  // If missing timezone suffix, append +07:00
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)
  const d = new Date(hasTz ? s : `${s}${VN_OFFSET}`)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function normalizeDateKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : null
}

function normalizeCategory(raw: unknown): (typeof VALID_CATEGORIES)[number] {
  if (typeof raw !== 'string') return 'Học tập'
  const lower = raw.trim().toLowerCase()
  if (lower.includes('đồ án') || lower.includes('do an') || lower.includes('project')) return 'Đồ án'
  if (lower.includes('công việc') || lower.includes('cong viec') || lower.includes('work')) {
    return 'Công việc'
  }
  if (lower.includes('cá nhân') || lower.includes('ca nhan') || lower.includes('personal')) {
    return 'Cá nhân'
  }
  return 'Học tập'
}

function normalizePriority(raw: unknown): (typeof VALID_PRIORITIES)[number] {
  if (typeof raw === 'string') {
    const up = raw.trim().toUpperCase()
    if (VALID_PRIORITIES.includes(up as (typeof VALID_PRIORITIES)[number])) {
      return up as (typeof VALID_PRIORITIES)[number]
    }
  }
  return 'P2'
}

function normalizeCalendarColor(raw: unknown): (typeof VALID_CALENDAR_COLORS)[number] {
  if (typeof raw === 'string') {
    const low = raw.trim().toLowerCase()
    if (VALID_CALENDAR_COLORS.includes(low as (typeof VALID_CALENDAR_COLORS)[number])) {
      return low as (typeof VALID_CALENDAR_COLORS)[number]
    }
  }
  return 'study'
}

function normalizeRecurrence(raw: unknown): (typeof VALID_RECURRENCES)[number] {
  if (typeof raw === 'string') {
    const low = raw.trim().toLowerCase()
    if (VALID_RECURRENCES.includes(low as (typeof VALID_RECURRENCES)[number])) {
      return low as (typeof VALID_RECURRENCES)[number]
    }
  }
  return 'none'
}

function normalizeReminders(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [15]
  const cleaned = raw
    .map((n) => Math.round(Number(n)))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 10_080)
  return cleaned.length > 0 ? Array.from(new Set(cleaned)).slice(0, 5) : [15]
}

const TOOL_DECLARATIONS = [
  {
    name: 'list_calendar_events',
    description:
      'Lấy danh sách sự kiện trên Lịch (@calendar) trong khoảng thời gian from đến to (giờ Việt Nam +07:00). Dùng để kiểm tra lịch trống, xem lịch hôm nay/tuần này hoặc lấy event_id trước khi xóa.',
    parameters: {
      type: 'OBJECT',
      properties: {
        from: {
          type: 'STRING',
          description: 'Thời điểm bắt đầu (ISO 8601 có +07:00 hoặc YYYY-MM-DD).',
        },
        to: {
          type: 'STRING',
          description: 'Thời điểm kết thúc (ISO 8601 có +07:00 hoặc YYYY-MM-DD).',
        },
      },
      required: ['from', 'to'],
    },
  },
  {
    name: 'create_calendar_event',
    description:
      'Tạo một sự kiện mới trên Lịch (@calendar) kèm nhắc nhở, lặp lại, địa điểm và màu phân loại.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Tên sự kiện.' },
        start_at: {
          type: 'STRING',
          description: 'Thời gian bắt đầu chuẩn ISO 8601 kèm +07:00, vd 2026-12-19T20:00:00+07:00.',
        },
        end_at: {
          type: 'STRING',
          description:
            'Thời gian kết thúc chuẩn ISO 8601 kèm +07:00 (nếu bỏ trống sẽ mặc định +60 phút).',
        },
        reminders: {
          type: 'ARRAY',
          items: { type: 'INTEGER' },
          description: 'Danh sách số phút nhắc trước, vd [15] hoặc [0, 15, 30].',
        },
        recurrence: {
          type: 'STRING',
          description: 'Quy tắc lặp lại: none, daily, weekly, hoặc monthly.',
        },
        location: { type: 'STRING', description: 'Địa điểm hoặc link họp (tùy chọn).' },
        color: {
          type: 'STRING',
          description: 'Màu phân loại: study, work, project, sport, personal, auto.',
        },
      },
      required: ['title', 'start_at'],
    },
  },
  {
    name: 'delete_calendar_event',
    description:
      'Yêu cầu xóa một sự kiện lịch theo event_id. Hệ thống sẽ tạo thẻ xác nhận an toàn cho người dùng bấm Xác nhận trước khi xóa thật.',
    parameters: {
      type: 'OBJECT',
      properties: {
        event_id: { type: 'STRING', description: 'UUID của sự kiện cần xóa.' },
      },
      required: ['event_id'],
    },
  },
  {
    name: 'list_tasks',
    description:
      'Lấy danh sách nhiệm vụ (@todo). filter có thể là: today, upcoming, inbox, pending, completed, hoặc all.',
    parameters: {
      type: 'OBJECT',
      properties: {
        filter: {
          type: 'STRING',
          description: 'Bộ lọc: today | upcoming | inbox | pending | completed | all.',
        },
      },
    },
  },
  {
    name: 'create_task',
    description: 'Tạo một nhiệm vụ mới trong To-do List (@todo).',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Tên nhiệm vụ.' },
        category: {
          type: 'STRING',
          description: 'Danh mục: Học tập | Đồ án | Công việc | Cá nhân.',
        },
        priority: { type: 'STRING', description: 'Độ ưu tiên: P1 | P2 | P3 | P4.' },
        due_date: {
          type: 'STRING',
          description: 'Hạn hoàn thành dạng YYYY-MM-DD (để trống nếu là Inbox).',
        },
        estimated_minutes: {
          type: 'INTEGER',
          description: 'Thời lượng ước tính tính bằng phút (5..480).',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'complete_task',
    description: 'Đánh dấu một nhiệm vụ (@todo) là đã hoàn thành theo task_id.',
    parameters: {
      type: 'OBJECT',
      properties: {
        task_id: { type: 'STRING', description: 'UUID của nhiệm vụ.' },
      },
      required: ['task_id'],
    },
  },
  {
    name: 'delete_task',
    description:
      'Yêu cầu xóa một nhiệm vụ (@todo) theo task_id. Hệ thống sẽ trả về thẻ xác nhận an toàn cho người dùng trước khi xóa thật.',
    parameters: {
      type: 'OBJECT',
      properties: {
        task_id: { type: 'STRING', description: 'UUID của nhiệm vụ cần xóa.' },
      },
      required: ['task_id'],
    },
  },
  {
    name: 'list_study_items',
    description: 'Lấy danh sách các môn học và đồ án trong Study Tracker (@study).',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'create_study_item',
    description: 'Tạo một môn học hoặc đồ án mới trong Study Tracker (@study).',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Tên môn học hoặc đồ án.' },
        deadline: { type: 'STRING', description: 'Ngày deadline dạng YYYY-MM-DD (tùy chọn).' },
        progress: {
          type: 'INTEGER',
          description: 'Phần trăm tiến độ ban đầu 0..100 (tùy chọn).',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_study_progress',
    description: 'Cập nhật tiến độ hoàn thành (%) cho môn học hoặc đồ án (@study).',
    parameters: {
      type: 'OBJECT',
      properties: {
        item_id: { type: 'STRING', description: 'UUID của môn học/đồ án.' },
        progress: { type: 'INTEGER', description: 'Tiến độ mới từ 0 đến 100.' },
      },
      required: ['item_id', 'progress'],
    },
  },
  {
    name: 'list_scratchpad',
    description: 'Xem các ghi chú nhanh trong Quick Scratchpad (@scratchpad).',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'add_scratchpad_note',
    description: 'Thêm một ghi chú nhanh (link, đoạn code, ý tưởng) vào Quick Scratchpad (@scratchpad).',
    parameters: {
      type: 'OBJECT',
      properties: {
        content: { type: 'STRING', description: 'Nội dung ghi chú.' },
      },
      required: ['content'],
    },
  },
  {
    name: 'start_pomodoro',
    description:
      'Kích hoạt đồng hồ Pomodoro Focus ngay lập tức trên giao diện người dùng (@pomodoro).',
    parameters: {
      type: 'OBJECT',
      properties: {
        minutes: {
          type: 'INTEGER',
          description: 'Số phút tập trung (1..180, mặc định 25).',
        },
        task_title: {
          type: 'STRING',
          description: 'Tên nhiệm vụ muốn liên kết với phiên Pomodoro (tùy chọn).',
        },
      },
    },
  },
  {
    name: 'pause_pomodoro',
    description: 'Tạm dừng phiên Pomodoro đang chạy trên giao diện người dùng (@pomodoro).',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'get_focus_stats',
    description:
      'Xem thống kê số phút tập trung Pomodoro hôm nay, 7 ngày gần nhất và mục tiêu ngày (@pomodoro).',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
]

interface ToolExecutionContext {
  supabase: SupabaseClient
  userId: string
  now: Date
  todayKey: string
  toolActions: AgentToolAction[]
  clientActions: ClientAction[]
  mutatedDomains: Set<AgentDomain>
}

async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolExecutionContext,
): Promise<Record<string, unknown>> {
  const actionId = crypto.randomUUID()

  switch (name) {
    case 'list_calendar_events': {
      const fromRaw = typeof args.from === 'string' ? args.from : ctx.todayKey
      const toRaw = typeof args.to === 'string' ? args.to : ctx.todayKey
      const fromIso =
        normalizeIsoVn(fromRaw) ?? new Date(`${ctx.todayKey}T00:00:00${VN_OFFSET}`).toISOString()
      const toDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(toRaw.trim())
      const toIso = toDateOnly
        ? new Date(`${toRaw.trim()}T23:59:59${VN_OFFSET}`).toISOString()
        : normalizeIsoVn(toRaw) ?? new Date(`${ctx.todayKey}T23:59:59${VN_OFFSET}`).toISOString()

      const { data, error } = await ctx.supabase
        .from('calendar_events')
        .select('id, title, start_at, end_at, all_day, location, color, recurrence, reminders')
        .eq('user_id', ctx.userId)
        .or(`and(start_at.lte.${toIso},end_at.gte.${fromIso}),recurrence.neq.none`)
        .order('start_at', { ascending: true })
        .limit(40)

      if (error) {
        ctx.toolActions.push({
          id: actionId,
          tool: name,
          domain: 'calendar',
          kind: 'read',
          status: 'error',
          summary: 'Lỗi đọc lịch',
          detail: error.message,
        })
        return { error: error.message }
      }

      const items = (data ?? []).map((ev) => ({
        id: ev.id,
        title: ev.title,
        start_vn: formatVnDateTimeShort(ev.start_at),
        end_vn: formatVnDateTimeShort(ev.end_at),
        start_at: ev.start_at,
        end_at: ev.end_at,
        location: ev.location || '',
        color: ev.color,
        recurrence: ev.recurrence,
        reminders: ev.reminders,
      }))

      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'calendar',
        kind: 'read',
        status: 'executed',
        summary: `Đã đọc ${items.length} sự kiện từ Lịch`,
      })
      return { events: items, count: items.length }
    }

    case 'create_calendar_event': {
      const title = typeof args.title === 'string' ? args.title.trim() : ''
      if (!title) return { error: 'Thiếu tiêu đề sự kiện.' }
      const startIso = normalizeIsoVn(args.start_at)
      if (!startIso) return { error: 'Thời gian bắt đầu không hợp lệ.' }
      let endIso = normalizeIsoVn(args.end_at, startIso) ?? startIso
      if (Date.parse(endIso) <= Date.parse(startIso)) {
        endIso = new Date(Date.parse(startIso) + 60 * 60_000).toISOString()
      }

      const reminders = normalizeReminders(args.reminders)
      const recurrence = normalizeRecurrence(args.recurrence)
      const location = typeof args.location === 'string' ? args.location.trim().slice(0, 200) : ''
      const color = normalizeCalendarColor(args.color)

      const { data, error } = await ctx.supabase
        .from('calendar_events')
        .insert({
          user_id: ctx.userId,
          title: title.slice(0, 160),
          description: '',
          location,
          start_at: startIso,
          end_at: endIso,
          all_day: false,
          color,
          recurrence,
          recurrence_days: [],
          recurrence_until: null,
          reminders,
        })
        .select('id, title, start_at, end_at, reminders, location')
        .single()

      if (error || !data) {
        ctx.toolActions.push({
          id: actionId,
          tool: name,
          domain: 'calendar',
          kind: 'write',
          status: 'error',
          summary: `Không thể tạo lịch: ${title}`,
          detail: error?.message,
        })
        return { error: error?.message ?? 'Không thể tạo sự kiện.' }
      }

      ctx.mutatedDomains.add('calendar')
      const reminderLabel =
        reminders.length > 0
          ? reminders.map((m) => (m === 0 ? 'đúng giờ' : `trước ${m}p`)).join(', ')
          : 'không nhắc'
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'calendar',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: `Đã tạo lịch: ${data.title}`,
        detail: `${formatVnDateTimeShort(data.start_at)} → ${formatVnDateTimeShort(data.end_at)} • Nhắc ${reminderLabel}`,
      })
      return {
        ok: true,
        event: {
          id: data.id,
          title: data.title,
          start_vn: formatVnDateTimeShort(data.start_at),
          end_vn: formatVnDateTimeShort(data.end_at),
          reminders,
        },
      }
    }

    case 'delete_calendar_event': {
      const eventId = typeof args.event_id === 'string' ? args.event_id.trim() : ''
      if (!eventId) return { error: 'Thiếu event_id.' }

      const { data: ev, error } = await ctx.supabase
        .from('calendar_events')
        .select('id, title, start_at')
        .eq('id', eventId)
        .eq('user_id', ctx.userId)
        .maybeSingle()

      if (error || !ev) {
        return { error: 'Không tìm thấy sự kiện lịch tương ứng trong tài khoản của bạn.' }
      }

      ctx.toolActions.push({
        id: actionId,
        tool: 'delete_calendar_event',
        domain: 'calendar',
        kind: 'confirm',
        status: 'pending_confirmation',
        targetId: ev.id,
        summary: `Chờ xác nhận xóa lịch: ${ev.title}`,
        detail: `Bắt đầu lúc ${formatVnDateTimeShort(ev.start_at)}`,
      })

      return {
        status: 'pending_confirmation',
        action_id: actionId,
        message: `Đã tạo yêu cầu xác nhận xóa sự kiện "${ev.title}". Chờ người dùng bấm Xác nhận trên giao diện.`,
      }
    }

    case 'list_tasks': {
      const filter = typeof args.filter === 'string' ? args.filter.trim().toLowerCase() : 'pending'
      const { data, error } = await ctx.supabase
        .from('tasks')
        .select('id, title, category, priority, due_date, completed, estimated_minutes')
        .eq('user_id', ctx.userId)
        .order('completed', { ascending: true })
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(60)

      if (error) {
        ctx.toolActions.push({
          id: actionId,
          tool: name,
          domain: 'todo',
          kind: 'read',
          status: 'error',
          summary: 'Lỗi đọc danh sách nhiệm vụ',
          detail: error.message,
        })
        return { error: error.message }
      }

      const rows = (data ?? []).filter((t) => {
        if (filter === 'all') return true
        if (filter === 'completed') return Boolean(t.completed)
        if (filter === 'pending') return !t.completed
        if (filter === 'today') return !t.completed && Boolean(t.due_date) && t.due_date <= ctx.todayKey
        if (filter === 'upcoming') {
          return !t.completed && Boolean(t.due_date) && t.due_date > ctx.todayKey
        }
        if (filter === 'inbox') return !t.completed && !t.due_date
        return !t.completed
      })

      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'todo',
        kind: 'read',
        status: 'executed',
        summary: `Đã đọc ${rows.length} nhiệm vụ (${filter})`,
      })
      return { tasks: rows, count: rows.length }
    }

    case 'create_task': {
      const title = typeof args.title === 'string' ? args.title.trim() : ''
      if (!title) return { error: 'Thiếu tiêu đề nhiệm vụ.' }
      const category = normalizeCategory(args.category)
      const priority = normalizePriority(args.priority)
      const dueDate = normalizeDateKey(args.due_date)
      const estRaw = Number(args.estimated_minutes)
      const estimatedMinutes =
        Number.isFinite(estRaw) && estRaw >= 5 ? Math.min(480, Math.round(estRaw)) : null

      const { data, error } = await ctx.supabase
        .from('tasks')
        .insert({
          user_id: ctx.userId,
          title: title.slice(0, 180),
          notes: '',
          category,
          priority,
          due_date: dueDate,
          completed: false,
          subtasks: [],
          completed_pomodoros: 0,
          estimated_minutes: estimatedMinutes,
        })
        .select('id, title, category, priority, due_date, estimated_minutes')
        .single()

      if (error || !data) {
        ctx.toolActions.push({
          id: actionId,
          tool: name,
          domain: 'todo',
          kind: 'write',
          status: 'error',
          summary: `Không thể tạo task: ${title}`,
          detail: error?.message,
        })
        return { error: error?.message ?? 'Không thể tạo nhiệm vụ.' }
      }

      ctx.mutatedDomains.add('todo')
      const meta = [
        priority,
        category,
        dueDate ? `Hạn ${dueDate}` : 'Inbox',
        estimatedMinutes ? `${estimatedMinutes}p` : null,
      ]
        .filter(Boolean)
        .join(' • ')
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'todo',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: `Đã thêm task: ${data.title}`,
        detail: meta,
      })
      return { ok: true, task: data }
    }

    case 'complete_task': {
      const taskId = typeof args.task_id === 'string' ? args.task_id.trim() : ''
      if (!taskId) return { error: 'Thiếu task_id.' }

      const { data, error } = await ctx.supabase
        .from('tasks')
        .update({
          completed: true,
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', taskId)
        .eq('user_id', ctx.userId)
        .select('id, title')
        .maybeSingle()

      if (error || !data) {
        return { error: error?.message ?? 'Không tìm thấy nhiệm vụ để hoàn thành.' }
      }

      ctx.mutatedDomains.add('todo')
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'todo',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: `Đã hoàn thành task: ${data.title}`,
      })
      return { ok: true, task: data }
    }

    case 'delete_task': {
      const taskId = typeof args.task_id === 'string' ? args.task_id.trim() : ''
      if (!taskId) return { error: 'Thiếu task_id.' }

      const { data: task, error } = await ctx.supabase
        .from('tasks')
        .select('id, title, priority, due_date')
        .eq('id', taskId)
        .eq('user_id', ctx.userId)
        .maybeSingle()

      if (error || !task) {
        return { error: 'Không tìm thấy nhiệm vụ tương ứng trong tài khoản của bạn.' }
      }

      ctx.toolActions.push({
        id: actionId,
        tool: 'delete_task',
        domain: 'todo',
        kind: 'confirm',
        status: 'pending_confirmation',
        targetId: task.id,
        summary: `Chờ xác nhận xóa task: ${task.title}`,
        detail: `${task.priority}${task.due_date ? ` • Hạn ${task.due_date}` : ' • Inbox'}`,
      })
      return {
        status: 'pending_confirmation',
        action_id: actionId,
        message: `Đã tạo yêu cầu xác nhận xóa task "${task.title}". Chờ người dùng bấm Xác nhận trên giao diện.`,
      }
    }

    case 'list_study_items': {
      const { data, error } = await ctx.supabase
        .from('study_items')
        .select('id, name, code, type, deadline, progress_mode, manual_progress')
        .eq('user_id', ctx.userId)
        .order('deadline', { ascending: true, nullsFirst: false })
        .limit(40)

      if (error) return { error: error.message }

      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'study',
        kind: 'read',
        status: 'executed',
        summary: `Đã đọc ${(data ?? []).length} môn học / đồ án`,
      })
      return { items: data ?? [], count: (data ?? []).length }
    }

    case 'create_study_item': {
      const title = typeof args.title === 'string' ? args.title.trim() : ''
      if (!title) return { error: 'Thiếu tên môn học/đồ án.' }
      const deadline = normalizeDateKey(args.deadline)
      const hasProgress = args.progress !== undefined && args.progress !== null
      const progress = hasProgress
        ? Math.min(100, Math.max(0, Math.round(Number(args.progress) || 0)))
        : 0

      const { data, error } = await ctx.supabase
        .from('study_items')
        .insert({
          user_id: ctx.userId,
          name: title.slice(0, 140),
          code: '',
          type: title.toLowerCase().includes('đồ án') ? 'Đồ án' : 'Môn học',
          color: 'indigo',
          deadline,
          progress_mode: hasProgress ? 'manual' : 'auto',
          manual_progress: progress,
          milestones: [],
          notes: '',
        })
        .select('id, name, deadline, manual_progress')
        .single()

      if (error || !data) return { error: error?.message ?? 'Không thể tạo môn học/đồ án.' }

      ctx.mutatedDomains.add('study')
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'study',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: `Đã thêm môn/đồ án: ${data.name}`,
        detail: `${progress}%${deadline ? ` • Deadline ${deadline}` : ''}`,
      })
      return { ok: true, item: data }
    }

    case 'update_study_progress': {
      const itemId = typeof args.item_id === 'string' ? args.item_id.trim() : ''
      if (!itemId) return { error: 'Thiếu item_id.' }
      const progress = Math.min(100, Math.max(0, Math.round(Number(args.progress) || 0)))

      const { data, error } = await ctx.supabase
        .from('study_items')
        .update({
          progress_mode: 'manual',
          manual_progress: progress,
          updated_at: new Date().toISOString(),
        })
        .eq('id', itemId)
        .eq('user_id', ctx.userId)
        .select('id, name, manual_progress')
        .maybeSingle()

      if (error || !data) {
        return { error: error?.message ?? 'Không tìm thấy môn học/đồ án để cập nhật.' }
      }

      ctx.mutatedDomains.add('study')
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'study',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: `Đã cập nhật tiến độ: ${data.name} → ${data.manual_progress}%`,
      })
      return { ok: true, item: data }
    }

    case 'list_scratchpad': {
      const { data, error } = await ctx.supabase
        .from('scratchpad_notes')
        .select('id, content, pinned, updated_at')
        .eq('user_id', ctx.userId)
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(20)

      if (error) return { error: error.message }

      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'scratchpad',
        kind: 'read',
        status: 'executed',
        summary: `Đã đọc ${(data ?? []).length} ghi chú Scratchpad`,
      })
      return { notes: data ?? [], count: (data ?? []).length }
    }

    case 'add_scratchpad_note': {
      const content = typeof args.content === 'string' ? args.content.trim() : ''
      if (!content) return { error: 'Nội dung ghi chú không được trống.' }

      const { data, error } = await ctx.supabase
        .from('scratchpad_notes')
        .insert({
          user_id: ctx.userId,
          content: content.slice(0, 4000),
          pinned: false,
        })
        .select('id, content')
        .single()

      if (error || !data) return { error: error?.message ?? 'Không thể lưu ghi chú.' }

      ctx.mutatedDomains.add('scratchpad')
      const preview = content.length > 64 ? `${content.slice(0, 64)}…` : content
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'scratchpad',
        kind: 'write',
        status: 'executed',
        targetId: data.id,
        summary: 'Đã lưu vào Quick Scratchpad',
        detail: preview,
      })
      return { ok: true, note: data }
    }

    case 'start_pomodoro': {
      const rawMins = Number(args.minutes)
      const minutes =
        Number.isFinite(rawMins) && rawMins >= 1 ? Math.min(180, Math.round(rawMins)) : 25
      const taskTitleQuery = typeof args.task_title === 'string' ? args.task_title.trim() : ''
      let matchedTaskId: string | null = null
      let matchedTaskTitle: string | null = taskTitleQuery || null

      if (taskTitleQuery) {
        const { data: tasks } = await ctx.supabase
          .from('tasks')
          .select('id, title')
          .eq('user_id', ctx.userId)
          .eq('completed', false)
          .ilike('title', `%${taskTitleQuery.slice(0, 60)}%`)
          .limit(1)
        if (tasks && tasks[0]) {
          matchedTaskId = tasks[0].id
          matchedTaskTitle = tasks[0].title
        }
      }

      ctx.clientActions.push({
        type: 'start_pomodoro',
        minutes,
        taskId: matchedTaskId,
        taskTitle: matchedTaskTitle,
      })
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'pomodoro',
        kind: 'client',
        status: 'executed',
        summary: `Đã bật Pomodoro Focus ${minutes} phút`,
        detail: matchedTaskTitle ? `Gắn với: ${matchedTaskTitle}` : 'Phiên tập trung tự do',
      })
      return {
        ok: true,
        client_action: 'start_pomodoro',
        minutes,
        linked_task: matchedTaskTitle,
      }
    }

    case 'pause_pomodoro': {
      ctx.clientActions.push({ type: 'pause_pomodoro' })
      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'pomodoro',
        kind: 'client',
        status: 'executed',
        summary: 'Đã tạm dừng đồng hồ Pomodoro',
      })
      return { ok: true, client_action: 'pause_pomodoro' }
    }

    case 'get_focus_stats': {
      const sevenDaysAgo = new Date(ctx.now.getTime() - 6 * 86_400_000)
      const sevenDayKey = getVietnamDateParts(sevenDaysAgo).dateKey

      const [sessionsRes, settingsRes] = await Promise.all([
        ctx.supabase
          .from('pomodoro_sessions')
          .select('actual_minutes, date_key, category_snapshot')
          .eq('user_id', ctx.userId)
          .eq('mode', 'focus')
          .gte('date_key', sevenDayKey),
        ctx.supabase
          .from('user_settings')
          .select('daily_focus_goal_minutes')
          .eq('user_id', ctx.userId)
          .maybeSingle(),
      ])

      const rows = sessionsRes.data ?? []
      const todayMinutes = rows
        .filter((s) => s.date_key === ctx.todayKey)
        .reduce((sum, s) => sum + Number(s.actual_minutes ?? 0), 0)
      const todaySessions = rows.filter((s) => s.date_key === ctx.todayKey).length
      const weekMinutes = rows.reduce((sum, s) => sum + Number(s.actual_minutes ?? 0), 0)
      const dailyGoal = Number(settingsRes.data?.daily_focus_goal_minutes ?? 60)

      ctx.toolActions.push({
        id: actionId,
        tool: name,
        domain: 'pomodoro',
        kind: 'read',
        status: 'executed',
        summary: `Thống kê Focus: ${todayMinutes}/${dailyGoal} phút hôm nay`,
        detail: `7 ngày gần nhất: ${weekMinutes} phút (${rows.length} phiên)`,
      })
      return {
        today_minutes: todayMinutes,
        today_sessions: todaySessions,
        daily_goal_minutes: dailyGoal,
        remaining_for_goal: Math.max(0, dailyGoal - todayMinutes),
        last_7_days_minutes: weekMinutes,
        last_7_days_sessions: rows.length,
      }
    }

    default:
      return { error: `Tool không được hỗ trợ: ${name}` }
  }
}

class GeminiApiError extends Error {
  public readonly code: string
  public readonly status: number
  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

interface GeminiCallResult {
  content: GeminiContent
  groundingSources: WebGroundingSource[]
  webSearchQueries: string[]
}

async function callGemini(
  apiKey: string,
  model: string,
  systemText: string,
  contents: GeminiContent[],
  mode: 'tools' | 'google_search' | 'none',
): Promise<GeminiCallResult> {
  const payload: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: systemText }],
    },
    contents,
    generationConfig: {
      temperature: mode === 'google_search' ? 0.35 : 0.25,
    },
  }

  // Gemini REST API separates google_search grounding from custom functionDeclarations
  if (mode === 'tools') {
    payload.tools = [{ functionDeclarations: TOOL_DECLARATIONS }]
    payload.toolConfig = { functionCallingConfig: { mode: 'AUTO' } }
  } else if (mode === 'google_search') {
    payload.tools = [{ google_search: {} }]
  }

  const res = await fetch(buildGeminiEndpoint(model), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    const cleanMsg = extractCleanGeminiErrorMessage(errText)
    const lower = `${errText} ${cleanMsg}`.toLowerCase()
    if (
      res.status === 401 ||
      res.status === 403 ||
      (res.status === 400 && (lower.includes('api key') || lower.includes('api_key_invalid')))
    ) {
      throw new GeminiApiError(
        'Gemini API Key cá nhân không hợp lệ hoặc đã bị thu hồi. Hãy bấm icon chìa khóa để kiểm tra hoặc dán key mới.',
        'INVALID_USER_API_KEY',
        401,
      )
    }
    if (res.status === 404 || lower.includes('not_found') || lower.includes('is not found')) {
      throw new GeminiApiError(
        `Model "${model}" không khả dụng trên Gemini API (404). Hãy bấm icon chìa khóa để chọn model khác (mặc định: ${DEFAULT_GEMINI_MODEL}).`,
        'MODEL_NOT_FOUND',
        404,
      )
    }
    if (res.status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
      throw new GeminiApiError(
        'API Key Gemini của bạn đang chạm giới hạn tần suất (429). Vui lòng chờ ít phút hoặc đổi sang model nhẹ hơn.',
        'RATE_LIMITED',
        429,
      )
    }
    throw new GeminiApiError(
      `Gemini API báo lỗi (${res.status}): ${cleanMsg}`,
      'GEMINI_UPSTREAM_ERROR',
      502,
    )
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: GeminiContent
      groundingMetadata?: {
        webSearchQueries?: unknown
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>
      }
    }>
  }

  const candidate = json.candidates?.[0]
  const content = candidate?.content
  const rawChunks = candidate?.groundingMetadata?.groundingChunks ?? []
  const seenUrls = new Set<string>()
  const groundingSources: WebGroundingSource[] = []
  for (const chunk of rawChunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : ''
    if (!uri || !/^https?:\/\//i.test(uri) || seenUrls.has(uri)) continue
    seenUrls.add(uri)
    const rawTitle = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : ''
    let fallbackHost = uri
    try {
      fallbackHost = new URL(uri).hostname.replace(/^www\./, '')
    } catch {
      // Keep raw uri
    }
    groundingSources.push({
      title: (rawTitle || fallbackHost).slice(0, 80),
      url: uri,
    })
    if (groundingSources.length >= 6) break
  }

  const webSearchQueries = Array.isArray(candidate?.groundingMetadata?.webSearchQueries)
    ? (candidate.groundingMetadata.webSearchQueries as unknown[])
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 4)
    : []

  if (!content || !Array.isArray(content.parts)) {
    return {
      content: { role: 'model', parts: [{ text: 'Mình chưa nhận được phản hồi hợp lệ từ Gemini.' }] },
      groundingSources,
      webSearchQueries,
    }
  }
  return { content, groundingSources, webSearchQueries }
}

function extractVisibleText(content: GeminiContent): string {
  return content.parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .trim()
}

async function handleConfirmAction(
  supabase: SupabaseClient,
  userId: string,
  body: Record<string, unknown>,
): Promise<Response> {
  const messageId = typeof body.messageId === 'string' ? body.messageId.trim() : ''
  const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : ''
  const decision = body.decision === 'confirm' ? 'confirm' : 'cancel'

  if (!messageId || !actionId) {
    return jsonResponse({ error: 'Thiếu messageId hoặc actionId.' }, 400)
  }

  const { data: msg, error: fetchErr } = await supabase
    .from('agent_messages')
    .select('id, tool_actions')
    .eq('id', messageId)
    .eq('user_id', userId)
    .maybeSingle()

  if (fetchErr || !msg) {
    return jsonResponse({ error: 'Không tìm thấy tin nhắn cần xác nhận.' }, 404)
  }

  const actions = Array.isArray(msg.tool_actions)
    ? (msg.tool_actions as AgentToolAction[])
    : []
  const idx = actions.findIndex((a) => a.id === actionId)
  if (idx === -1) {
    return jsonResponse({ error: 'Không tìm thấy hành động cần xác nhận.' }, 404)
  }

  const targetAction = { ...actions[idx] }
  if (targetAction.status !== 'pending_confirmation') {
    return jsonResponse({ ok: true, action: targetAction, mutatedDomains: [] })
  }

  const mutatedDomains: AgentDomain[] = []

  if (decision === 'cancel') {
    targetAction.status = 'cancelled'
    targetAction.summary = targetAction.summary.replace(/^Chờ xác nhận xóa/, 'Đã hủy xóa')
  } else {
    if (!targetAction.targetId) {
      return jsonResponse({ error: 'Thiếu ID đối tượng cần xóa.' }, 400)
    }
    if (targetAction.tool === 'delete_calendar_event') {
      const { error: delErr } = await supabase
        .from('calendar_events')
        .delete()
        .eq('id', targetAction.targetId)
        .eq('user_id', userId)
      if (delErr) return jsonResponse({ error: delErr.message }, 500)
      mutatedDomains.push('calendar')
      targetAction.status = 'confirmed'
      targetAction.summary = targetAction.summary.replace(/^Chờ xác nhận xóa/, 'Đã xóa')
    } else if (targetAction.tool === 'delete_task') {
      const { error: delErr } = await supabase
        .from('tasks')
        .delete()
        .eq('id', targetAction.targetId)
        .eq('user_id', userId)
      if (delErr) return jsonResponse({ error: delErr.message }, 500)
      mutatedDomains.push('todo')
      targetAction.status = 'confirmed'
      targetAction.summary = targetAction.summary.replace(/^Chờ xác nhận xóa/, 'Đã xóa')
    } else {
      return jsonResponse({ error: 'Loại hành động không hỗ trợ xác nhận xóa.' }, 400)
    }
  }

  const nextActions = actions.map((a, i) => (i === idx ? targetAction : a))
  await supabase
    .from('agent_messages')
    .update({ tool_actions: nextActions })
    .eq('id', messageId)
    .eq('user_id', userId)

  return jsonResponse({ ok: true, action: targetAction, toolActions: nextActions, mutatedDomains })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const authHeader = req.headers.get('Authorization')
  const jwt = authHeader?.replace(/^Bearer\s+/i, '').trim() ?? ''
  if (!authHeader || !authHeader.startsWith('Bearer ') || !jwt) {
    return jsonResponse({ error: 'Thiếu token xác thực (Authorization).' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ error: 'Thiếu cấu hình SUPABASE_URL / SUPABASE_ANON_KEY.' }, 500)
  }

  // Strictly user-scoped client: EVERY query enforces PostgreSQL RLS for this JWT user
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: `Bearer ${jwt}` },
    },
  })

  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser(jwt)

  if (authErr || !user) {
    return jsonResponse({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }, 401)
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return jsonResponse({ error: 'JSON body không hợp lệ.' }, 400)
  }

  if (body.mode === 'confirm_action') {
    return await handleConfirmAction(supabase, user.id, body)
  }

  const userMessageText = typeof body.message === 'string' ? body.message.trim() : ''
  if (!userMessageText) {
    return jsonResponse({ error: 'Vui lòng nhập nội dung cho AI Agent.' }, 400)
  }

  // Strict BYOK: require each user's own personal Gemini API key via x-user-gemini-key (no shared server fallback)
  const apiKey = (req.headers.get('x-user-gemini-key') ?? '').trim()
  if (!apiKey) {
    return jsonResponse(
      {
        error: 'Vui lòng nhập Gemini API Key cá nhân miễn phí để kích hoạt Hub Agent.',
        code: 'MISSING_USER_API_KEY',
      },
      400,
    )
  }
  const keySource = 'user' as const
  const activeModel = sanitizeGeminiModel(
    req.headers.get('x-user-gemini-model') ?? body.model,
  )
  const webSearchEnabled = Boolean(body.webSearch)
  const hasWorkspaceMention = /@(?:calendar|todo|pomodoro|study|scratchpad)\b/i.test(userMessageText)

  // Load recent conversation history for context and ensure strict alternating user/model turns
  const { data: historyRows } = await supabase
    .from('agent_messages')
    .select('role, content')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(10)

  const recentHistory: GeminiContent[] = []
  for (const r of (historyRows ?? []).reverse()) {
    const text = typeof r.content === 'string' ? r.content.trim() : ''
    if (!text) continue
    const role: 'user' | 'model' = r.role === 'assistant' ? 'model' : 'user'
    if (recentHistory.length === 0 && role !== 'user') continue
    const prev = recentHistory[recentHistory.length - 1]
    if (prev && prev.role === role) {
      prev.parts.push({ text })
    } else {
      recentHistory.push({ role, parts: [{ text }] })
    }
  }
  // Ensure history ends on a model turn before appending the new user message
  while (recentHistory.length > 0 && recentHistory[recentHistory.length - 1].role === 'user') {
    recentHistory.pop()
  }

  const now = new Date()
  const vnToday = getVietnamDateParts(now)
  const systemInstruction = [
    'Bạn là Hub Agent — trợ lý AI thông minh được tích hợp trực tiếp trong không gian làm việc Orbit.',
    buildVietnamCalendarReference(now),
    'Nguyên tắc hoạt động:',
    '1. Khi người dùng nhắc tới @calendar, @todo, @pomodoro, @study, @scratchpad hoặc yêu cầu xem/tạo/sửa/xóa dữ liệu, HÃY CHỦ ĐỘNG GỌI TOOL phù hợp thay vì chỉ hướng dẫn chay.',
    '2. Bạn có thể gọi nhiều tool liên tiếp trong 1 lượt (tối đa 5 bước), ví dụ kiểm tra lịch trống rồi tạo sự kiện và tạo thêm task liên quan.',
    '3. Luôn sử dụng chuẩn thời gian ISO 8601 có múi giờ +07:00 cho start_at/end_at (vd: 2026-12-19T20:00:00+07:00) và YYYY-MM-DD cho due_date/deadline.',
    '4. Trước khi gọi delete_calendar_event hoặc delete_task, nếu chưa biết ID chính xác thì phải gọi list_* để tìm đúng ID. Các lệnh xóa sẽ tự chuyển sang trạng thái chờ người dùng bấm Xác nhận — hãy nhắc ngắn gọn người dùng bấm Xác nhận xóa trên thẻ hành động.',
    '5. Trả lời tiếng Việt tự nhiên, súc tích, rõ ràng, trình bày gọn gàng.',
  ].join('\n')

  const contents: GeminiContent[] = [
    ...recentHistory,
    { role: 'user', parts: [{ text: userMessageText }] },
  ]

  const toolCtx: ToolExecutionContext = {
    supabase,
    userId: user.id,
    now,
    todayKey: vnToday.dateKey,
    toolActions: [],
    clientActions: [],
    mutatedDomains: new Set<AgentDomain>(),
  }

  let finalText = ''

  try {
    if (webSearchEnabled) {
      const searchSystemInstruction = [
        'Bạn là Hub Agent — trợ lý AI thông minh trong Orbit, đang bật chế độ Tìm kiếm web trực tiếp (Google Search Grounding).',
        buildVietnamCalendarReference(now),
        'Hãy tra cứu thông tin mới nhất trên Internet bằng Google Search, tổng hợp chính xác, ngắn gọn, trình bày rõ ràng bằng Markdown (dùng danh sách, bảng biểu hoặc code block khi phù hợp) bằng tiếng Việt.',
      ].join('\n')

      const searchRes = await callGemini(
        apiKey,
        activeModel,
        searchSystemInstruction,
        contents,
        'google_search',
      )
      const groundedText = extractVisibleText(searchRes.content)

      toolCtx.toolActions.push({
        id: crypto.randomUUID(),
        tool: 'google_search',
        domain: 'web',
        kind: 'read',
        status: 'executed',
        summary:
          searchRes.groundingSources.length > 0
            ? `Đã tìm kiếm web (${searchRes.groundingSources.length} nguồn tham khảo)`
            : 'Đã tra cứu web qua Google Search',
        detail:
          searchRes.webSearchQueries.length > 0
            ? `Từ khóa: ${searchRes.webSearchQueries.join(' • ')}`
            : undefined,
        sources: searchRes.groundingSources,
      })

      if (!hasWorkspaceMention) {
        finalText = groundedText
      } else {
        // Phase 2: user enabled Web Search AND tagged a workspace tool (@calendar/@todo/@study/@scratchpad/@pomodoro)
        const toolContents: GeminiContent[] = [
          ...recentHistory,
          {
            role: 'user',
            parts: [
              {
                text: `${userMessageText}\n\n[Kết quả tra cứu web trực tiếp vừa thu được để bạn tham khảo và thực thi công cụ Orbit nếu cần]:\n${groundedText}`,
              },
            ],
          },
        ]

        for (let step = 0; step < MAX_TOOL_STEPS; step++) {
          const { content: modelContent } = await callGemini(
            apiKey,
            activeModel,
            systemInstruction,
            toolContents,
            'tools',
          )
          const fnCalls = modelContent.parts
            .map((p) => p.functionCall)
            .filter((fc): fc is NonNullable<GeminiPart['functionCall']> => Boolean(fc?.name))

          if (fnCalls.length === 0) {
            finalText = extractVisibleText(modelContent)
            break
          }

          toolContents.push(modelContent)
          const responseParts: GeminiPart[] = []
          for (const fc of fnCalls) {
            const result = await executeToolCall(fc.name, fc.args ?? {}, toolCtx)
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: { result },
              },
            })
          }
          toolContents.push({ role: 'user', parts: responseParts })

          if (step === MAX_TOOL_STEPS - 1) {
            const { content: synthesis } = await callGemini(
              apiKey,
              activeModel,
              systemInstruction,
              toolContents,
              'none',
            )
            finalText = extractVisibleText(synthesis)
          }
        }
      }
    } else {
      for (let step = 0; step < MAX_TOOL_STEPS; step++) {
        const { content: modelContent } = await callGemini(
          apiKey,
          activeModel,
          systemInstruction,
          contents,
          'tools',
        )
        const fnCalls = modelContent.parts
          .map((p) => p.functionCall)
          .filter((fc): fc is NonNullable<GeminiPart['functionCall']> => Boolean(fc?.name))

        if (fnCalls.length === 0) {
          finalText = extractVisibleText(modelContent)
          break
        }

        // Preserve exact model content (including thoughtSignature if present)
        contents.push(modelContent)

        const responseParts: GeminiPart[] = []
        for (const fc of fnCalls) {
          const result = await executeToolCall(fc.name, fc.args ?? {}, toolCtx)
          responseParts.push({
            functionResponse: {
              name: fc.name,
              response: { result },
            },
          })
        }
        contents.push({ role: 'user', parts: responseParts })

        if (step === MAX_TOOL_STEPS - 1) {
          const { content: synthesis } = await callGemini(
            apiKey,
            activeModel,
            systemInstruction,
            contents,
            'none',
          )
          finalText = extractVisibleText(synthesis)
        }
      }
    }

    if (!finalText) {
      finalText =
        toolCtx.toolActions.length > 0
          ? 'Mình đã thực hiện các thao tác trên cho bạn.'
          : 'Mình đã tiếp nhận yêu cầu của bạn.'
    }
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return jsonResponse({ error: err.message, code: err.code }, err.status)
    }
    const errMsg = err instanceof Error ? err.message : 'Lỗi không xác định khi gọi Gemini.'
    return jsonResponse({ error: errMsg, code: 'GEMINI_UPSTREAM_ERROR' }, 502)
  }

  const userCreatedAt = new Date().toISOString()
  const assistantCreatedAt = new Date(Date.now() + 5).toISOString()

  const { data: insertedUserMsg, error: userInsertErr } = await supabase
    .from('agent_messages')
    .insert({
      user_id: user.id,
      role: 'user',
      content: userMessageText.slice(0, 4000),
      tool_actions: [],
      created_at: userCreatedAt,
    })
    .select('id, role, content, tool_actions, created_at')
    .single()

  if (userInsertErr) {
    return jsonResponse({ error: `Không thể lưu tin nhắn: ${userInsertErr.message}` }, 500)
  }

  const { data: insertedAssistantMsg, error: asstInsertErr } = await supabase
    .from('agent_messages')
    .insert({
      user_id: user.id,
      role: 'assistant',
      content: finalText,
      tool_actions: toolCtx.toolActions,
      created_at: assistantCreatedAt,
    })
    .select('id, role, content, tool_actions, created_at')
    .single()

  if (asstInsertErr) {
    return jsonResponse({ error: `Không thể lưu phản hồi Agent: ${asstInsertErr.message}` }, 500)
  }

  return jsonResponse({
    userMessage: insertedUserMsg,
    assistantMessage: insertedAssistantMsg,
    toolActions: toolCtx.toolActions,
    clientActions: toolCtx.clientActions,
    mutatedDomains: Array.from(toolCtx.mutatedDomains),
    keySource,
    model: activeModel,
  })
})
