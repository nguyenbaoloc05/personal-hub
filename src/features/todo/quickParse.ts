import type { TaskCategory, TaskPriority } from '@/db/types'
import { getTodayKey, getTomorrowKey } from '@/lib/date'

export interface ParsedQuickTask {
  cleanTitle: string
  priority: TaskPriority | null
  category: TaskCategory | null
  dueDate: string | null
  hasDueDateToken: boolean
  tokens: string[]
}

const CATEGORY_ALIASES: Record<string, TaskCategory> = {
  hoctap: 'Học tập',
  ht: 'Học tập',
  study: 'Học tập',
  doan: 'Đồ án',
  da: 'Đồ án',
  project: 'Đồ án',
  congviec: 'Công việc',
  cv: 'Công việc',
  work: 'Công việc',
  canhan: 'Cá nhân',
  cn: 'Cá nhân',
  personal: 'Cá nhân',
}

const PRIORITY_ALIASES: Record<string, TaskPriority> = {
  '1': 'P1',
  p1: 'P1',
  '2': 'P2',
  p2: 'P2',
  '3': 'P3',
  p3: 'P3',
  '4': 'P4',
  p4: 'P4',
}

function normalizeTokenKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
}

function parseShortDateToken(tokenBody: string): string | null {
  const match = tokenBody.match(/^(\d{1,2})[/-](\d{1,2})$/)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null

  const now = new Date()
  let year = now.getFullYear()
  const candidate = new Date(year, month - 1, day)
  if (candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return null

  // If date is more than 180 days in the past, assume next year
  if (now.getTime() - candidate.getTime() > 180 * 86_400_000) {
    year += 1
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Lightweight inline quick-capture parser supporting:
 * - Priority: !1 / !p1 .. !4 / !p4
 * - Category: #hoctap, #doan, #congviec, #canhan (plus short aliases #ht #da #cv #cn)
 * - Due date: @homnay, @today, @mai, @tomorrow, @inbox, @dd/mm
 */
export function parseQuickTaskInput(rawInput: string): ParsedQuickTask {
  let priority: TaskPriority | null = null
  let category: TaskCategory | null = null
  let dueDate: string | null = null
  let hasDueDateToken = false
  const matchedTokens: string[] = []
  const keptParts: string[] = []

  const words = rawInput.trim().split(/\s+/).filter(Boolean)

  for (const word of words) {
    if (word.startsWith('!') && word.length >= 2) {
      const key = normalizeTokenKey(word.slice(1))
      const mapped = PRIORITY_ALIASES[key]
      if (mapped) {
        priority = mapped
        matchedTokens.push(word)
        continue
      }
    }

    if (word.startsWith('#') && word.length >= 2) {
      const key = normalizeTokenKey(word.slice(1))
      const mapped = CATEGORY_ALIASES[key]
      if (mapped) {
        category = mapped
        matchedTokens.push(word)
        continue
      }
    }

    if (word.startsWith('@') && word.length >= 2) {
      const body = normalizeTokenKey(word.slice(1))
      if (body === 'homnay' || body === 'today' || body === 'nay') {
        dueDate = getTodayKey()
        hasDueDateToken = true
        matchedTokens.push(word)
        continue
      }
      if (body === 'mai' || body === 'ngaymai' || body === 'tomorrow') {
        dueDate = getTomorrowKey()
        hasDueDateToken = true
        matchedTokens.push(word)
        continue
      }
      if (body === 'inbox' || body === 'none') {
        dueDate = null
        hasDueDateToken = true
        matchedTokens.push(word)
        continue
      }
      const parsedDate = parseShortDateToken(body)
      if (parsedDate) {
        dueDate = parsedDate
        hasDueDateToken = true
        matchedTokens.push(word)
        continue
      }
    }

    keptParts.push(word)
  }

  return {
    cleanTitle: keptParts.join(' ').trim(),
    priority,
    category,
    dueDate,
    hasDueDateToken,
    tokens: matchedTokens,
  }
}
