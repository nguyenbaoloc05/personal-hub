import { supabase } from './supabase'

export interface DevicePushStatus {
  supported: boolean
  hasVapidKey: boolean
  permission: NotificationPermission | 'unsupported'
  subscribed: boolean
  endpoint: string | null
  deviceCount: number
  isIos: boolean
  isStandalone: boolean
  needsIosInstall: boolean
}

export function getVapidPublicKey(): string {
  const raw = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
  return typeof raw === 'string' ? raw.trim() : ''
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  // iPadOS 13+ reports MacIntel with touch points
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  const mq = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  )
  return mq || iosStandalone
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64String.trim()
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4)
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    return reg
  } catch {
    return null
  }
}

function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh'
  } catch {
    return 'Asia/Ho_Chi_Minh'
  }
}

export async function getCurrentDevicePushState(userId: string): Promise<DevicePushStatus> {
  const isIos = isIosDevice()
  const isStandalone = isStandalonePwa()
  const needsIosInstall = isIos && !isStandalone
  const hasVapidKey = getVapidPublicKey().length > 20
  const supported = isWebPushSupported()
  const permission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'

  let deviceCount = 0
  let savedEndpoints = new Set<string>()
  try {
    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('endpoint')
      .eq('user_id', userId)
    if (!error && Array.isArray(data)) {
      deviceCount = data.length
      savedEndpoints = new Set(data.map((row) => String(row.endpoint)))
    }
  } catch {
    // Non-fatal while offline
  }

  if (!supported) {
    return {
      supported: false,
      hasVapidKey,
      permission,
      subscribed: false,
      endpoint: null,
      deviceCount,
      isIos,
      isStandalone,
      needsIosInstall,
    }
  }

  let endpoint: string | null = null
  let subscribed = false
  try {
    const reg =
      (await navigator.serviceWorker.getRegistration('/')) ??
      (await registerPushServiceWorker())
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub && sub.endpoint) {
      endpoint = sub.endpoint
      subscribed = permission === 'granted' && savedEndpoints.has(sub.endpoint)
    }
  } catch {
    // Ignore SW query failure
  }

  return {
    supported: true,
    hasVapidKey,
    permission,
    subscribed,
    endpoint,
    deviceCount,
    isIos,
    isStandalone,
    needsIosInstall,
  }
}

export async function subscribeDeviceToPush(userId: string): Promise<DevicePushStatus> {
  const isIos = isIosDevice()
  const isStandalone = isStandalonePwa()
  if (isIos && !isStandalone) {
    throw new Error(
      'Trên iPhone, hãy bấm nút Chia sẻ (Share) → Thêm vào MH chính (Add to Home Screen), sau đó mở Personal Hub từ màn hình chính để bật thông báo đẩy.',
    )
  }

  if (!isWebPushSupported()) {
    throw new Error('Trình duyệt hoặc thiết bị hiện tại chưa hỗ trợ Web Push Notification.')
  }

  const vapidPublicKey = getVapidPublicKey()
  if (!vapidPublicKey) {
    throw new Error('Thiếu cấu hình VITE_VAPID_PUBLIC_KEY để đăng ký thông báo đẩy.')
  }

  const perm = await Notification.requestPermission()
  if (perm !== 'granted') {
    throw new Error(
      'Quyền thông báo đang bị từ chối. Hãy cấp quyền thông báo trong cài đặt trình duyệt cho trang này.',
    )
  }

  await registerPushServiceWorker()
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  const subJson = sub.toJSON()
  const p256dh = subJson.keys?.p256dh
  const auth = subJson.keys?.auth
  if (!sub.endpoint || !p256dh || !auth) {
    throw new Error('Không thể đọc khóa mã hóa Push Subscription từ trình duyệt.')
  }

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh,
      auth,
      user_agent: (navigator.userAgent || '').slice(0, 300),
      timezone: getLocalTimezone(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,endpoint' },
  )

  if (error) {
    throw new Error(`Không thể lưu đăng ký thiết bị lên Supabase: ${error.message}`)
  }

  return getCurrentDevicePushState(userId)
}

export async function unsubscribeDeviceFromPush(userId: string): Promise<DevicePushStatus> {
  if (isWebPushSupported()) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = reg ? await reg.pushManager.getSubscription() : null
      if (sub) {
        const endpoint = sub.endpoint
        await sub.unsubscribe().catch(() => false)
        await supabase
          .from('push_subscriptions')
          .delete()
          .eq('user_id', userId)
          .eq('endpoint', endpoint)
      }
    } catch {
      // Continue returning refreshed status
    }
  }
  return getCurrentDevicePushState(userId)
}

export async function sendTestWebPush(
  endpoint?: string | null,
): Promise<{ ok: boolean; sent: number; failed: number; message?: string }> {
  const { data, error } = await supabase.functions.invoke('send-calendar-reminders', {
    body: { action: 'test', endpoint: endpoint ?? undefined },
  })
  if (error) {
    return { ok: false, sent: 0, failed: 1, message: error.message }
  }
  const payload = (data ?? {}) as {
    ok?: boolean
    sent?: number
    failed?: number
    message?: string
    errors?: string[]
  }
  return {
    ok: Boolean(payload.ok),
    sent: Number(payload.sent ?? 0),
    failed: Number(payload.failed ?? 0),
    message: payload.message ?? payload.errors?.[0],
  }
}
