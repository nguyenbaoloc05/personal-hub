import * as React from 'react'
import { getDeterministicAvatarColor, getUsernameInitial } from './avatarUtils'
import { cn } from '@/lib/utils'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

interface UserAvatarProps {
  username: string | null | undefined
  avatarUrl: string | null | undefined
  size?: AvatarSize
  className?: string
  onImageError?: () => void
  onImageLoad?: () => void
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'size-6 text-[11px]',
  sm: 'size-7 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-12 text-lg',
  xl: 'size-20 text-2xl',
}

export function UserAvatar({
  username,
  avatarUrl,
  size = 'sm',
  className,
  onImageError,
  onImageLoad,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null)
  const cleanUrl = avatarUrl?.trim() || null
  const showImage = Boolean(cleanUrl && failedSrc !== cleanUrl)

  const initial = getUsernameInitial(username)
  const bgColor = getDeterministicAvatarColor(username)

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/80 select-none font-mono font-semibold text-white shadow-xs',
        SIZE_CLASSES[size],
        className,
      )}
      style={!showImage ? { backgroundColor: bgColor } : undefined}
    >
      {showImage && cleanUrl ? (
        <img
          src={cleanUrl}
          alt={username ? `Avatar của ${username}` : 'Avatar'}
          className="size-full object-cover"
          referrerPolicy="no-referrer"
          onLoad={() => onImageLoad?.()}
          onError={() => {
            setFailedSrc(cleanUrl)
            onImageError?.()
          }}
        />
      ) : (
        <span aria-hidden="true">{initial}</span>
      )}
    </span>
  )
}
