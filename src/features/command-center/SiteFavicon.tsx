import * as React from 'react'
import {
  BookOpen,
  Bot,
  Globe,
  Mail,
  PlayCircle,
  Sparkles,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const KNOWN_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  blackboard: BookOpen,
  gmail: Mail,
  chatgpt: Bot,
  gemini: Sparkles,
  youtube: PlayCircle,
  facebook: Users,
}

function getFallbackIcon(id: string, name: string): React.ComponentType<{ className?: string }> {
  const byId = KNOWN_ICONS[id.toLowerCase()]
  if (byId) return byId
  const lower = name.toLowerCase()
  if (lower.includes('mail')) return Mail
  if (lower.includes('gpt')) return Bot
  if (lower.includes('gemini')) return Sparkles
  if (lower.includes('youtube')) return PlayCircle
  if (lower.includes('facebook')) return Users
  if (lower.includes('blackboard') || lower.includes('learn')) return BookOpen
  return Globe
}

export function extractHostname(url: string): string | null {
  try {
    const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
    const parsed = new URL(normalized)
    return parsed.hostname || null
  } catch {
    return null
  }
}

interface SiteFaviconProps {
  url: string
  id?: string
  name: string
  className?: string
  muted?: boolean
}

export function SiteFavicon({ url, id = '', name, className, muted = false }: SiteFaviconProps) {
  const hostname = React.useMemo(() => extractHostname(url), [url])
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null)

  const faviconUrl = hostname
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`
    : null

  const FallbackIcon = getFallbackIcon(id, name)

  if (!faviconUrl || failedUrl === faviconUrl) {
    return <FallbackIcon className={cn('size-4', className)} />
  }

  return (
    <img
      src={faviconUrl}
      alt=""
      width={18}
      height={18}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(faviconUrl)}
      className={cn(
        'size-4.5 rounded-[3px] object-contain',
        muted && 'grayscale opacity-70',
        className,
      )}
    />
  )
}
