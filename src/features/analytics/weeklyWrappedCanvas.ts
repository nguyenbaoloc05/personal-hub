import type { ThemeMode } from '@/db/types'
import { THEME_OPTIONS } from '@/components/layout/ThemeProvider'
import { formatMinutesDetailed, type WeeklyWrappedStats } from './weeklyWrappedUtils'

interface CanvasPalette {
  bg: string
  card: string
  cardBorder: string
  text: string
  muted: string
  primary: string
  secondary: string
  barTrack: string
  isDark: boolean
  headingFont: string
  themeLabel: string
}

function getCanvasPalette(theme: ThemeMode): CanvasPalette {
  const opt = THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0]
  const [bg, primary, secondary] = opt.swatches
  const isDark = opt.isDark

  return {
    bg,
    card: isDark ? opt.cardHex : '#FFFFFF',
    cardBorder: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.09)',
    text: isDark ? '#F8FAFC' : theme === 'academic-paper' ? '#292524' : '#0F172A',
    muted: isDark ? '#94A3B8' : '#64748B',
    primary,
    secondary,
    barTrack: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)',
    isDark,
    headingFont: opt.isSerifHeading
      ? '"Newsreader", Georgia, serif'
      : '"Inter", system-ui, -apple-system, sans-serif',
    themeLabel: opt.label,
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let trimmed = text
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return `${trimmed}…`
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * Renders a crisp 2x (1080x1350) Weekly Wrapped graphic card matched to the active theme
 * using pure HTML5 Canvas (zero html2canvas dependencies, full UTF-8 Vietnamese support).
 */
export async function exportWeeklyWrappedPng(
  stats: WeeklyWrappedStats,
  theme: ThemeMode,
  username: string | null,
): Promise<void> {
  if (typeof document === 'undefined') return
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => {})
  }

  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.')

  const p = getCanvasPalette(theme)
  const monoFont = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace'
  const sansFont = '"Inter", system-ui, -apple-system, sans-serif'

  // 1. Background fill
  ctx.fillStyle = p.bg
  ctx.fillRect(0, 0, W, H)

  // 2. Dual ambient radial glows
  const glow1 = ctx.createRadialGradient(200, 140, 20, 200, 140, 620)
  glow1.addColorStop(0, hexToRgba(p.primary, p.isDark ? 0.24 : 0.16))
  glow1.addColorStop(1, hexToRgba(p.primary, 0))
  ctx.fillStyle = glow1
  ctx.fillRect(0, 0, W, H)

  const glow2 = ctx.createRadialGradient(900, 1180, 20, 900, 1180, 620)
  glow2.addColorStop(0, hexToRgba(p.secondary, p.isDark ? 0.22 : 0.14))
  glow2.addColorStop(1, hexToRgba(p.secondary, 0))
  ctx.fillStyle = glow2
  ctx.fillRect(0, 0, W, H)

  // Subtle top accent bar
  const topGrad = ctx.createLinearGradient(72, 0, W - 72, 0)
  topGrad.addColorStop(0, p.primary)
  topGrad.addColorStop(1, p.secondary)
  ctx.fillStyle = topGrad
  drawRoundedRect(ctx, 72, 64, W - 144, 6, 3)
  ctx.fill()

  // 3. Header row
  ctx.fillStyle = p.primary
  ctx.font = `600 22px ${monoFont}`
  ctx.fillText('PERSONAL HUB // WEEKLY WRAPPED', 72, 122)

  ctx.fillStyle = p.muted
  ctx.font = `500 22px ${monoFont}`
  const userTag = `@${username || 'engineer'}`
  const userTagW = ctx.measureText(userTag).width
  ctx.fillText(userTag, W - 72 - userTagW, 122)

  ctx.fillStyle = p.text
  ctx.font = `700 54px ${p.headingFont}`
  ctx.fillText('Tổng kết tuần làm việc', 72, 198)

  ctx.fillStyle = p.muted
  ctx.font = `500 25px ${monoFont}`
  ctx.fillText(stats.weekRangeLabel, 72, 240)

  // 4. Hero Focus Hours Card
  const heroY = 286
  const heroH = 264
  drawRoundedRect(ctx, 72, heroY, W - 144, heroH, 32)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.strokeStyle = p.cardBorder
  ctx.lineWidth = 2
  ctx.stroke()

  // Subtle inner left accent strip
  drawRoundedRect(ctx, 72, heroY + 34, 8, heroH - 68, 4)
  ctx.fillStyle = topGrad
  ctx.fill()

  ctx.fillStyle = p.muted
  ctx.font = `600 22px ${sansFont}`
  ctx.fillText('TỔNG THỜI GIAN TẬP TRUNG TUẦN NÀY', 116, heroY + 62)

  // Giant Hero Hours Number
  ctx.fillStyle = p.text
  ctx.font = `700 108px ${monoFont}`
  ctx.fillText(stats.thisWeekHoursFormatted, 116, heroY + 178)

  // Sessions sub-label
  ctx.fillStyle = p.muted
  ctx.font = `500 24px ${sansFont}`
  ctx.fillText(
    `${formatMinutesDetailed(stats.thisWeekMinutes)}  •  ${stats.thisWeekSessions} phiên Pomodoro  •  ${stats.activeDaysThisWeek}/7 ngày hoạt động`,
    116,
    heroY + 226,
  )

  // Delta Trend Pill (top right of hero card)
  ctx.font = `600 21px ${monoFont}`
  const deltaText = stats.deltaBadgeText
  const deltaW = ctx.measureText(deltaText).width + 40
  const pillX = W - 72 - 36 - deltaW
  const pillY = heroY + 38
  drawRoundedRect(ctx, pillX, pillY, deltaW, 46, 23)
  ctx.fillStyle =
    stats.deltaDirection === 'down'
      ? hexToRgba('#f43f5e', p.isDark ? 0.2 : 0.12)
      : hexToRgba(p.primary, p.isDark ? 0.2 : 0.13)
  ctx.fill()
  ctx.fillStyle = stats.deltaDirection === 'down' ? '#f43f5e' : p.primary
  ctx.fillText(deltaText, pillX + 20, pillY + 30)

  // 5. 2x2 Metrics Grid
  const gridY = 584
  const gap = 24
  const cardW = (W - 144 - gap) / 2
  const cardH = 178

  const metrics = [
    {
      label: 'KHUNG GIỜ NĂNG SUẤT NHẤT',
      value: stats.peakWindowLabel,
      sub: stats.peakMinutes > 0 ? `${stats.peakPeriodLabel} • ${stats.peakMinutes} phút` : stats.peakPeriodLabel,
      accent: p.primary,
    },
    {
      label: 'TẬP TRUNG NHIỀU NHẤT',
      value: stats.topFocusName,
      sub:
        stats.topFocusMinutes > 0
          ? `${stats.topFocusKind} • ${formatMinutesDetailed(stats.topFocusMinutes)} (${stats.topFocusSharePct}%)`
          : 'Chưa ghi nhận phiên tập trung',
      accent: p.secondary,
    },
    {
      label: 'CHUỖI STREAK DÀI NHẤT',
      value: `${stats.bestStreak} ngày`,
      sub: `Chuỗi hiện tại: ${stats.currentStreak} ngày liên tiếp`,
      accent: p.primary,
    },
    {
      label: 'NHIỆM VỤ HOÀN THÀNH',
      value: `${stats.completedTasksThisWeek} task`,
      sub: 'Đã đánh dấu hoàn tất trong tuần này',
      accent: p.secondary,
    },
  ]

  metrics.forEach((m, idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const x = 72 + col * (cardW + gap)
    const y = gridY + row * (cardH + gap)

    drawRoundedRect(ctx, x, y, cardW, cardH, 26)
    ctx.fillStyle = p.card
    ctx.fill()
    ctx.strokeStyle = p.cardBorder
    ctx.lineWidth = 2
    ctx.stroke()

    // Small colored dot + label
    ctx.beginPath()
    ctx.arc(x + 34, y + 42, 6, 0, Math.PI * 2)
    ctx.fillStyle = m.accent
    ctx.fill()

    ctx.fillStyle = p.muted
    ctx.font = `600 18px ${monoFont}`
    ctx.fillText(m.label, x + 52, y + 48)

    ctx.fillStyle = p.text
    ctx.font = `700 34px ${idx === 1 ? sansFont : monoFont}`
    const fittedVal = truncateCanvasText(ctx, m.value, cardW - 60)
    ctx.fillText(fittedVal, x + 30, y + 106)

    ctx.fillStyle = p.muted
    ctx.font = `500 20px ${sansFont}`
    const fittedSub = truncateCanvasText(ctx, m.sub, cardW - 60)
    ctx.fillText(fittedSub, x + 30, y + 146)
  })

  // 6. 7-Day Focus Bar Chart Card
  const chartY = gridY + 2 * cardH + 2 * gap
  const chartH = 276
  drawRoundedRect(ctx, 72, chartY, W - 144, chartH, 28)
  ctx.fillStyle = p.card
  ctx.fill()
  ctx.strokeStyle = p.cardBorder
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = p.muted
  ctx.font = `600 19px ${monoFont}`
  ctx.fillText('NHỊP TẬP TRUNG 7 NGÀY (T2 – CN)', 106, chartY + 48)

  const barAreaX = 112
  const barAreaW = W - 224
  const barColW = barAreaW / 7
  const barW = 58
  const barMaxH = 128
  const barBaseY = chartY + 216

  stats.dailyBars.forEach((bar, i) => {
    const cx = barAreaX + i * barColW + barColW / 2
    const bx = cx - barW / 2

    // Background track
    drawRoundedRect(ctx, bx, barBaseY - barMaxH, barW, barMaxH, 14)
    ctx.fillStyle = p.barTrack
    ctx.fill()

    // Filled bar
    if (bar.minutes > 0) {
      const bh = Math.max(18, Math.round(bar.ratio * barMaxH))
      const barGrad = ctx.createLinearGradient(0, barBaseY - bh, 0, barBaseY)
      barGrad.addColorStop(0, p.primary)
      barGrad.addColorStop(1, p.secondary)
      drawRoundedRect(ctx, bx, barBaseY - bh, barW, bh, 14)
      ctx.fillStyle = barGrad
      ctx.fill()

      ctx.fillStyle = p.text
      ctx.font = `600 17px ${monoFont}`
      const minsLbl = `${bar.minutes}p`
      const mw = ctx.measureText(minsLbl).width
      ctx.fillText(minsLbl, cx - mw / 2, barBaseY - bh - 10)
    }

    ctx.fillStyle = bar.isToday ? p.primary : p.muted
    ctx.font = `${bar.isToday ? '700' : '500'} 20px ${monoFont}`
    const dw = ctx.measureText(bar.dayLabel).width
    ctx.fillText(bar.dayLabel, cx - dw / 2, barBaseY + 34)
  })

  // 7. Footer Watermark
  ctx.fillStyle = p.muted
  ctx.font = `500 20px ${monoFont}`
  ctx.fillText(`Personal Hub • ${p.themeLabel}`, 72, H - 46)

  const rightFooter = 'personal-hub-alpha.vercel.app'
  const rfw = ctx.measureText(rightFooter).width
  ctx.fillText(rightFooter, W - 72 - rfw, H - 46)

  // Export PNG Blob & download
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0),
  )
  if (!blob) throw new Error('Không thể xuất file PNG.')

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `personal-hub-wrapped-${stats.weekStartKey}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}
