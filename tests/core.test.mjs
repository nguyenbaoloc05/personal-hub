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
const { resolveNowAndNext, getBlockStatus, parseHHMMToMinutes, minutesToHHMM } = await import(
  '@/features/command-center/timeBlockUtils'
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
