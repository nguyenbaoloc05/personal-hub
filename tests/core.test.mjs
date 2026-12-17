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
