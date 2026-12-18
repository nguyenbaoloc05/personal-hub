import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { registerHooks } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const srcRoot = path.join(projectRoot, 'src')

// Resolve Vite `@/` alias and extensionless `.ts` imports natively in Node 24
registerHooks({
  resolve(specifier, context, nextResolve) {
    let mapped = specifier
    if (specifier.startsWith('@/')) {
      mapped = path.join(srcRoot, specifier.slice(2))
    } else if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:')
    ) {
      mapped = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
    }

    if (mapped !== specifier) {
      const candidates = [mapped, `${mapped}.ts`, `${mapped}.tsx`, path.join(mapped, 'index.ts')]
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true }
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

const { normalizeThemeMode, THEME_MODES } = await import('@/db/types')
const { parseQuickTaskInput } = await import('@/features/todo/quickParse')
const { buildCombinedPrompt, estimatePromptStats, formatCooldownCountdown } = await import(
  '@/features/ai-workbench/tokenUtils'
)
const { computeDeskTelemetry } = await import('@/features/analytics/telemetryUtils')
const { resolveNowAndNext, resolveMergedNowAndNext, getBlockStatus, parseHHMMToMinutes, minutesToHHMM } =
  await import('@/features/command-center/timeBlockUtils')
const { expandCalendarEventsForRange, layoutDayTimedOccurrences } = await import(
  '@/features/calendar/calendarUtils'
)
const { buildGoogleCalendarUrl, buildRRuleBody, generateIcsContent } = await import(
  '@/features/calendar/calendarExport'
)
const { generateAutoSchedule } = await import('@/features/calendar/autoScheduler')
const {
  evaluateMathExpression,
  parseGoCommand,
  parseNaturalCalendarEvent,
  parsePomoCommand,
  parseThemeCommand,
} = await import('@/features/command-center/commandPaletteParser')
const { computeWeeklyWrapped } = await import('@/features/analytics/weeklyWrappedUtils')
const { getQuickCaptureShortcutLabel } = await import('@/lib/platform')
const {
  formatHubDocumentTitle,
  getDefaultHubName,
  MAX_HUB_NAME_LENGTH,
  resolveHubDisplayName,
  sanitizeHubNameInput,
} = await import('@/lib/hubName')
const {
  DEFAULT_FOCUS_PLAYLISTS,
  parseYouTubeSource,
  sanitizeFocusPlaylists,
} = await import('@/lib/youtubeUtils')
const {
  AMBIENT_PRESETS,
  cloneAmbientMix,
  DEFAULT_AMBIENT_MIX,
  detectActiveAmbientPreset,
  hasAnyAmbientChannelEnabled,
} = await import('@/lib/focusAudioEngine')
const { emitPomodoroStartGesture, subscribePomodoroStartGesture } = await import(
  '@/lib/focusAudioBridge'
)
const {
  AGENT_MENTIONS,
  DEFAULT_GEMINI_MODEL,
  detectActiveMentionQuery,
  filterAgentMentions,
  formatFriendlyAgentError,
  formatModelBadgeLabel,
  insertMentionAtCursor,
  maskApiKeyPreview,
  sanitizeGeminiModelInput,
  tokenizeMentions,
  validateGeminiApiKeyInput,
} = await import('@/features/agent/agentUtils')
const { parseMarkdownBlocks } = await import('@/features/agent/markdownParser')
const { emitDynamicIslandAlert, subscribeDynamicIslandAlerts } = await import(
  '@/lib/dynamicIslandBridge'
)
const {
  cycleAmbientPresetId,
  findUpcomingCalendarEvent,
  formatTimeHHMM,
  formatUpcomingCountdown,
  resolveIslandCompactMode,
} = await import('@/features/dynamic-island/dynamicIslandUtils')
const {
  computePipResizeDelta,
  isDocumentPipSupported,
  PIP_COMPACT_SIZE,
  PIP_EXPANDED_SIZE,
} = await import('@/lib/documentPip')
const {
  base64UrlToBytes,
  bytesToBase64Url,
  createVapidAuthHeader,
  encryptWebPushPayload,
} = await import(
  pathToFileURL(
    path.join(projectRoot, 'supabase/functions/send-calendar-reminders/webPush.ts'),
  ).href
)
const { parseAndValidateBackup } = await import('@/db/backup')
const { computeCourseProgress } = await import('@/features/study/courseUtils')
const { addDaysToKey, getTodayKey, getTomorrowKey, toLocalDateKey } = await import('@/lib/date')

test('normalizeThemeMode supports all 6 new themes and migrates legacy ids safely', () => {
  assert.equal(THEME_MODES.length, 6)
  for (const mode of THEME_MODES) {
    assert.equal(normalizeThemeMode(mode), mode)
  }
  assert.equal(normalizeThemeMode('minimal-calm'), 'oceanic-pro')
  assert.equal(normalizeThemeMode('light'), 'oceanic-pro')
  assert.equal(normalizeThemeMode('midnight-nord'), 'midnight-glow')
  assert.equal(normalizeThemeMode('dark'), 'engineer-dark')
  assert.equal(normalizeThemeMode('unknown-theme'), 'engineer-dark')
})

test('parseQuickTaskInput extracts Vietnamese priority, category, and date syntax', () => {
  const res = parseQuickTaskInput('Nộp báo cáo chương 3 !p1 #doan @mai')
  assert.equal(res.cleanTitle, 'Nộp báo cáo chương 3')
  assert.equal(res.priority, 'P1')
  assert.equal(res.category, 'Đồ án')
  assert.equal(res.hasDueDateToken, true)
  assert.equal(res.dueDate, getTomorrowKey())
  assert.equal(res.tokens.length, 3)

  const res2 = parseQuickTaskInput('Ôn thi Giải tích !2 #hoctap @homnay')
  assert.equal(res2.cleanTitle, 'Ôn thi Giải tích')
  assert.equal(res2.priority, 'P2')
  assert.equal(res2.category, 'Học tập')
  assert.equal(res2.dueDate, getTodayKey())

  const inboxRes = parseQuickTaskInput('Mua bàn phím cơ !4 #cn @inbox')
  assert.equal(inboxRes.cleanTitle, 'Mua bàn phím cơ')
  assert.equal(inboxRes.priority, 'P4')
  assert.equal(inboxRes.category, 'Cá nhân')
  assert.equal(inboxRes.hasDueDateToken, true)
  assert.equal(inboxRes.dueDate, null)

  const customDateRes = parseQuickTaskInput('Demo đồ án #da @25/12')
  assert.equal(customDateRes.cleanTitle, 'Demo đồ án')
  assert.equal(customDateRes.category, 'Đồ án')
  assert.match(customDateRes.dueDate ?? '', /^\d{4}-12-25$/)
})

test('estimatePromptStats distinguishes English/Code vs Vietnamese diacritics', () => {
  const en = estimatePromptStats('Refactor TypeScript reducer function')
  assert.equal(en.hasVietnamese, false)
  assert.equal(en.estimatedTokens, Math.ceil(en.chars / 4))

  const vi = estimatePromptStats('Tối ưu hiệu năng truy vấn cơ sở dữ liệu tiếng Việt')
  assert.equal(vi.hasVietnamese, true)
  assert.ok(vi.estimatedTokens > en.estimatedTokens)

  const combined = buildCombinedPrompt('const x = 1', 'Explain x')
  assert.ok(combined.includes('### Context'))
  assert.ok(combined.includes('### Yêu cầu'))
  assert.equal(formatCooldownCountdown(3_661_000), '01:01:01')
})

test('computeDeskTelemetry builds 12-week grid and calculates current & best streaks accurately', () => {
  const fixedToday = new Date(2026, 11, 16, 14, 0, 0) // 2026-12-16
  const todayKey = toLocalDateKey(fixedToday)
  const makeSession = (daysAgo, minutes) => ({
    id: `s-${daysAgo}-${minutes}`,
    taskId: null,
    taskTitleSnapshot: 'Deep Work',
    courseId: null,
    categorySnapshot: 'Đồ án',
    mode: 'focus',
    plannedMinutes: minutes,
    actualMinutes: minutes,
    completedAt: fixedToday.getTime() - daysAgo * 86_400_000,
    dateKey: addDaysToKey(todayKey, -daysAgo),
  })

  const sessions = [
    makeSession(0, 65), // today met (goal 60)
    makeSession(1, 60), // yesterday met
    makeSession(2, 75), // 2 days ago met -> 3-day current streak
    makeSession(5, 90),
    makeSession(6, 60),
    makeSession(7, 60),
    makeSession(8, 60), // 4-day historical best streak
  ]

  const res = computeDeskTelemetry(sessions, 60, fixedToday)
  assert.equal(res.weeks.length, 12)
  assert.equal(res.todayMinutes, 65)
  assert.equal(res.todayMet, true)
  assert.equal(res.todayProgressPct, 100)
  assert.equal(res.currentStreak, 3)
  assert.equal(res.bestStreak, 4)
  assert.equal(res.activeDays12Weeks, 7)
})

test('resolveNowAndNext identifies current active block, progress %, and next upcoming block', () => {
  const now = new Date(2026, 11, 16, 10, 30, 0) // 10:30:00
  const todayKey = toLocalDateKey(now)
  const blocks = [
    {
      id: 'b1',
      dateKey: todayKey,
      title: 'Morning Warmup',
      startTime: '08:00',
      endTime: '09:00',
      category: 'Học tập',
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'b2',
      dateKey: todayKey,
      title: 'Core Coding',
      startTime: '10:00',
      endTime: '11:00',
      category: 'Đồ án',
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: 'b3',
      dateKey: todayKey,
      title: 'Review Docs',
      startTime: '11:30',
      endTime: '12:00',
      category: 'Công việc',
      createdAt: 3,
      updatedAt: 3,
    },
  ]

  const state = resolveNowAndNext(blocks, now)
  assert.equal(state.currentBlock?.id, 'b2')
  assert.equal(state.currentProgressPct, 50)
  assert.equal(state.currentRemainingMinutes, 30)
  assert.equal(state.nextBlock?.id, 'b3')
  assert.equal(state.minutesUntilNext, 60)
  assert.equal(getBlockStatus(blocks[0], now), 'done')
  assert.equal(getBlockStatus(blocks[1], now), 'live')
  assert.equal(getBlockStatus(blocks[2], now), 'upcoming')
  assert.equal(minutesToHHMM(parseHHMMToMinutes('14:45')), '14:45')
})

test('parseAndValidateBackup preserves pinned scratchpad notes & migrates theme names', () => {
  const raw = JSON.stringify({
    schemaVersion: 3,
    app: 'personal-productivity-hub',
    exportedAt: new Date().toISOString(),
    data: {
      tasks: [],
      courses: [],
      pomodoroSessions: [],
      scratchpadNotes: [
        { id: 'n1', content: 'Important pinned note', pinned: true, createdAt: 100, updatedAt: 100 },
      ],
      settings: {
        theme: 'minimal-calm',
        layoutMode: 'clean',
        dailyFocusGoalMinutes: 90,
      },
    },
  })

  const parsed = parseAndValidateBackup(raw)
  assert.equal(parsed.scratchpadNotes.length, 1)
  assert.equal(parsed.scratchpadNotes[0].pinned, true)
  assert.equal(parsed.settings?.theme, 'oceanic-pro')
  assert.equal(parsed.settings?.layoutMode, 'clean')
  assert.equal(parsed.settings?.dailyFocusGoalMinutes, 90)

  assert.throws(() => parseAndValidateBackup('{not json}'))
})

test('computeCourseProgress calculates auto milestone+task percentage and clamps manual progress', () => {
  const autoCourse = {
    id: 'c1',
    name: 'Web Dev',
    code: 'IT101',
    type: 'Đồ án',
    color: 'indigo',
    deadline: null,
    progressMode: 'auto',
    manualProgress: 0,
    milestones: [
      { id: 'm1', title: 'Design', completed: true },
      { id: 'm2', title: 'Deploy', completed: false },
    ],
    notes: '',
    createdAt: 1,
    updatedAt: 1,
  }
  const linkedTasks = [
    {
      id: 't1',
      title: 'Build API',
      notes: '',
      category: 'Đồ án',
      priority: 'P1',
      dueDate: null,
      completed: true,
      completedAt: 2,
      subtasks: [],
      courseId: 'c1',
      completedPomodoros: 1,
      createdAt: 1,
      updatedAt: 2,
    },
    {
      id: 't2',
      title: 'Write Docs',
      notes: '',
      category: 'Đồ án',
      priority: 'P2',
      dueDate: null,
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: 'c1',
      completedPomodoros: 0,
      createdAt: 1,
      updatedAt: 1,
    },
  ]

  const autoRes = computeCourseProgress(autoCourse, linkedTasks)
  assert.equal(autoRes.percent, 50)
  assert.equal(autoRes.completedItems, 2)
  assert.equal(autoRes.totalItems, 4)

  const manualRes = computeCourseProgress(
    { ...autoCourse, progressMode: 'manual', manualProgress: 120 },
    [],
  )
  assert.equal(manualRes.percent, 100)
})

test('expandCalendarEventsForRange expands daily, weekly (by weekday), monthly & respects recurrenceUntil', () => {
  const baseStart = new Date(2026, 11, 14, 9, 0, 0) // Mon 2026-12-14 09:00
  const baseEnd = new Date(2026, 11, 14, 10, 30, 0)

  const weeklyEvent = {
    id: 'ev-weekly',
    title: 'Lớp Cấu trúc dữ liệu',
    description: '',
    location: 'A2.304',
    startAt: baseStart.toISOString(),
    endAt: baseEnd.toISOString(),
    allDay: false,
    color: 'study',
    recurrence: 'weekly',
    recurrenceDays: [1, 3, 5], // T2, T4, T6
    recurrenceUntil: '2026-12-20',
    reminders: [0, 10],
    createdAt: 1,
    updatedAt: 1,
  }

  const rangeStart = new Date(2026, 11, 14, 0, 0, 0)
  const rangeEnd = new Date(2026, 11, 27, 23, 59, 59)
  const expanded = expandCalendarEventsForRange([weeklyEvent], rangeStart, rangeEnd)
  // Mon 14, Wed 16, Fri 18 only (stopped by recurrenceUntil 2026-12-20)
  assert.equal(expanded.length, 3)
  assert.deepEqual(
    expanded.map((o) => o.dateKey),
    ['2026-12-14', '2026-12-16', '2026-12-18'],
  )

  const monthlyEvent = {
    ...weeklyEvent,
    id: 'ev-monthly',
    startAt: new Date(2026, 0, 31, 8, 0, 0).toISOString(), // Jan 31
    endAt: new Date(2026, 0, 31, 9, 0, 0).toISOString(),
    recurrence: 'monthly',
    recurrenceDays: [],
    recurrenceUntil: null,
  }
  const febExpanded = expandCalendarEventsForRange(
    [monthlyEvent],
    new Date(2026, 1, 1, 0, 0, 0),
    new Date(2026, 1, 28, 23, 59, 59),
  )
  // Safely clamps Jan 31 -> Feb 28 in non-leap year 2026
  assert.equal(febExpanded.length, 1)
  assert.equal(febExpanded[0].dateKey, '2026-02-28')
})

test('layoutDayTimedOccurrences packs overlapping events cleanly and resolveMergedNowAndNext merges calendar into HUD', () => {
  const day = new Date(2026, 11, 17, 9, 30, 0) // Thu 2026-12-17 09:30
  const ev1 = {
    id: 'ev-1',
    title: 'Họp nhóm Đồ án',
    description: '',
    location: 'Google Meet',
    startAt: new Date(2026, 11, 17, 9, 0, 0).toISOString(),
    endAt: new Date(2026, 11, 17, 10, 0, 0).toISOString(),
    allDay: false,
    color: 'project',
    recurrence: 'none',
    recurrenceDays: [],
    recurrenceUntil: null,
    reminders: [10],
    createdAt: 1,
    updatedAt: 1,
  }
  const ev2 = {
    ...ev1,
    id: 'ev-2',
    title: 'Check-in nhanh',
    startAt: new Date(2026, 11, 17, 9, 30, 0).toISOString(),
    endAt: new Date(2026, 11, 17, 10, 30, 0).toISOString(),
  }
  const ev3 = {
    ...ev1,
    id: 'ev-3',
    title: 'Học tiếng Anh',
    startAt: new Date(2026, 11, 17, 11, 0, 0).toISOString(),
    endAt: new Date(2026, 11, 17, 12, 0, 0).toISOString(),
  }

  const occs = expandCalendarEventsForRange(
    [ev1, ev2, ev3],
    new Date(2026, 11, 17, 0, 0, 0),
    new Date(2026, 11, 17, 23, 59, 59),
  )
  const laidOut = layoutDayTimedOccurrences(occs, day)
  assert.equal(laidOut.length, 3)
  assert.equal(laidOut[0].totalCols, 2)
  assert.equal(laidOut[1].totalCols, 2)
  assert.notEqual(laidOut[0].col, laidOut[1].col)
  assert.equal(laidOut[2].totalCols, 1)

  const merged = resolveMergedNowAndNext([], [ev1, ev3], day)
  assert.equal(merged.currentEntry?.source, 'calendar')
  assert.equal(merged.currentEntry?.title, 'Họp nhóm Đồ án')
  assert.equal(merged.currentProgressPct, 50)
  assert.equal(merged.nextEntry?.title, 'Học tiếng Anh')
  assert.equal(merged.minutesUntilNext, 90)
})

test('buildGoogleCalendarUrl and generateIcsContent produce RFC 5545 output with RRULE and VALARM blocks', () => {
  const timedEvent = {
    id: 'evt-export-1',
    title: 'Học Giải tích 2, Nhóm A',
    description: 'Chuẩn bị bài tập chương 4\nMang theo máy tính',
    location: 'Phòng A2;304',
    startAt: '2026-12-18T02:00:00.000Z',
    endAt: '2026-12-18T03:30:00.000Z',
    allDay: false,
    color: 'study',
    recurrence: 'weekly',
    recurrenceDays: [1, 3, 5],
    recurrenceUntil: '2027-01-31',
    reminders: [0, 10, 1440],
  }

  assert.equal(buildRRuleBody(timedEvent), 'FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20270131T235959Z')

  const gcalUrl = new URL(buildGoogleCalendarUrl(timedEvent))
  assert.equal(gcalUrl.origin + gcalUrl.pathname, 'https://calendar.google.com/calendar/render')
  assert.equal(gcalUrl.searchParams.get('action'), 'TEMPLATE')
  assert.equal(gcalUrl.searchParams.get('text'), 'Học Giải tích 2, Nhóm A')
  assert.equal(gcalUrl.searchParams.get('dates'), '20261218T020000Z/20261218T033000Z')
  assert.equal(gcalUrl.searchParams.get('location'), 'Phòng A2;304')
  assert.equal(
    gcalUrl.searchParams.get('recur'),
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20270131T235959Z',
  )

  const ics = generateIcsContent(timedEvent, new Date('2026-12-17T00:00:00.000Z'))
  assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'))
  assert.ok(ics.includes('END:VCALENDAR\r\n'))
  assert.ok(ics.includes('DTSTART:20261218T020000Z\r\n'))
  assert.ok(ics.includes('DTEND:20261218T033000Z\r\n'))
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;UNTIL=20270131T235959Z\r\n'))
  assert.ok(ics.includes('LOCATION:Phòng A2\\;304\r\n'))
  assert.ok(ics.includes('TRIGGER:PT0S\r\n'))
  assert.ok(ics.includes('TRIGGER:-PT10M\r\n'))
  assert.ok(ics.includes('TRIGGER:-P1D\r\n'))
  assert.equal(ics.match(/BEGIN:VALARM/g)?.length, 3)

  // All-day event uses exclusive +1 day end date
  const allDayEvent = {
    ...timedEvent,
    startAt: new Date(2026, 11, 24, 0, 0, 0).toISOString(),
    endAt: new Date(2026, 11, 24, 23, 59, 59).toISOString(),
    allDay: true,
    recurrence: 'none',
    recurrenceDays: [],
    recurrenceUntil: null,
    reminders: [60],
  }
  const allDayGcal = new URL(buildGoogleCalendarUrl(allDayEvent))
  assert.equal(allDayGcal.searchParams.get('dates'), '20261224/20261225')
  const allDayIcs = generateIcsContent(allDayEvent)
  assert.ok(allDayIcs.includes('DTSTART;VALUE=DATE:20261224\r\n'))
  assert.ok(allDayIcs.includes('DTEND;VALUE=DATE:20261225\r\n'))
  assert.ok(allDayIcs.includes('TRIGGER:-PT1H\r\n'))
})

test('webPush RFC 8292 VAPID JWT verifies cleanly and RFC 8291 aes128gcm round-trips to exact plaintext', async () => {
  // 1. Generate ephemeral VAPID ECDSA P-256 keypair and test signing + signature verification
  const vapidPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )
  const vapidPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', vapidPair.publicKey))
  const vapidPrivJwk = await crypto.subtle.exportKey('jwk', vapidPair.privateKey)
  const vapidPublicKey = bytesToBase64Url(vapidPubRaw)
  const vapidPrivateKey = vapidPrivJwk.d

  const headerVal = await createVapidAuthHeader('https://fcm.googleapis.com/fcm/send/abc123', {
    publicKey: vapidPublicKey,
    privateKey: vapidPrivateKey,
    subject: 'mailto:admin@personalhub.app',
  })
  assert.ok(headerVal.startsWith('vapid t='))
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(headerVal)
  assert.ok(match)
  assert.equal(match[2], vapidPublicKey)

  const [jwtHeader, jwtPayload, jwtSig] = match[1].split('.')
  const verified = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    vapidPair.publicKey,
    base64UrlToBytes(jwtSig),
    new TextEncoder().encode(`${jwtHeader}.${jwtPayload}`),
  )
  assert.equal(verified, true)
  const decodedPayload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(jwtPayload)))
  assert.equal(decodedPayload.aud, 'https://fcm.googleapis.com')
  assert.equal(decodedPayload.sub, 'mailto:admin@personalhub.app')

  // 2. Generate subscriber ECDH P-256 keypair + 16-byte auth secret and test full RFC 8291 decrypt
  const uaPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )
  const uaPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', uaPair.publicKey))
  const authSecret = crypto.getRandomValues(new Uint8Array(16))

  const original = JSON.stringify({
    title: 'Họp đồ án tốt nghiệp',
    body: 'Còn 10 phút nữa • 14:00 – 15:00',
    url: '/?tab=calendar',
  })
  const encrypted = await encryptWebPushPayload(
    new TextEncoder().encode(original),
    bytesToBase64Url(uaPubRaw),
    bytesToBase64Url(authSecret),
  )

  // Parse RFC 8188 header: salt(16) || rs(4) || idlen(1=65) || asPub(65) || ciphertext
  const salt = encrypted.slice(0, 16)
  const idlen = encrypted[20]
  assert.equal(idlen, 65)
  const asPubRaw = encrypted.slice(21, 21 + 65)
  const ciphertext = encrypted.slice(21 + 65)

  const asPubKey = await crypto.subtle.importKey(
    'raw',
    asPubRaw,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: asPubKey }, uaPair.privateKey, 256),
  )

  const hmac = async (k, d) => {
    const key = await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    return new Uint8Array(await crypto.subtle.sign('HMAC', key, d))
  }
  const enc = (s) => new TextEncoder().encode(s)
  const concat = (...arrs) => Buffer.concat(arrs.map((a) => Buffer.from(a)))

  const prkKey = await hmac(authSecret, shared)
  const ikm = await hmac(prkKey, concat(enc('WebPush: info\0'), uaPubRaw, asPubRaw, new Uint8Array([1])))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt'])
  const decryptedPadded = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext),
  )
  assert.equal(decryptedPadded[decryptedPadded.length - 1], 0x02)
  const recovered = new TextDecoder().decode(decryptedPadded.slice(0, -1))
  assert.equal(recovered, original)
})

test('generateAutoSchedule respects fixed calendar events, orders P1->P4 & deadline, and defaults to 45m', () => {
  const now = new Date(2026, 11, 17, 8, 5, 0) // 08:05 -> rounds start to 08:05
  const todayKey = toLocalDateKey(now)
  const fixedMeeting = {
    id: 'ev-fixed',
    title: 'Lớp Hệ điều hành',
    description: '',
    location: 'A1.202',
    startAt: new Date(2026, 11, 17, 9, 0, 0).toISOString(),
    endAt: new Date(2026, 11, 17, 10, 30, 0).toISOString(),
    allDay: false,
    color: 'study',
    recurrence: 'none',
    recurrenceDays: [],
    recurrenceUntil: null,
    reminders: [10],
    createdAt: 1,
    updatedAt: 1,
  }

  const tasks = [
    {
      id: 't-p2',
      title: 'Viết tài liệu API',
      notes: '',
      category: 'Công việc',
      priority: 'P2',
      dueDate: todayKey,
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: null,
      completedPomodoros: 0,
      estimatedMinutes: 60,
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 't-p1',
      title: 'Fix lỗi sản phẩm P1',
      notes: '',
      category: 'Đồ án',
      priority: 'P1',
      dueDate: todayKey,
      completed: false,
      completedAt: null,
      subtasks: [],
      courseId: null,
      completedPomodoros: 0,
      estimatedMinutes: null, // defaults to 45p
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: 't-done',
      title: 'Đã hoàn thành',
      notes: '',
      category: 'Cá nhân',
      priority: 'P1',
      dueDate: todayKey,
      completed: true,
      completedAt: now.getTime(),
      subtasks: [],
      courseId: null,
      completedPomodoros: 1,
      estimatedMinutes: 30,
      createdAt: 3,
      updatedAt: 3,
    },
  ]

  const plan = generateAutoSchedule(tasks, [fixedMeeting], [], now, {
    workStart: '07:30',
    workEnd: '12:00',
    breakBufferMinutes: 10,
    defaultTaskMinutes: 45,
  })

  assert.equal(plan.proposedBlocks.length, 2)
  // P1 (45m) fits right in 08:05–08:50 before the 09:00 fixed class
  assert.equal(plan.proposedBlocks[0].taskId, 't-p1')
  assert.equal(plan.proposedBlocks[0].startTime, '08:05')
  assert.equal(plan.proposedBlocks[0].endTime, '08:50')
  assert.equal(plan.proposedBlocks[0].durationMinutes, 45)
  // P2 (60m) skips the 09:00–10:30 fixed class and lands at 10:30–11:30
  assert.equal(plan.proposedBlocks[1].taskId, 't-p2')
  assert.equal(plan.proposedBlocks[1].startTime, '10:30')
  assert.equal(plan.proposedBlocks[1].endTime, '11:30')
})

test('Raycast Ctrl+K parser handles math, pomo, > theme, /go tab, and Vietnamese natural calendar events', () => {
  const calc1 = evaluateMathExpression('250000 / 4')
  assert.equal(calc1?.value, 62500)
  assert.equal(calc1?.formatted, '62,500')

  const calc2 = evaluateMathExpression('(120 + 45) * 2')
  assert.equal(calc2?.value, 330)
  assert.equal(evaluateMathExpression('2026'), null)
  assert.equal(evaluateMathExpression('10 / 0'), null)

  assert.equal(parsePomoCommand('pomo 50')?.minutes, 50)
  assert.equal(parsePomoCommand('pomo')?.minutes, null)
  assert.equal(parsePomoCommand('pomo 500'), null)

  assert.equal(parseThemeCommand('> academic')?.query, 'academic')
  assert.equal(parseThemeCommand('academic'), null)

  const goLich = parseGoCommand('/go lich')
  assert.ok(goLich?.matches.some((m) => m.id === 'calendar'))
  const goWrapped = parseGoCommand('/go wrapped')
  assert.ok(goWrapped?.matches.some((m) => m.id === 'wrapped'))
  const goNhom = parseGoCommand('/go nhom')
  assert.ok(goNhom?.matches.some((m) => m.id === 'collab'))

  // Reference: Thu 2026-12-17 10:00
  const refNow = new Date(2026, 11, 17, 10, 0, 0)
  const ev1 = parseNaturalCalendarEvent('Học vi xử lý 19h30 mai báo trước 15p', refNow)
  assert.ok(ev1)
  assert.equal(ev1.title, 'Học vi xử lý')
  assert.equal(toLocalDateKey(ev1.startDate), '2026-12-18')
  assert.equal(ev1.timeRangeLabel, '19:30 – 20:30')
  assert.deepEqual(ev1.reminders, [15])

  const ev2 = parseNaturalCalendarEvent('Họp nhóm 14:00 thứ 6', refNow)
  assert.ok(ev2)
  assert.equal(ev2.title, 'Họp nhóm')
  assert.equal(toLocalDateKey(ev2.startDate), '2026-12-18') // Friday after Thu Dec 17
  assert.equal(ev2.timeRangeLabel, '14:00 – 15:00')
  assert.deepEqual(ev2.reminders, [10])
})

test('computeWeeklyWrapped calculates weekly hours, delta %, peak window, top course, and OS shortcut label', () => {
  const ref = new Date(2026, 11, 17, 15, 0, 0) // Thu 2026-12-17
  const courses = [
    {
      id: 'c-ml',
      name: 'Học máy',
      code: 'IT4409',
      type: 'Môn học',
      color: 'indigo',
      deadline: null,
      progressMode: 'auto',
      manualProgress: 0,
      milestones: [],
      notes: '',
      createdAt: 1,
      updatedAt: 1,
    },
  ]
  const sessions = [
    // This week: 150 min total (2.5h) — peak 20:00-22:00
    {
      id: 's1',
      taskId: null,
      taskTitleSnapshot: null,
      courseId: 'c-ml',
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 90,
      actualMinutes: 90,
      completedAt: new Date(2026, 11, 16, 20, 30, 0).getTime(),
      dateKey: '2026-12-16',
    },
    {
      id: 's2',
      taskId: null,
      taskTitleSnapshot: null,
      courseId: 'c-ml',
      categorySnapshot: 'Học tập',
      mode: 'focus',
      plannedMinutes: 60,
      actualMinutes: 60,
      completedAt: new Date(2026, 11, 17, 21, 0, 0).getTime(),
      dateKey: '2026-12-17',
    },
    // Previous week: 100 min total -> +50% delta
    {
      id: 's-prev',
      taskId: null,
      taskTitleSnapshot: null,
      courseId: null,
      categorySnapshot: 'Đồ án',
      mode: 'focus',
      plannedMinutes: 100,
      actualMinutes: 100,
      completedAt: new Date(2026, 11, 10, 10, 0, 0).getTime(),
      dateKey: '2026-12-10',
    },
  ]

  const wrapped = computeWeeklyWrapped(sessions, [], courses, 60, { referenceDate: ref })
  assert.equal(wrapped.thisWeekMinutes, 150)
  assert.equal(wrapped.thisWeekHoursFormatted, '2.5h')
  assert.equal(wrapped.prevWeekMinutes, 100)
  assert.equal(wrapped.deltaPercent, 50)
  assert.equal(wrapped.deltaDirection, 'up')
  assert.equal(wrapped.peakWindowLabel, '20:00 – 22:00')
  assert.equal(wrapped.topFocusName, 'IT4409 — Học máy')
  assert.equal(wrapped.topFocusSharePct, 100)
  assert.equal(wrapped.dailyBars.length, 7)

  assert.equal(getQuickCaptureShortcutLabel({ platform: 'MacIntel' }), '⌘K')
  assert.equal(getQuickCaptureShortcutLabel({ platform: 'Win32' }), 'Ctrl+K')
  assert.equal(getQuickCaptureShortcutLabel({ platform: 'Linux x86_64' }), 'Ctrl+K')
})

test('hubName helpers resolve custom/default Hub Name and live Pomodoro document titles', () => {
  assert.equal(getDefaultHubName('engineer_01'), "engineer_01's HUB")
  assert.equal(getDefaultHubName(null), 'Personal Hub')
  assert.equal(getDefaultHubName('   '), 'Personal Hub')

  assert.equal(resolveHubDisplayName("Lộc's HUB", 'engineer_01'), "Lộc's HUB")
  assert.equal(resolveHubDisplayName('   ', 'engineer_01'), "engineer_01's HUB")
  assert.equal(resolveHubDisplayName(null, 'engineer_01'), "engineer_01's HUB")
  assert.equal(resolveHubDisplayName(null, null), 'Personal Hub')

  const longInput = 'A'.repeat(MAX_HUB_NAME_LENGTH + 20)
  assert.equal(sanitizeHubNameInput(longInput)?.length, MAX_HUB_NAME_LENGTH)
  assert.equal(sanitizeHubNameInput('  My   Space\nHub  '), 'My Space Hub')

  assert.equal(formatHubDocumentTitle("Lộc's HUB"), "Lộc's HUB")
  assert.equal(
    formatHubDocumentTitle("Lộc's HUB", { status: 'idle', phase: 'focus', clock: '25:00' }),
    "Lộc's HUB",
  )
  assert.equal(
    formatHubDocumentTitle("Lộc's HUB", { status: 'running', phase: 'focus', clock: '24:59' }),
    "24:59 • Focus — Lộc's HUB",
  )
  assert.equal(
    formatHubDocumentTitle("engineer_01's HUB", {
      status: 'running',
      phase: 'break',
      clock: '04:30',
    }),
    "04:30 • Break — engineer_01's HUB",
  )
  assert.equal(
    formatHubDocumentTitle("Lộc's HUB", { status: 'paused', phase: 'focus', clock: '18:10' }),
    "Paused 18:10 • Focus — Lộc's HUB",
  )
})

test('parseYouTubeSource and sanitizeFocusPlaylists handle videos, playlists, and invalid URLs', () => {
  const watch = parseYouTubeSource('https://www.youtube.com/watch?v=jfKfPfyJRdk')
  assert.equal(watch.valid, true)
  if (watch.valid) {
    assert.equal(watch.videoId, 'jfKfPfyJRdk')
    assert.equal(watch.playlistId, null)
    assert.equal(watch.kind, 'video')
  }

  const shortLink = parseYouTubeSource('youtu.be/4xDzrJKXOOY?si=abc123')
  assert.equal(shortLink.valid, true)
  if (shortLink.valid) {
    assert.equal(shortLink.videoId, '4xDzrJKXOOY')
    assert.equal(shortLink.kind, 'video')
  }

  const live = parseYouTubeSource('https://www.youtube.com/live/jfKfPfyJRdk?feature=share')
  assert.equal(live.valid, true)
  if (live.valid) {
    assert.equal(live.videoId, 'jfKfPfyJRdk')
  }

  const playlist = parseYouTubeSource('https://www.youtube.com/playlist?list=PLofht4PTcKYnaH8w5olJCI-wUVxuoMHqM')
  assert.equal(playlist.valid, true)
  if (playlist.valid) {
    assert.equal(playlist.videoId, null)
    assert.equal(playlist.playlistId, 'PLofht4PTcKYnaH8w5olJCI-wUVxuoMHqM')
    assert.equal(playlist.kind, 'playlist')
  }

  const combo = parseYouTubeSource(
    'https://music.youtube.com/watch?v=lTRiuFIWV54&list=PLofht4PTcKYnaH8w5olJCI-wUVxuoMHqM',
  )
  assert.equal(combo.valid, true)
  if (combo.valid) {
    assert.equal(combo.videoId, 'lTRiuFIWV54')
    assert.equal(combo.playlistId, 'PLofht4PTcKYnaH8w5olJCI-wUVxuoMHqM')
    assert.equal(combo.kind, 'playlist')
  }

  const badHost = parseYouTubeSource('https://vimeo.com/123456789')
  assert.equal(badHost.valid, false)

  const missingId = parseYouTubeSource('https://www.youtube.com/')
  assert.equal(missingId.valid, false)

  const fallback = sanitizeFocusPlaylists(null)
  assert.equal(fallback.length, DEFAULT_FOCUS_PLAYLISTS.length)
  assert.deepEqual(sanitizeFocusPlaylists([]), [])

  const custom = sanitizeFocusPlaylists([
    { id: 'c1', title: 'My Piano', url: 'https://youtu.be/lTRiuFIWV54' },
    { id: 'bad', title: 'Invalid', url: 'https://example.com/nope' },
  ])
  assert.equal(custom.length, 1)
  assert.equal(custom[0].videoId, 'lTRiuFIWV54')
  assert.equal(custom[0].title, 'My Piano')
})

test('Ambient Mixer presets and detection identify Deep Coding, Night Rain, Reading, and custom mixes', () => {
  assert.equal(AMBIENT_PRESETS.length, 3)
  assert.equal(hasAnyAmbientChannelEnabled(DEFAULT_AMBIENT_MIX), true)
  assert.equal(detectActiveAmbientPreset(DEFAULT_AMBIENT_MIX), 'deep-coding')

  for (const preset of AMBIENT_PRESETS) {
    assert.equal(detectActiveAmbientPreset(cloneAmbientMix(preset.mix)), preset.id)
  }

  const custom = cloneAmbientMix(DEFAULT_AMBIENT_MIX)
  custom.channels.rain.enabled = true
  custom.channels.rain.volume = 0.8
  assert.equal(detectActiveAmbientPreset(custom), null)

  custom.channels.brown.enabled = false
  custom.channels.rain.enabled = false
  custom.channels.wind.enabled = false
  custom.channels.binaural.enabled = false
  assert.equal(hasAnyAmbientChannelEnabled(custom), false)

  // Verify synchronous Pomodoro user-gesture audio bridge
  const phases = []
  const unsub = subscribePomodoroStartGesture((p) => phases.push(p))
  emitPomodoroStartGesture('focus')
  emitPomodoroStartGesture('break')
  unsub()
  emitPomodoroStartGesture('focus')
  assert.deepEqual(phases, ['focus', 'break'])

  // Verify JSON backup preserves custom focusPlaylists
  const backupJson = JSON.stringify({
    schemaVersion: 3,
    app: 'personal-productivity-hub',
    exportedAt: new Date().toISOString(),
    data: {
      tasks: [],
      courses: [],
      pomodoroSessions: [],
      settings: {
        theme: 'midnight-glow',
        focusPlaylists: [
          { id: 'p-1', title: 'Custom Lo-fi', url: 'https://youtu.be/jfKfPfyJRdk' },
        ],
      },
    },
  })
  const restored = parseAndValidateBackup(backupJson)
  assert.equal(restored.settings?.focusPlaylists.length, 1)
  assert.equal(restored.settings?.focusPlaylists[0].videoId, 'jfKfPfyJRdk')
})

test('agentUtils handles @mention detection, insertion, tokenization, and API key masking', () => {
  assert.equal(AGENT_MENTIONS.length, 5)

  const q1 = detectActiveMentionQuery('@cal', 4)
  assert.deepEqual(q1, { query: 'cal', startIndex: 0, endIndex: 4 })
  assert.deepEqual(
    filterAgentMentions(q1.query).map((m) => m.id),
    ['calendar'],
  )

  const q2 = detectActiveMentionQuery('Xem lịch @to ngay', 12)
  assert.deepEqual(q2, { query: 'to', startIndex: 9, endIndex: 12 })

  // Email-like token without leading whitespace must NOT trigger mention popup
  assert.equal(detectActiveMentionQuery('abc@gmail', 9), null)

  const inserted = insertMentionAtCursor('Xem lịch @to ngay', 9, 12, '@todo')
  assert.equal(inserted.nextText, 'Xem lịch @todo ngay')
  assert.equal(inserted.nextCursor, 14)

  const insertedAtEnd = insertMentionAtCursor('@po', 0, 3, '@pomodoro')
  assert.equal(insertedAtEnd.nextText, '@pomodoro ')
  assert.equal(insertedAtEnd.nextCursor, 10)

  const tokens = tokenizeMentions('Dùng @calendar và @todo tối nay')
  assert.equal(tokens.filter((t) => t.type === 'mention').length, 2)
  assert.equal(
    tokens
      .filter((t) => t.type === 'mention')
      .map((t) => t.domain)
      .join(','),
    'calendar,todo',
  )

  assert.equal(maskApiKeyPreview('AIzaSyABCDEFGHIJKLMN1234'), 'AIzaSy••••••1234')
  assert.equal(maskApiKeyPreview(''), '')
  assert.ok(validateGeminiApiKeyInput(''))
  assert.ok(validateGeminiApiKeyInput('short'))
  assert.equal(validateGeminiApiKeyInput('AIzaSyD1234567890abcdefghijk123456'), null)
})

test('parseMarkdownBlocks parses code blocks, GFM tables, lists, headings, and blockquotes', () => {
  const md = [
    '## Kế hoạch ôn tập',
    '',
    '```ts',
    'const x = 42',
    'console.log(x)',
    '```',
    '',
    '| Môn học | Thời lượng |',
    '| --- | --- |',
    '| Vi xử lý | 90p |',
    '| Hệ điều hành | 60p |',
    '',
    '- Bước một',
    '- Bước hai',
    '',
    '1. Khởi động Pomodoro',
    '2. Tổng kết',
    '',
    '> Nhớ nghỉ 5 phút sau mỗi phiên.',
  ].join('\n')

  const blocks = parseMarkdownBlocks(md)
  assert.equal(blocks[0].type, 'heading')
  assert.equal(blocks[1].type, 'code')
  if (blocks[1].type === 'code') {
    assert.equal(blocks[1].language, 'ts')
    assert.equal(blocks[1].code, 'const x = 42\nconsole.log(x)')
  }
  assert.equal(blocks[2].type, 'table')
  if (blocks[2].type === 'table') {
    assert.deepEqual(blocks[2].headers, ['Môn học', 'Thời lượng'])
    assert.equal(blocks[2].rows.length, 2)
    assert.deepEqual(blocks[2].rows[0], ['Vi xử lý', '90p'])
  }
  assert.equal(blocks[3].type, 'ul')
  assert.equal(blocks[4].type, 'ol')
  assert.equal(blocks[5].type, 'blockquote')
})

test('Dynamic Island resolves Live Activity priority, 30-minute upcoming events, and ambient preset cycling', () => {
  // Priority order: alert > split > pomodoro > audio > upcoming > idle
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: true,
      pomodoroStatus: 'running',
      audioPlaying: true,
      hasUpcomingEvent: true,
    }),
    'alert',
  )
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: false,
      pomodoroStatus: 'running',
      audioPlaying: true,
      hasUpcomingEvent: true,
    }),
    'split',
  )
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: false,
      pomodoroStatus: 'paused',
      audioPlaying: false,
      hasUpcomingEvent: true,
    }),
    'pomodoro',
  )
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: false,
      pomodoroStatus: 'idle',
      audioPlaying: true,
      hasUpcomingEvent: true,
    }),
    'audio',
  )
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: false,
      pomodoroStatus: 'idle',
      audioPlaying: false,
      hasUpcomingEvent: true,
    }),
    'upcoming',
  )
  assert.equal(
    resolveIslandCompactMode({
      hasAlert: false,
      pomodoroStatus: 'idle',
      audioPlaying: false,
      hasUpcomingEvent: false,
    }),
    'idle',
  )

  const refNow = new Date(2026, 11, 18, 10, 0, 0) // 10:00:00
  const events = [
    {
      id: 'ev-allday',
      title: 'Sự kiện cả ngày',
      description: '',
      location: '',
      startAt: new Date(2026, 11, 18, 0, 0, 0).toISOString(),
      endAt: new Date(2026, 11, 18, 23, 59, 59).toISOString(),
      allDay: true,
      color: 'personal',
      recurrence: 'none',
      recurrenceDays: [],
      recurrenceUntil: null,
      reminders: [10],
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: 'ev-far',
      title: 'Họp chiều muộn',
      description: '',
      location: '',
      startAt: new Date(2026, 11, 18, 10, 45, 0).toISOString(), // 45m away (>30m)
      endAt: new Date(2026, 11, 18, 11, 30, 0).toISOString(),
      allDay: false,
      color: 'work',
      recurrence: 'none',
      recurrenceDays: [],
      recurrenceUntil: null,
      reminders: [10],
      createdAt: 2,
      updatedAt: 2,
    },
    {
      id: 'ev-soon-recurring',
      title: 'Standup nhóm Orbit',
      description: '',
      location: 'Meet',
      startAt: new Date(2026, 11, 14, 10, 18, 0).toISOString(), // daily recurring at 10:18
      endAt: new Date(2026, 11, 14, 10, 35, 0).toISOString(),
      allDay: false,
      color: 'project',
      recurrence: 'daily',
      recurrenceDays: [],
      recurrenceUntil: null,
      reminders: [10],
      createdAt: 3,
      updatedAt: 3,
    },
  ]

  const upcoming = findUpcomingCalendarEvent(events, refNow.getTime(), 30)
  assert.ok(upcoming)
  assert.equal(upcoming.eventId, 'ev-soon-recurring')
  assert.equal(upcoming.minutesUntil, 18)
  assert.equal(upcoming.startTimeLabel, '10:18')
  assert.equal(formatUpcomingCountdown(upcoming.minutesUntil), 'còn 18p')
  assert.equal(formatUpcomingCountdown(0), 'Sắp bắt đầu')
  assert.equal(formatTimeHHMM(new Date(2026, 11, 18, 8, 5, 0)), '08:05')

  // Outside 30m window returns null
  const noneSoon = findUpcomingCalendarEvent([events[0], events[1]], refNow.getTime(), 30)
  assert.equal(noneSoon, null)

  // Ambient preset cycling wraps cleanly
  const ids = ['deep-coding', 'night-rain', 'reading']
  assert.equal(cycleAmbientPresetId(null, ids, 1), 'deep-coding')
  assert.equal(cycleAmbientPresetId('deep-coding', ids, 1), 'night-rain')
  assert.equal(cycleAmbientPresetId('reading', ids, 1), 'deep-coding')
  assert.equal(cycleAmbientPresetId('deep-coding', ids, -1), 'reading')
})

test('Dynamic Island Live Alert bridge emits 4s alerts and unsubscribes cleanly', () => {
  const received = []
  const unsubscribe = subscribeDynamicIslandAlerts((alert) => received.push(alert))

  const emitted = emitDynamicIslandAlert({
    kind: 'cheer',
    emoji: '🔥',
    title: '@alice vừa thả 🔥',
    subtitle: 'Phòng Deep Focus',
  })

  assert.equal(received.length, 1)
  assert.equal(received[0].id, emitted.id)
  assert.equal(received[0].durationMs, 4000)
  assert.equal(received[0].emoji, '🔥')

  unsubscribe()
  emitDynamicIslandAlert({
    kind: 'pomodoro',
    title: 'Hoàn thành phiên Focus!',
  })
  assert.equal(received.length, 1)
})

test('Document PiP feature detection and compact/expanded window resize math', () => {
  assert.deepEqual(PIP_COMPACT_SIZE, { width: 340, height: 84 })
  assert.deepEqual(PIP_EXPANDED_SIZE, { width: 340, height: 180 })

  assert.equal(isDocumentPipSupported(undefined), false)
  assert.equal(isDocumentPipSupported({}), false)
  assert.equal(
    isDocumentPipSupported({
      documentPictureInPicture: {
        requestWindow: async () => ({}) ,
      },
    }),
    true,
  )

  // Expanding from 340x84 inner (with 34px OS chrome) to 340x180 inner
  const expand = computePipResizeDelta(
    { innerWidth: 340, innerHeight: 84, outerWidth: 356, outerHeight: 118 },
    PIP_EXPANDED_SIZE,
  )
  assert.equal(expand.deltaW, 0)
  assert.equal(expand.deltaH, 96)
  assert.equal(expand.outerTargetW, 356)
  assert.equal(expand.outerTargetH, 214)

  // Collapsing back from 340x180 inner to 340x84 inner
  const collapse = computePipResizeDelta(
    { innerWidth: 340, innerHeight: 180, outerWidth: 356, outerHeight: 214 },
    PIP_COMPACT_SIZE,
  )
  assert.equal(collapse.deltaW, 0)
  assert.equal(collapse.deltaH, -96)
  assert.equal(collapse.outerTargetH, 118)
})

test('Hub Agent defaults to gemini-3.5-flash-lite, sanitizes custom models, and formats JSON errors cleanly', () => {
  assert.equal(DEFAULT_GEMINI_MODEL, 'gemini-3.5-flash-lite')
  assert.equal(sanitizeGeminiModelInput('models/gemini-3.6-flash'), 'gemini-3.6-flash')
  assert.equal(sanitizeGeminiModelInput('  gemini-3.5-flash-lite  '), 'gemini-3.5-flash-lite')
  assert.equal(sanitizeGeminiModelInput('invalid model!'), 'gemini-3.5-flash-lite')
  assert.equal(formatModelBadgeLabel('gemini-3.5-flash-lite'), '3.5-flash-lite')

  const rawJsonErr =
    'Lỗi Gemini API (404): {"error":{"code":404,"message":"models/gemini-2.5-flash is not found for API version v1beta","status":"NOT_FOUND"}}'
  const friendly = formatFriendlyAgentError(rawJsonErr)
  assert.equal(friendly.includes('{'), false)
  assert.ok(friendly.includes('models/gemini-2.5-flash is not found'))
})
