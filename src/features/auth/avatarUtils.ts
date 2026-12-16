const AVATAR_BG_PALETTE = [
  '#4F46E5', // Indigo
  '#059669', // Emerald
  '#0284C7', // Sky
  '#7C3AED', // Violet
  '#D97706', // Amber
  '#E11D48', // Rose
  '#0D9488', // Teal
  '#2563EB', // Blue
]

export function getUsernameInitial(username: string | null | undefined): string {
  const trimmed = username?.trim()
  if (!trimmed) return 'U'
  return trimmed.charAt(0).toUpperCase()
}

export function getDeterministicAvatarColor(username: string | null | undefined): string {
  const input = (username?.trim().toLowerCase() || 'engineer')
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  return AVATAR_BG_PALETTE[hash % AVATAR_BG_PALETTE.length] ?? AVATAR_BG_PALETTE[0]
}

function encodeSvgDataUrl(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').trim()
  return `data:image/svg+xml;utf8,${encodeURIComponent(compact)}`
}

export interface PresetAvatar {
  id: string
  label: string
  url: string
}

export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: 'terminal',
    label: 'Terminal',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#09090B"/><path d="M18 22L30 32L18 42" stroke="#10B981" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M34 42H46" stroke="#10B981" stroke-width="4.5" stroke-linecap="round"/></svg>`,
    ),
  },
  {
    id: 'code',
    label: 'Code',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#0F172A"/><path d="M24 23L15 32L24 41M40 23L49 32L40 41M35 19L29 45" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
    ),
  },
  {
    id: 'chip',
    label: 'Core',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#1E1B4B"/><rect x="21" y="21" width="22" height="22" rx="4" stroke="#818CF8" stroke-width="3.5" fill="none"/><rect x="28" y="28" width="8" height="8" rx="1.5" fill="#A5B4FC"/><path d="M27 14V21M37 14V21M27 43V50M37 43V50M14 27H21M14 37H21M43 27H50M43 37H50" stroke="#818CF8" stroke-width="3" stroke-linecap="round"/></svg>`,
    ),
  },
  {
    id: 'bolt',
    label: 'Focus',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#18181B"/><path d="M35 14L19 35H31L29 50L45 29H33L35 14Z" fill="#F59E0B"/></svg>`,
    ),
  },
  {
    id: 'orbit',
    label: 'Orbit',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#1E293B"/><circle cx="32" cy="32" r="7" fill="#93C5FD"/><ellipse cx="32" cy="32" rx="20" ry="9" transform="rotate(-30 32 32)" stroke="#C4B5FD" stroke-width="3" fill="none"/><circle cx="46" cy="24" r="3" fill="#6EE7B7"/></svg>`,
    ),
  },
  {
    id: 'hex',
    label: 'Hex',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#082F49"/><polygon points="32,14 48,23 48,41 32,50 16,41 16,23" stroke="#22D3EE" stroke-width="3.5" fill="none"/><circle cx="32" cy="32" r="5" fill="#22D3EE"/></svg>`,
    ),
  },
  {
    id: 'bot',
    label: 'Agent',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#1F1635"/><rect x="17" y="22" width="30" height="22" rx="7" stroke="#F472B6" stroke-width="3.5" fill="none"/><circle cx="27" cy="33" r="3" fill="#F9A8D4"/><circle cx="37" cy="33" r="3" fill="#F9A8D4"/><path d="M32 14V22" stroke="#F472B6" stroke-width="3.5" stroke-linecap="round"/></svg>`,
    ),
  },
  {
    id: 'pulse',
    label: 'Signal',
    url: encodeSvgDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#042F2E"/><path d="M13 33H22L27 20L34 44L39 29L43 33H51" stroke="#2DD4BF" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`,
    ),
  },
]

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_INPUT_BYTES = 10 * 1024 * 1024 // 10MB source limit before downscaling

export interface CompressedAvatarResult {
  dataUrl: string
  sizeKb: number
  format: 'webp' | 'jpeg'
}

/**
 * Center-crops an image file to a 1:1 square, resizes to 128x128 on an offscreen canvas,
 * and compresses at quality 0.8 (WebP with JPEG fallback) into a compact Data URL.
 */
export async function compressImageToAvatarDataUrl(
  file: File,
): Promise<CompressedAvatarResult> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Chỉ hỗ trợ định dạng ảnh JPG, PNG hoặc WebP.')
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ảnh gốc vượt quá 10MB. Vui lòng chọn ảnh nhẹ hơn.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Không thể đọc file ảnh này.'))
      el.src = objectUrl
    })

    const size = 128
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.')
    }

    // Center-square crop
    const srcW = img.naturalWidth || img.width
    const srcH = img.naturalHeight || img.height
    const side = Math.min(srcW, srcH)
    const sx = Math.max(0, (srcW - side) / 2)
    const sy = Math.max(0, (srcH - side) / 2)

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)

    let dataUrl = canvas.toDataURL('image/webp', 0.8)
    let format: 'webp' | 'jpeg' = 'webp'

    // Fallback to JPEG 0.8 if WebP encoding isn't supported by browser
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      format = 'jpeg'
    }

    const sizeKb = Math.max(0.1, Number(((dataUrl.length * 3) / 4 / 1024).toFixed(1)))
    return { dataUrl, sizeKb, format }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function isValidAvatarInputUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('data:image/')) return true
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}
