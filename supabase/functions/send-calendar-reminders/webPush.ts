/**
 * Zero-dependency Web Push implementation using standard Web Crypto API.
 * - RFC 8292: VAPID Authentication (ECDSA P-256 / ES256 JWT)
 * - RFC 8291: Message Encryption for Web Push (aes128gcm)
 *
 * Compatible with Deno (Supabase Edge Functions), Node 20+, Apple Push (iOS 16.4+ PWA),
 * Google FCM (Android / Chrome), Mozilla Autopush, and Windows WNS.
 */

export interface PushSubscriptionInput {
  endpoint: string
  p256dh: string
  auth: string
}

export interface VapidConfig {
  publicKey: string
  privateKey: string
  subject: string
}

export interface WebPushResult {
  ok: boolean
  status: number
  gone: boolean
  body?: string
}

const textEncoder = new TextEncoder()

export function base64UrlToBytes(b64url: string): Uint8Array {
  const cleaned = b64url.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padding = cleaned.length % 4 === 0 ? '' : '='.repeat(4 - (cleaned.length % 4))
  const binary = atob(cleaned + padding)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  let total = 0
  for (const arr of arrays) total += arr.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const arr of arrays) {
    out.set(arr, offset)
    offset += arr.length
  }
  return out
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buf).set(bytes)
  return buf
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, toArrayBuffer(data))
  return new Uint8Array(sig)
}

async function hkdfExpandSingleBlock(
  prk: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const full = await hmacSha256(prk, concatBytes(info, new Uint8Array([1])))
  return full.slice(0, length)
}

/**
 * Signs an RFC 8292 VAPID ES256 JWT and returns the `Authorization` header value:
 * `vapid t=<jwt>, k=<vapidPublicKey>`
 */
export async function createVapidAuthHeader(
  endpoint: string,
  vapid: VapidConfig,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<string> {
  const pubBytes = base64UrlToBytes(vapid.publicKey)
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key (expected 65-byte uncompressed P-256 key)')
  }

  const x = bytesToBase64Url(pubBytes.slice(1, 33))
  const y = bytesToBase64Url(pubBytes.slice(33, 65))
  const d = vapid.privateKey.trim()

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d, ext: true },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )

  const aud = new URL(endpoint).origin
  const headerB64 = bytesToBase64Url(textEncoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const payloadB64 = bytesToBase64Url(
    textEncoder.encode(
      JSON.stringify({
        aud,
        exp: nowSec + 12 * 3600,
        sub: vapid.subject,
      }),
    ),
  )

  const signingInput = `${headerB64}.${payloadB64}`
  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    toArrayBuffer(textEncoder.encode(signingInput)),
  )
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuffer))

  return `vapid t=${signingInput}.${sigB64}, k=${vapid.publicKey.trim()}`
}

/**
 * Encrypts a UTF-8 push payload per RFC 8291 (`aes128gcm`).
 */
export async function encryptWebPushPayload(
  plaintext: Uint8Array,
  userPublicKeyB64: string,
  userAuthB64: string,
): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlToBytes(userPublicKeyB64)
  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Invalid subscriber p256dh key')
  }
  const authSecret = base64UrlToBytes(userAuthB64)
  if (authSecret.length < 16) {
    throw new Error('Invalid subscriber auth secret')
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits'],
  )
  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey))

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: uaPublicKey },
      asKeyPair.privateKey,
      256,
    ),
  )

  // RFC 8291 Section 3.3 — Key Derivation
  const prkKey = await hmacSha256(authSecret, ecdhSecret)
  const keyInfo = concatBytes(
    textEncoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes,
  )
  const ikm = await hkdfExpandSingleBlock(prkKey, keyInfo, 32)

  // RFC 8188 / RFC 8291 Section 3.4 — Content Encryption Key & Nonce
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmacSha256(salt, ikm)
  const cek = await hkdfExpandSingleBlock(prk, textEncoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdfExpandSingleBlock(prk, textEncoder.encode('Content-Encoding: nonce\0'), 12)

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  )

  // Delimiter 0x02 signals the final plaintext record (RFC 8188 Section 2)
  const paddedPlaintext = concatBytes(plaintext, new Uint8Array([0x02]))
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonce) },
      aesKey,
      toArrayBuffer(paddedPlaintext),
    ),
  )

  // RFC 8188 Header: salt(16) || rs(4, uint32 BE) || idlen(1) || keyid(as_public, 65)
  const recordSize = new Uint8Array(4)
  new DataView(recordSize.buffer).setUint32(0, 4096, false)

  return concatBytes(
    salt,
    recordSize,
    new Uint8Array([asPublicBytes.length]),
    asPublicBytes,
    ciphertext,
  )
}

/**
 * Encrypts and delivers a Web Push notification to a push service endpoint.
 */
export async function sendWebPush(
  subscription: PushSubscriptionInput,
  payload: Record<string, unknown>,
  vapid: VapidConfig,
  ttlSeconds = 3600,
): Promise<WebPushResult> {
  const plaintext = textEncoder.encode(JSON.stringify(payload))
  const encryptedBody = await encryptWebPushPayload(
    plaintext,
    subscription.p256dh,
    subscription.auth,
  )
  const authHeader = await createVapidAuthHeader(subscription.endpoint, vapid)

  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body: toArrayBuffer(encryptedBody),
  })

  const gone = res.status === 404 || res.status === 410
  const body = res.ok ? undefined : await res.text().catch(() => '')
  return {
    ok: res.ok,
    status: res.status,
    gone,
    body,
  }
}
