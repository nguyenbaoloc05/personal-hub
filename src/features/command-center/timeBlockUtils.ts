import type { TimeBlock } from '@/db/types'
import { toLocalDateKey } from '@/lib/date'

export function parseHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 59, Math.max(0, Math.round(totalMinutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatClockSeconds(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
}

const WEEKDAYS_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]

export function formatFullDateVi(date: Date): string {
  const weekday = WEEKDAYS_VI[date.getDay()] ?? ''
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${weekday}, ${day}/${month}/${year}`
}

export function formatMinutesCountdown(minutesFloat: number): string {
  if (minutesFloat <= 0) return '0 phút'
  if (minutesFloat < 1) return '< 1 phút'
  const rounded = Math.ceil(minutesFloat)
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hours === 0) return `${mins} phút`
  if (mins === 0) return `${hours}g`
  return `${hours}g ${mins}p`
}

export interface NowNextState {
  todayBlocks: TimeBlock[]
  currentBlock: TimeBlock | null
  currentProgressPct: number
  currentRemainingMinutes: number
  nextBlock: TimeBlock | null
  minutesUntilNext: number
}

export function resolveNowAndNext(blocks: TimeBlock[], now: Date): NowNextState {
  const todayKey = toLocalDateKey(now)
  const todayBlocks = blocks
    .filter((b) => b.dateKey === todayKey)
    .sort((a, b) => {
      const startDiff = a.startTime.localeCompare(b.startTime)
      return startDiff !== 0 ? startDiff : a.endTime.localeCompare(b.endTime)
    })

  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60

  let currentBlock: TimeBlock | null = null
  let currentProgressPct = 0
  let currentRemainingMinutes = 0

  for (const block of todayBlocks) {
    const startMin = parseHHMMToMinutes(block.startTime)
    const endMin = parseHHMMToMinutes(block.endTime)
    if (startMin <= nowMinutes && nowMinutes < endMin) {
      currentBlock = block
      const total = Math.max(1, endMin - startMin)
      const elapsed = Math.max(0, nowMinutes - startMin)
      currentProgressPct = Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)))
      currentRemainingMinutes = Math.max(0, endMin - nowMinutes)
      break
    }
  }

  let nextBlock: TimeBlock | null = null
  let minutesUntilNext = 0

  for (const block of todayBlocks) {
    const startMin = parseHHMMToMinutes(block.startTime)
    if (startMin > nowMinutes) {
      nextBlock = block
      minutesUntilNext = Math.max(0, startMin - nowMinutes)
      break
    }
  }

  return {
    todayBlocks,
    currentBlock,
    currentProgressPct,
    currentRemainingMinutes,
    nextBlock,
    minutesUntilNext,
  }
}

export function getBlockStatus(
  block: TimeBlock,
  now: Date,
): 'live' | 'upcoming' | 'done' {
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  const startMin = parseHHMMToMinutes(block.startTime)
  const endMin = parseHHMMToMinutes(block.endTime)
  if (nowMinutes >= startMin && nowMinutes < endMin) return 'live'
  if (nowMinutes < startMin) return 'upcoming'
  return 'done'
}
