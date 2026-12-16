const VIETNAMESE_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i

export function buildCombinedPrompt(context: string, request: string): string {
  const ctx = context.trim()
  const req = request.trim()
  if (ctx && req) {
    return `### Context\n${ctx}\n\n### Yêu cầu\n${req}`
  }
  return ctx || req
}

export interface PromptTokenStats {
  chars: number
  words: number
  estimatedTokens: number
  enEstimate: number
  viEstimate: number
  hasVietnamese: boolean
  modeLabel: string
}

export function estimatePromptStats(text: string): PromptTokenStats {
  const chars = text.length
  const trimmed = text.trim()
  if (!trimmed) {
    return {
      chars: 0,
      words: 0,
      estimatedTokens: 0,
      enEstimate: 0,
      viEstimate: 0,
      hasVietnamese: false,
      modeLabel: 'Auto (EN ~4 / VI ~2.5)',
    }
  }

  const wordTokens = trimmed.split(/\s+/)
  const words = wordTokens.length

  let viChars = 0
  let nonViWordChars = 0

  for (const w of wordTokens) {
    if (VIETNAMESE_DIACRITIC_RE.test(w)) {
      viChars += w.length
    } else {
      nonViWordChars += w.length
    }
  }

  const whitespaceChars = Math.max(0, chars - viChars - nonViWordChars)
  const hasVietnamese = viChars > 0
  const hasEnglishOrCode = nonViWordChars > 0

  // Mixed smart estimate: ~2.5 chars/token for Vietnamese diacritic words, ~4 chars/token for EN/code/whitespace
  const rawTokens = viChars / 2.5 + (nonViWordChars + whitespaceChars) / 4
  const estimatedTokens = Math.max(1, Math.ceil(rawTokens))
  const enEstimate = Math.max(1, Math.ceil(chars / 4))
  const viEstimate = Math.max(1, Math.ceil(chars / 2.5))

  const modeLabel =
    hasVietnamese && hasEnglishOrCode
      ? 'Mixed VI/EN (~2.5 / ~4 ch/tok)'
      : hasVietnamese
        ? 'Tiếng Việt (~2.5 ch/tok)'
        : 'English/Code (~4 ch/tok)'

  return {
    chars,
    words,
    estimatedTokens,
    enEstimate,
    viEstimate,
    hasVietnamese,
    modeLabel,
  }
}

export function formatCooldownCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function getNextMidnightTimestamp(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0)
  return next.getTime()
}
