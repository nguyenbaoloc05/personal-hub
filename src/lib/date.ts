const MS_PER_DAY = 86_400_000

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function getTodayKey(): string {
  return toLocalDateKey(new Date())
}

export function addDaysToKey(dateKey: string, days: number): string {
  const d = parseDateKey(dateKey)
  d.setDate(d.getDate() + days)
  return toLocalDateKey(d)
}

export function getTomorrowKey(): string {
  return addDaysToKey(getTodayKey(), 1)
}

/** Monday-first start of current week (YYYY-MM-DD) */
export function getStartOfWeekKey(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const day = d.getDay() // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diffToMonday)
  return toLocalDateKey(d)
}

export function getLast7DaysKeys(): string[] {
  const today = getTodayKey()
  const keys: string[] = []
  for (let i = 6; i >= 0; i--) {
    keys.push(addDaysToKey(today, -i))
  }
  return keys
}

export function diffDaysFromToday(dateKey: string): number {
  const today = parseDateKey(getTodayKey())
  const target = parseDateKey(dateKey)
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY)
}

export function formatShortDate(dateKey: string | null): string {
  if (!dateKey) return 'Không hạn'
  const diff = diffDaysFromToday(dateKey)
  if (diff === 0) return 'Hôm nay'
  if (diff === 1) return 'Ngày mai'
  if (diff === -1) return 'Hôm qua'
  const d = parseDateKey(dateKey)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}`
}

export function formatWeekdayShort(dateKey: string): string {
  const d = parseDateKey(dateKey)
  const labels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
  return labels[d.getDay()] ?? ''
}

export interface CountdownInfo {
  label: string
  daysLeft: number | null
  status: 'none' | 'overdue' | 'today' | 'soon' | 'normal'
}

export function getCountdownInfo(dateKey: string | null): CountdownInfo {
  if (!dateKey) {
    return { label: 'Chưa đặt deadline', daysLeft: null, status: 'none' }
  }
  const days = diffDaysFromToday(dateKey)
  if (days < 0) {
    return {
      label: `Quá hạn ${Math.abs(days)} ngày`,
      daysLeft: days,
      status: 'overdue',
    }
  }
  if (days === 0) {
    return { label: 'Hạn hôm nay', daysLeft: 0, status: 'today' }
  }
  if (days <= 3) {
    return { label: `Còn ${days} ngày`, daysLeft: days, status: 'soon' }
  }
  return { label: `Còn ${days} ngày`, daysLeft: days, status: 'normal' }
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatMinutesHuman(minutes: number): string {
  const rounded = Math.round(minutes)
  if (rounded <= 0) return '0 phút'
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hours === 0) return `${mins} phút`
  if (mins === 0) return `${hours}g`
  return `${hours}g ${mins}p`
}
