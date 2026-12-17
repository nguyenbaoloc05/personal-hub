import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendWebPush, type VapidConfig } from './webPush.ts'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface CalendarEventRow {
  id: string
  user_id: string
  title: string
  description: string
  location: string
  start_at: string
  end_at: string
  all_day: boolean
  color: string
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly'
  recurrence_days: number[]
  recurrence_until: string | null
  reminders: number[]
}

interface PushSubscriptionRow {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  timezone: string | null
}

interface RuntimeSecrets {
  vapidPublicKey: string
  vapidPrivateKey: string
  vapidSubject: string
  cronSecret: string
}

interface ZonedParts {
  year: number
  month: number // 1..12
  day: number // 1..31
  hour: number // 0..23
  minute: number // 0..59
  second: number // 0..59
  weekday: number // 0=Sun..6=Sat
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

function safeTimezone(tz: string | null | undefined): string {
  const candidate = (tz || '').trim() || 'Asia/Ho_Chi_Minh'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate })
    return candidate
  } catch {
    return 'Asia/Ho_Chi_Minh'
  }
}

function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  })
  const parts = fmt.formatToParts(date)
  const map: Record<string, string> = {}
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: WEEKDAY_MAP[map.weekday] ?? 0,
  }
}

/**
 * Converts a wall-clock time in an IANA time zone into exact UTC epoch milliseconds.
 */
function zonedWallClockToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): number {
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second)
  let guess = targetAsUtc
  for (let i = 0; i < 2; i++) {
    const actual = getZonedParts(new Date(guess), timeZone)
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    )
    const diff = targetAsUtc - actualAsUtc
    if (diff === 0) break
    guess += diff
  }
  return guess
}

function formatReminderLabel(minutes: number): string {
  if (minutes === 0) return 'Đúng giờ'
  if (minutes < 60) return `Còn ${minutes} phút nữa`
  if (minutes % 1440 === 0) return `Còn ${minutes / 1440} ngày nữa`
  if (minutes % 60 === 0) return `Còn ${minutes / 60} giờ nữa`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `Còn ${h}g ${m}p nữa`
}

function formatTimeRangeInTz(
  startMs: number,
  endMs: number,
  allDay: boolean,
  timeZone: string,
): string {
  if (allDay) return 'Cả ngày'
  const fmt = new Intl.DateTimeFormat('vi-VN', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return `${fmt.format(new Date(startMs))} – ${fmt.format(new Date(endMs))}`
}

function addDaysYmd(y: number, m: number, d: number, delta: number): { year: number; month: number; day: number } {
  const dt = new Date(Date.UTC(y, m - 1, d + delta))
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  }
}

function weekdayOfYmd(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

function compareYmd(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  if (a.year !== b.year) return a.year - b.year
  if (a.month !== b.month) return a.month - b.month
  return a.day - b.day
}

function daysInMonthUtc(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function expandEventOccurrencesInRange(
  ev: CalendarEventRow,
  rangeStartMs: number,
  rangeEndMs: number,
  timeZone: string,
): Array<{ startMs: number; endMs: number }> {
  const baseStartMs = Date.parse(ev.start_at)
  const baseEndMs = Date.parse(ev.end_at)
  if (!Number.isFinite(baseStartMs) || !Number.isFinite(baseEndMs)) return []

  const durationMs = Math.max(ev.all_day ? 86_400_000 - 1 : 60_000, baseEndMs - baseStartMs)

  if (ev.recurrence === 'none') {
    if (baseStartMs >= rangeStartMs && baseStartMs <= rangeEndMs) {
      return [{ startMs: baseStartMs, endMs: baseStartMs + durationMs }]
    }
    return []
  }

  let effectiveEndMs = rangeEndMs
  if (ev.recurrence_until && /^\d{4}-\d{2}-\d{2}$/.test(ev.recurrence_until)) {
    const [uy, um, ud] = ev.recurrence_until.split('-').map(Number)
    const untilMs = zonedWallClockToUtcMs(uy, um, ud, 23, 59, 59, timeZone) + 999
    effectiveEndMs = Math.min(effectiveEndMs, untilMs)
  }
  if (effectiveEndMs < baseStartMs) return []

  const baseParts = getZonedParts(new Date(baseStartMs), timeZone)
  const rangeStartParts = getZonedParts(new Date(Math.max(baseStartMs, rangeStartMs) - 86_400_000), timeZone)
  const rangeEndParts = getZonedParts(new Date(effectiveEndMs + 86_400_000), timeZone)

  const out: Array<{ startMs: number; endMs: number }> = []

  if (ev.recurrence === 'daily' || ev.recurrence === 'weekly') {
    const allowedWeekdays =
      ev.recurrence === 'weekly'
        ? new Set(
            Array.isArray(ev.recurrence_days) && ev.recurrence_days.length > 0
              ? ev.recurrence_days
              : [baseParts.weekday],
          )
        : null

    let cursor = { year: rangeStartParts.year, month: rangeStartParts.month, day: rangeStartParts.day }
    let guard = 0
    while (compareYmd(cursor, rangeEndParts) <= 0 && guard < 120) {
      guard++
      const wd = weekdayOfYmd(cursor.year, cursor.month, cursor.day)
      if (!allowedWeekdays || allowedWeekdays.has(wd)) {
        const candMs = zonedWallClockToUtcMs(
          cursor.year,
          cursor.month,
          cursor.day,
          baseParts.hour,
          baseParts.minute,
          baseParts.second,
          timeZone,
        )
        if (candMs >= baseStartMs && candMs >= rangeStartMs && candMs <= effectiveEndMs) {
          out.push({ startMs: candMs, endMs: candMs + durationMs })
        }
      }
      cursor = addDaysYmd(cursor.year, cursor.month, cursor.day, 1)
    }
  } else if (ev.recurrence === 'monthly') {
    let y = rangeStartParts.year
    let m = rangeStartParts.month
    let guard = 0
    while ((y < rangeEndParts.year || (y === rangeEndParts.year && m <= rangeEndParts.month)) && guard < 24) {
      guard++
      const day = Math.min(baseParts.day, daysInMonthUtc(y, m))
      const candMs = zonedWallClockToUtcMs(
        y,
        m,
        day,
        baseParts.hour,
        baseParts.minute,
        baseParts.second,
        timeZone,
      )
      if (candMs >= baseStartMs && candMs >= rangeStartMs && candMs <= effectiveEndMs) {
        out.push({ startMs: candMs, endMs: candMs + durationMs })
      }
      m += 1
      if (m > 12) {
        m = 1
        y += 1
      }
    }
  }

  return out
}

function constantTimeEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function resolveSecrets(supabaseAdmin: ReturnType<typeof createClient>): Promise<RuntimeSecrets> {
  let vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
  let vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
  let vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? ''
  let cronSecret = Deno.env.get('CRON_SECRET') ?? ''

  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject || !cronSecret) {
    const { data, error } = await supabaseAdmin.rpc('get_push_runtime_secrets')
    if (!error && data && typeof data === 'object') {
      const vaultMap = data as Record<string, string | undefined>
      if (!vapidPublicKey && vaultMap.vapid_public_key) vapidPublicKey = vaultMap.vapid_public_key
      if (!vapidPrivateKey && vaultMap.vapid_private_key) vapidPrivateKey = vaultMap.vapid_private_key
      if (!vapidSubject && vaultMap.vapid_subject) vapidSubject = vaultMap.vapid_subject
      if (!cronSecret && vaultMap.cron_secret) cronSecret = vaultMap.cron_secret
    }
  }

  return {
    vapidPublicKey,
    vapidPrivateKey,
    vapidSubject: vapidSubject || 'mailto:admin@personalhub.app',
    cronSecret,
  }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Missing Supabase server credentials' }, 500)
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  try {
    const secrets = await resolveSecrets(supabaseAdmin)
    const vapid: VapidConfig = {
      publicKey: secrets.vapidPublicKey,
      privateKey: secrets.vapidPrivateKey,
      subject: secrets.vapidSubject,
    }

    let body: Record<string, unknown> = {}
    try {
      body = (await req.json()) as Record<string, unknown>
    } catch {
      body = {}
    }

    // ------------------------------------------------------------------------
    // MODE 1: Authenticated User "Test Push"
    // ------------------------------------------------------------------------
    const authHeader = req.headers.get('authorization') ?? ''
    if (body.action === 'test' && authHeader.toLowerCase().startsWith('bearer ')) {
      const jwt = authHeader.slice(7).trim()
      const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(jwt)
      if (userError || !userData?.user) {
        return jsonResponse({ error: 'Unauthorized user session' }, 401)
      }

      if (!vapid.publicKey || !vapid.privateKey) {
        return jsonResponse({ error: 'VAPID keys are not configured on server' }, 500)
      }

      const targetEndpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : ''
      let subQuery = supabaseAdmin
        .from('push_subscriptions')
        .select('id, user_id, endpoint, p256dh, auth, timezone')
        .eq('user_id', userData.user.id)
      if (targetEndpoint) {
        subQuery = subQuery.eq('endpoint', targetEndpoint)
      }

      const { data: subs, error: subsErr } = await subQuery
      if (subsErr) return jsonResponse({ error: subsErr.message }, 500)

      const rows = (subs ?? []) as PushSubscriptionRow[]
      if (rows.length === 0) {
        return jsonResponse({ ok: false, sent: 0, message: 'No registered push device found' })
      }

      let sent = 0
      let failed = 0
      const staleIds: string[] = []
      const errors: string[] = []

      for (const sub of rows) {
        try {
          const result = await sendWebPush(
            sub,
            {
              title: 'Nhắc lịch thử nghiệm — Personal Hub',
              body: 'Thông báo đẩy trên thiết bị này đã sẵn sàng (hoạt động cả khi khóa màn hình).',
              url: '/?tab=calendar',
              tag: `personal-hub-test-${Date.now()}`,
            },
            vapid,
          )
          if (result.ok) {
            sent++
          } else {
            failed++
            if (result.gone) staleIds.push(sub.id)
            errors.push(`HTTP ${result.status}: ${result.body ?? ''}`.slice(0, 140))
          }
        } catch (err) {
          failed++
          errors.push(err instanceof Error ? err.message : 'Push delivery failed')
        }
      }

      if (staleIds.length > 0) {
        await supabaseAdmin.from('push_subscriptions').delete().in('id', staleIds)
      }

      return jsonResponse({ ok: sent > 0, sent, failed, pruned: staleIds.length, errors })
    }

    // ------------------------------------------------------------------------
    // MODE 2: Scheduled pg_cron Sweep (x-cron-secret)
    // ------------------------------------------------------------------------
    const providedCronSecret = req.headers.get('x-cron-secret') ?? ''
    if (!secrets.cronSecret || !constantTimeEquals(providedCronSecret, secrets.cronSecret)) {
      return jsonResponse({ error: 'Unauthorized cron invocation' }, 401)
    }

    if (!vapid.publicKey || !vapid.privateKey) {
      return jsonResponse({ error: 'VAPID keys are not configured on server' }, 500)
    }

    const nowMs = Date.now()
    // 1. Load all active push subscriptions first — fast no-op when nobody is subscribed
    const { data: allSubs, error: subLoadErr } = await supabaseAdmin
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth, timezone')

    if (subLoadErr) {
      return jsonResponse({ error: subLoadErr.message }, 500)
    }

    const subscriptions = (allSubs ?? []) as PushSubscriptionRow[]
    if (subscriptions.length === 0) {
      return jsonResponse({ ok: true, users: 0, eventsChecked: 0, triggered: 0, sent: 0 })
    }

    const subsByUser = new Map<string, PushSubscriptionRow[]>()
    for (const sub of subscriptions) {
      const list = subsByUser.get(sub.user_id) ?? []
      list.push(sub)
      subsByUser.set(sub.user_id, list)
    }

    const userIds = Array.from(subsByUser.keys())
    const { data: allEvents, error: evLoadErr } = await supabaseAdmin
      .from('calendar_events')
      .select(
        'id, user_id, title, description, location, start_at, end_at, all_day, color, recurrence, recurrence_days, recurrence_until, reminders',
      )
      .in('user_id', userIds)

    if (evLoadErr) {
      return jsonResponse({ error: evLoadErr.message }, 500)
    }

    const events = (allEvents ?? []) as CalendarEventRow[]
    const windowStartMs = nowMs - 65_000
    const windowEndMs = nowMs + 60_000
    // Expand occurrences up to 31 days ahead so 1-day or custom multi-day reminders are captured
    const maxLookaheadMs = 31 * 86_400_000

    let triggered = 0
    let sent = 0
    let failed = 0
    const staleSubscriptionIds = new Set<string>()

    for (const ev of events) {
      const reminders = Array.isArray(ev.reminders) ? ev.reminders : []
      if (reminders.length === 0) continue

      const userSubs = subsByUser.get(ev.user_id)
      if (!userSubs || userSubs.length === 0) continue

      const maxReminderMins = Math.max(...reminders.filter((m) => Number.isFinite(m) && m >= 0), 0)
      const neededEndMs = nowMs + Math.min(maxLookaheadMs, maxReminderMins * 60_000 + 180_000)
      const userTz = safeTimezone(userSubs[0].timezone)

      const occurrences = expandEventOccurrencesInRange(
        ev,
        nowMs - 180_000,
        neededEndMs,
        userTz,
      )

      for (const occ of occurrences) {
        for (const mins of reminders) {
          if (!Number.isFinite(mins) || mins < 0) continue
          const triggerMs = occ.startMs - mins * 60_000
          if (triggerMs < windowStartMs || triggerMs > windowEndMs) continue

          const occurrenceIso = new Date(occ.startMs).toISOString()

          // Atomic deduplication via UNIQUE(event_id, reminder_minutes, occurrence_at)
          const { error: dedupeErr } = await supabaseAdmin
            .from('sent_notifications')
            .insert({
              event_id: ev.id,
              reminder_minutes: Math.round(mins),
              occurrence_at: occurrenceIso,
            })

          if (dedupeErr) {
            // 23505 = unique_violation -> already delivered in a prior tick
            if (dedupeErr.code === '23505') continue
            console.error('sent_notifications insert error:', dedupeErr.message)
            continue
          }

          triggered++
          const timeRange = formatTimeRangeInTz(occ.startMs, occ.endMs, ev.all_day, userTz)
          const bodyParts = [formatReminderLabel(mins), timeRange]
          if (ev.location?.trim()) bodyParts.push(ev.location.trim())

          const pushPayload = {
            title: ev.title,
            body: bodyParts.join(' • '),
            url: '/?tab=calendar',
            tag: `cal-${ev.id}-${occ.startMs}-${Math.round(mins)}`,
            eventId: ev.id,
          }

          await Promise.all(
            userSubs.map(async (sub) => {
              if (staleSubscriptionIds.has(sub.id)) return
              try {
                const res = await sendWebPush(sub, pushPayload, vapid)
                if (res.ok) {
                  sent++
                } else {
                  failed++
                  if (res.gone) staleSubscriptionIds.add(sub.id)
                }
              } catch (err) {
                failed++
                console.error('Web Push delivery error:', err)
              }
            }),
          )
        }
      }
    }

    if (staleSubscriptionIds.size > 0) {
      await supabaseAdmin
        .from('push_subscriptions')
        .delete()
        .in('id', Array.from(staleSubscriptionIds))
    }

    // Hourly housekeeping: prune deduplication logs older than 14 days
    if (new Date(nowMs).getUTCMinutes() === 0) {
      const cutoffIso = new Date(nowMs - 14 * 86_400_000).toISOString()
      await supabaseAdmin.from('sent_notifications').delete().lt('sent_at', cutoffIso)
    }

    return jsonResponse({
      ok: true,
      users: userIds.length,
      eventsChecked: events.length,
      triggered,
      sent,
      failed,
      pruned: staleSubscriptionIds.size,
    })
  } catch (err) {
    console.error('send-calendar-reminders unhandled error:', err)
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500,
    )
  }
})
