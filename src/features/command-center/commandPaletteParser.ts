import type { NavTab } from '@/db/types'
import { formatReminderLabel } from '@/features/calendar/calendarUtils'

// ---------------------------------------------------------------------------
// 1. Safe Recursive-Descent Math Calculator (Zero eval / Function)
// ---------------------------------------------------------------------------

export interface MathEvalResult {
  expression: string
  value: number
  formatted: string
  rawCopyValue: string
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }

function tokenizeMath(raw: string): Token[] | null {
  const normalized = raw
    .trim()
    .replace(/[×xX](?=\s*[\d(])/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
  if (!normalized || normalized.length > 160) return null
  // Must contain at least one arithmetic operator so plain years/numbers don't hijack Task input
  if (!/[+\-*/%^]/.test(normalized)) return null
  // Reject invalid characters
  if (/[^0-9.+\-*/%^()\s]/.test(normalized)) return null

  const tokens: Token[] = []
  let i = 0
  while (i < normalized.length) {
    const ch = normalized[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let start = i
      let dots = 0
      while (i < normalized.length && ((normalized[i] >= '0' && normalized[i] <= '9') || normalized[i] === '.')) {
        if (normalized[i] === '.') dots++
        if (dots > 1) return null
        i++
      }
      const num = Number(normalized.slice(start, i))
      if (!Number.isFinite(num)) return null
      tokens.push({ type: 'num', value: num })
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i++
      continue
    }
    return null
  }

  return tokens.length >= 3 ? tokens : null
}

export function evaluateMathExpression(raw: string): MathEvalResult | null {
  const tokens = tokenizeMath(raw)
  if (!tokens) return null

  let pos = 0

  function parseExpression(): number {
    let left = parseTerm()
    while (pos < tokens!.length) {
      const tok = tokens![pos]
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        pos++
        const right = parseTerm()
        left = tok.value === '+' ? left + right : left - right
      } else {
        break
      }
    }
    return left
  }

  function parseTerm(): number {
    let left = parsePower()
    while (pos < tokens!.length) {
      const tok = tokens![pos]
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
        pos++
        const right = parsePower()
        if ((tok.value === '/' || tok.value === '%') && right === 0) {
          return Number.NaN
        }
        left =
          tok.value === '*'
            ? left * right
            : tok.value === '/'
              ? left / right
              : left % right
      } else {
        break
      }
    }
    return left
  }

  function parsePower(): number {
    const base = parseUnary()
    if (pos < tokens!.length) {
      const tok = tokens![pos]
      if (tok.type === 'op' && tok.value === '^') {
        pos++
        const exp = parsePower()
        return Math.pow(base, exp)
      }
    }
    return base
  }

  function parseUnary(): number {
    const tok = tokens![pos]
    if (!tok) return Number.NaN
    if (tok.type === 'op' && tok.value === '+') {
      pos++
      return parseUnary()
    }
    if (tok.type === 'op' && tok.value === '-') {
      pos++
      return -parseUnary()
    }
    if (tok.type === 'lparen') {
      pos++
      const val = parseExpression()
      if (tokens![pos]?.type !== 'rparen') return Number.NaN
      pos++
      return val
    }
    if (tok.type === 'num') {
      pos++
      return tok.value
    }
    return Number.NaN
  }

  const value = parseExpression()
  if (pos !== tokens.length || !Number.isFinite(value)) return null

  const rounded = Math.round(value * 1_000_000) / 1_000_000
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 6,
  }).format(rounded)

  return {
    expression: raw.trim(),
    value: rounded,
    formatted,
    rawCopyValue: String(rounded),
  }
}

// ---------------------------------------------------------------------------
// 2. Quick Commands: `pomo <minutes>`, `> <theme>`, `/go <tab>`
// ---------------------------------------------------------------------------

export interface PomoCommandMatch {
  minutes: number | null // null when user just typed "pomo"
}

export function parsePomoCommand(raw: string): PomoCommandMatch | null {
  const trimmed = raw.trim().toLowerCase()
  const m = /^(?:pomo|pomodoro)(?:\s+(\d{1,3})\s*(?:p|m|min|phut|phút)?)?$/i.exec(trimmed)
  if (!m) return null
  if (!m[1]) return { minutes: null }
  const mins = Number(m[1])
  if (!Number.isFinite(mins) || mins < 1 || mins > 180) return null
  return { minutes: Math.round(mins) }
}

export function parseThemeCommand(raw: string): { query: string } | null {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('>')) return null
  return { query: trimmed.slice(1).trim().toLowerCase() }
}

export interface GoTarget {
  id: NavTab | 'wrapped'
  label: string
  hint: string
  aliases: string[]
}

export const GO_TARGETS: GoTarget[] = [
  {
    id: 'dashboard',
    label: 'Tổng quan (Dashboard)',
    hint: 'HUD & Truy cập nhanh',
    aliases: ['dashboard', 'home', 'tong quan', 'hud', 'command', 'clean'],
  },
  {
    id: 'calendar',
    label: 'Lịch (Calendar)',
    hint: 'Tuần / Tháng / Tự xếp lịch',
    aliases: ['calendar', 'lich', 'cal', 'su kien', 'event'],
  },
  {
    id: 'todo',
    label: 'Nhiệm vụ (To-do List)',
    hint: 'Danh sách & Kanban P1–P4',
    aliases: ['todo', 'task', 'tasks', 'nhiem vu', 'viec', 'inbox'],
  },
  {
    id: 'pomodoro',
    label: 'Pomodoro Timer',
    hint: 'Đồng hồ Focus & Âm thanh nền',
    aliases: ['pomodoro', 'pomo', 'focus', 'timer', 'dong ho'],
  },
  {
    id: 'study',
    label: 'Học tập (Study Tracker)',
    hint: 'Môn học, đồ án & Deadline',
    aliases: ['study', 'hoc tap', 'mon hoc', 'do an', 'course'],
  },
  {
    id: 'collab',
    label: 'Học chung / Nhóm',
    hint: 'Phòng Co-Focus & Đồ án nhóm',
    aliases: ['collab', 'nhom', 'hoc chung', 'team', 'room', 'phong', 'kanban'],
  },
  {
    id: 'telemetry',
    label: 'Thống kê (Telemetry)',
    hint: 'Heatmap 12 tuần & Streak',
    aliases: ['telemetry', 'thong ke', 'analytics', 'heatmap', 'streak'],
  },
  {
    id: 'ai',
    label: 'AI Workbench',
    hint: 'Quota & Prompt Staging',
    aliases: ['ai', 'workbench', 'quota', 'prompt', 'chatgpt', 'gemini'],
  },
  {
    id: 'scratchpad',
    label: 'Ghi chú nhanh (Scratchpad)',
    hint: 'Dán nhanh link & code',
    aliases: ['scratchpad', 'ghi chu', 'note', 'notes'],
  },
  {
    id: 'wrapped',
    label: 'Tổng kết tuần (Weekly Wrapped)',
    hint: 'Thẻ đồ họa & Tải ảnh PNG',
    aliases: ['wrapped', 'tong ket', 'weekly', 'tuan', 'png', 'review'],
  },
  {
    id: 'settings',
    label: 'Cài đặt (Settings)',
    hint: 'Tài khoản, Backup & Theme',
    aliases: ['settings', 'cai dat', 'config', 'account', 'backup'],
  },
]

function foldVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}

export function parseGoCommand(raw: string): { query: string; matches: GoTarget[] } | null {
  const trimmed = raw.trim()
  if (!/^\/go(?:\s|$)/i.test(trimmed)) return null
  const q = foldVi(trimmed.replace(/^\/go/i, ''))
  const matches = !q
    ? GO_TARGETS
    : GO_TARGETS.filter(
        (t) =>
          foldVi(t.label).includes(q) ||
          t.aliases.some((a) => foldVi(a).includes(q) || q.includes(foldVi(a))),
      )
  return { query: q, matches }
}

// ---------------------------------------------------------------------------
// 3. Natural-Language Vietnamese Calendar Event Parser
// ---------------------------------------------------------------------------

export interface NaturalCalendarEventMatch {
  title: string
  startDate: Date
  endDate: Date
  startAtIso: string
  endAtIso: string
  dateLabel: string
  timeRangeLabel: string
  reminders: number[]
  reminderLabels: string[]
}

function adjustHourForPeriod(hour: number, period: string | undefined): number {
  if (!period) return hour
  const p = foldVi(period)
  if (p === 'sang' && hour === 12) return 0
  if ((p === 'chieu' || p === 'toi' || p === 'dem') && hour >= 1 && hour <= 11) {
    return hour + 12
  }
  if (p === 'trua' && hour >= 1 && hour <= 5) {
    return hour + 12
  }
  return hour
}

function nextWeekdayOffset(nowWeekday: number, targetWeekday: number, allowSameDay: boolean): number {
  let diff = (targetWeekday - nowWeekday + 7) % 7
  if (diff === 0 && !allowSameDay) diff = 7
  return diff
}

/**
 * Parses Vietnamese natural-language event sentences containing an explicit clock time, e.g.:
 * - "Học vi xử lý 19h30 mai báo trước 15p"
 * - "Họp nhóm 14:00 thứ 6"
 * - "Chạy bộ 6h sáng ngày mai nhắc trước 10 phút"
 * - "Review code 14h-16h 25/12 báo trước 30p"
 */
export function parseNaturalCalendarEvent(
  raw: string,
  now: Date = new Date(),
): NaturalCalendarEventMatch | null {
  const trimmed = raw.trim()
  if (trimmed.length < 4) return null
  // Do not conflict with quick commands or explicit task-syntax markers
  if (trimmed.startsWith('>') || trimmed.startsWith('/') || /^(?:pomo|pomodoro)\b/i.test(trimmed)) {
    return null
  }

  let working = trimmed

  // 1. Parse optional reminder phrase first (so "15p" doesn't collide with time)
  const reminders: number[] = []
  const remRegex =
    /(?:báo|bao|nhắc|nhac)\s*(?:trước|truoc)?\s*(\d{1,3})\s*(phút|phut|p|giờ|gio|tiếng|tieng|h|ngày|ngay|d)\b/gi
  working = working.replace(remRegex, (_full, numStr: string, unitRaw: string) => {
    const val = Number(numStr)
    const u = foldVi(unitRaw)
    if (Number.isFinite(val) && val >= 0) {
      let mins = val
      if (u === 'h' || u === 'gio' || u === 'tieng') mins = val * 60
      else if (u === 'd' || u === 'ngay') mins = val * 1440
      if (mins <= 43200 && !reminders.includes(mins)) reminders.push(mins)
    }
    return ' '
  })

  if (/(?:báo|bao|nhắc|nhac)?\s*(?:đúng giờ|dung gio)\b/i.test(working)) {
    if (!reminders.includes(0)) reminders.push(0)
    working = working.replace(/(?:báo|bao|nhắc|nhac)?\s*(?:đúng giờ|dung gio)\b/gi, ' ')
  }

  // 2. Parse mandatory time (single time or range: 19h30, 14:00, 7h tối, 14h-16h, 19h30 - 21h)
  const timeRangeRegex =
    /(?:(?:vào|vao|lúc|luc)\s+)?(\d{1,2})\s*(?:h|g|:)\s*(\d{2})?(?:\s*(?:[-–]|đến|den|tới|toi)\s*(\d{1,2})\s*(?:h|g|:)\s*(\d{2})?)?(?:\s*(sáng|sang|trưa|trua|chiều|chieu|tối|toi|đêm|dem))?\b/i

  const timeMatch = timeRangeRegex.exec(working)
  if (!timeMatch) return null

  const rawStartH = Number(timeMatch[1])
  const rawStartM = timeMatch[2] ? Number(timeMatch[2]) : 0
  const period = timeMatch[5]
  if (rawStartH < 0 || rawStartH > 23 || rawStartM < 0 || rawStartM > 59) return null

  const startHour = adjustHourForPeriod(rawStartH, period)
  const startMinute = rawStartM
  if (startHour > 23) return null

  let endHour: number | null = null
  let endMinute = 0
  if (timeMatch[3]) {
    const rawEndH = Number(timeMatch[3])
    const rawEndM = timeMatch[4] ? Number(timeMatch[4]) : 0
    if (rawEndH >= 0 && rawEndH <= 23 && rawEndM >= 0 && rawEndM <= 59) {
      endHour = adjustHourForPeriod(rawEndH, period)
      endMinute = rawEndM
    }
  }

  working =
    working.slice(0, timeMatch.index) +
    ' ' +
    working.slice(timeMatch.index + timeMatch[0].length)

  // 3. Parse optional explicit date (ngày mai, mai, hôm nay, mốt, thứ 2..7, CN, dd/mm)
  let targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let hasExplicitDate = false

  const explicitDatePatterns: Array<{
    regex: RegExp
    apply: (m: RegExpExecArray) => Date | null
  }> = [
    {
      regex: /\b(?:ngày\s+mai|ngay\s+mai|mai)\b/i,
      apply: () => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
    },
    {
      regex: /\b(?:ngày\s+kia|ngay\s+kia|ngày\s+mốt|ngay\s+mot|mốt|mot)\b/i,
      apply: () => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2),
    },
    {
      regex: /\b(?:hôm\s+nay|hom\s+nay)\b/i,
      apply: () => new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    },
    {
      regex: /\b(?:chủ\s+nhật|chu\s+nhat|cn)\b/i,
      apply: () => {
        const startCandToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          startHour,
          startMinute,
        )
        const offset = nextWeekdayOffset(now.getDay(), 0, startCandToday.getTime() > now.getTime())
        return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
      },
    },
    {
      regex: /\b(?:thứ|thu|t)\s*([2-7])\b/i,
      apply: (m) => {
        const jsWeekday = Number(m[1]) - 1 // T2 -> 1 .. T7 -> 6
        const startCandToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          startHour,
          startMinute,
        )
        const offset = nextWeekdayOffset(
          now.getDay(),
          jsWeekday,
          startCandToday.getTime() > now.getTime(),
        )
        return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
      },
    },
    {
      regex: /\b(?:ngày\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/i,
      apply: (m) => {
        const dd = Number(m[1])
        const mm = Number(m[2])
        if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return null
        let yyyy = m[3] ? Number(m[3]) : now.getFullYear()
        const cand = new Date(yyyy, mm - 1, dd)
        if (!m[3] && cand.getTime() < new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) {
          yyyy += 1
        }
        return new Date(yyyy, mm - 1, dd)
      },
    },
  ]

  for (const pat of explicitDatePatterns) {
    const dm = pat.regex.exec(working)
    if (dm) {
      const resolved = pat.apply(dm)
      if (resolved) {
        targetDate = resolved
        hasExplicitDate = true
        working = working.slice(0, dm.index) + ' ' + working.slice(dm.index + dm[0].length)
        break
      }
    }
  }

  // Clean trailing/leading Vietnamese prepositions left behind after removing date/time
  const title = working
    .replace(/\b(?:vào|vao|lúc|luc|ngày|ngay)\s*$/i, '')
    .replace(/^\s*(?:tạo lịch|tao lich|lịch|lich|sự kiện|su kien)\s*:?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  if (!title) return null

  const startDate = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
    startHour,
    startMinute,
    0,
    0,
  )

  // If no explicit date was given and the time already passed today, schedule for tomorrow
  if (!hasExplicitDate && startDate.getTime() <= now.getTime()) {
    startDate.setDate(startDate.getDate() + 1)
  }

  let endDate: Date
  if (endHour !== null) {
    endDate = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      endHour,
      endMinute,
      0,
      0,
    )
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(startDate.getTime() + 60 * 60_000)
    }
  } else {
    endDate = new Date(startDate.getTime() + 60 * 60_000)
  }

  const finalReminders = reminders.length > 0 ? reminders.sort((a, b) => a - b) : [10]
  const fmtHHMM = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const dateLabel = startDate.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })

  return {
    title,
    startDate,
    endDate,
    startAtIso: startDate.toISOString(),
    endAtIso: endDate.toISOString(),
    dateLabel,
    timeRangeLabel: `${fmtHHMM(startDate)} – ${fmtHHMM(endDate)}`,
    reminders: finalReminders,
    reminderLabels: finalReminders.map(formatReminderLabel),
  }
}
