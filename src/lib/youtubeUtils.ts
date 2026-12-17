import type { FocusPlaylistItem } from '@/db/types'

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/
const PLAYLIST_ID_RE = /^[a-zA-Z0-9_-]{10,80}$/

export type ParsedYouTubeSource =
  | {
      valid: true
      videoId: string | null
      playlistId: string | null
      kind: 'playlist' | 'video'
      normalizedUrl: string
    }
  | {
      valid: false
      error: string
    }

export const DEFAULT_FOCUS_PLAYLISTS: FocusPlaylistItem[] = [
  {
    id: 'yt-lofi-study',
    title: 'Lofi Girl — Beats to Study / Relax',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    videoId: 'jfKfPfyJRdk',
    playlistId: null,
    category: 'Lo-fi',
  },
  {
    id: 'yt-lofi-synthwave',
    title: 'Lofi Girl — Synthwave Radio (Coding)',
    url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
    videoId: '4xDzrJKXOOY',
    playlistId: null,
    category: 'Synthwave',
  },
  {
    id: 'yt-lofi-session',
    title: '1 A.M Study Session — Lo-fi Chill',
    url: 'https://www.youtube.com/watch?v=lTRiuFIWV54',
    videoId: 'lTRiuFIWV54',
    playlistId: null,
    category: 'Piano / Chill',
  },
  {
    id: 'yt-best-lofi',
    title: 'Best of Lofi Hip Hop — Deep Focus Mix',
    url: 'https://www.youtube.com/watch?v=n61ULEU7CO0',
    videoId: 'n61ULEU7CO0',
    playlistId: null,
    category: 'Ambient',
  },
]

export function parseYouTubeSource(rawInput: string): ParsedYouTubeSource {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { valid: false, error: 'Vui lòng dán đường dẫn YouTube.' }
  }

  let url: URL
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    url = new URL(withProtocol)
  } catch {
    return { valid: false, error: 'Đường dẫn YouTube không hợp lệ.' }
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const isYoutubeHost =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'youtu.be'

  if (!isYoutubeHost) {
    return { valid: false, error: 'Chỉ hỗ trợ liên kết từ youtube.com hoặc youtu.be.' }
  }

  let videoId: string | null = null
  const listParam = url.searchParams.get('list')?.trim() ?? null
  const playlistId = listParam && PLAYLIST_ID_RE.test(listParam) ? listParam : null

  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] ?? ''
    if (VIDEO_ID_RE.test(seg)) {
      videoId = seg
    }
  } else {
    const vParam = url.searchParams.get('v')?.trim() ?? ''
    if (VIDEO_ID_RE.test(vParam)) {
      videoId = vParam
    } else {
      const segments = url.pathname.split('/').filter(Boolean)
      if (
        segments.length >= 2 &&
        (segments[0] === 'embed' || segments[0] === 'live' || segments[0] === 'shorts') &&
        VIDEO_ID_RE.test(segments[1])
      ) {
        videoId = segments[1]
      }
    }
  }

  if (!videoId && !playlistId) {
    return {
      valid: false,
      error: 'Không tìm thấy mã video hoặc playlist YouTube hợp lệ trong link.',
    }
  }

  const kind: 'playlist' | 'video' = playlistId ? 'playlist' : 'video'
  const normalizedUrl = videoId
    ? playlistId
      ? `https://www.youtube.com/watch?v=${videoId}&list=${playlistId}`
      : `https://www.youtube.com/watch?v=${videoId}`
    : `https://www.youtube.com/playlist?list=${playlistId}`

  return {
    valid: true,
    videoId,
    playlistId,
    kind,
    normalizedUrl,
  }
}

export function sanitizeFocusPlaylists(
  raw: unknown,
  fallback: FocusPlaylistItem[] = DEFAULT_FOCUS_PLAYLISTS,
): FocusPlaylistItem[] {
  if (raw === null || raw === undefined) {
    return fallback.map((item) => ({ ...item }))
  }
  if (!Array.isArray(raw)) {
    return fallback.map((item) => ({ ...item }))
  }

  const result: FocusPlaylistItem[] = []
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : ''
    if (!rawUrl) continue
    const parsed = parseYouTubeSource(rawUrl)
    const videoId =
      typeof rec.videoId === 'string' && VIDEO_ID_RE.test(rec.videoId)
        ? rec.videoId
        : parsed.valid
          ? parsed.videoId
          : null
    const playlistId =
      typeof rec.playlistId === 'string' && PLAYLIST_ID_RE.test(rec.playlistId)
        ? rec.playlistId
        : parsed.valid
          ? parsed.playlistId
          : null
    if (!videoId && !playlistId) continue

    const title =
      typeof rec.title === 'string' && rec.title.trim()
        ? rec.title.trim().slice(0, 90)
        : playlistId
          ? 'YouTube Playlist'
          : 'YouTube Study Stream'

    result.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `yt-${i + 1}`,
      title,
      url: parsed.valid ? parsed.normalizedUrl : rawUrl,
      videoId,
      playlistId,
      category:
        typeof rec.category === 'string' && rec.category.trim()
          ? rec.category.trim().slice(0, 32)
          : undefined,
    })
  }
  return result
}
