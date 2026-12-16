import * as React from 'react'
import { BellRing, CloudRain, Headphones, Volume2, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  AMBIENT_SOUND_OPTIONS,
  getAmbientState,
  getDesktopNotificationStatus,
  requestDesktopNotificationPermission,
  setAmbientSound,
  setAmbientVolume,
  subscribeAmbientState,
  type AmbientSoundKind,
  type DesktopNotificationStatus,
} from '@/lib/sound'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface AmbientSoundControlProps {
  compact?: boolean
  showNotificationToggle?: boolean
}

export function AmbientSoundControl({
  compact = false,
  showNotificationToggle = true,
}: AmbientSoundControlProps) {
  const { toast } = useToast()
  const [ambient, setAmbient] = React.useState(() => getAmbientState())
  const [notifStatus, setNotifStatus] = React.useState<DesktopNotificationStatus>(() =>
    getDesktopNotificationStatus(),
  )

  React.useEffect(() => {
    return subscribeAmbientState(() => {
      setAmbient(getAmbientState())
    })
  }, [])

  const handleSelect = (kind: AmbientSoundKind) => {
    setAmbientSound(kind)
  }

  const handleEnableNotifications = async () => {
    const next = await requestDesktopNotificationPermission()
    setNotifStatus(next)
    if (next === 'granted') {
      toast({
        title: 'Đã bật thông báo Desktop',
        description: 'Trình duyệt sẽ nhắc bạn khi hết phiên Pomodoro dù đang mở tab khác.',
        variant: 'success',
      })
    } else if (next === 'denied') {
      toast({
        title: 'Thông báo đang bị chặn',
        description: 'Bạn có thể cho phép lại trong cài đặt quyền của trình duyệt.',
      })
    }
  }

  const getIcon = (id: AmbientSoundKind) => {
    if (id === 'rain') return CloudRain
    if (id === 'brown') return Waves
    if (id === 'drone') return Headphones
    return Volume2
  }

  return (
    <div className={cn('space-y-2.5', compact && 'space-y-2')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <Headphones className="size-3 text-primary" />
          Focus Soundscape (Offline)
        </span>

        {showNotificationToggle && notifStatus !== 'unsupported' && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void handleEnableNotifications()}
            disabled={notifStatus === 'granted'}
            className="h-6 gap-1 px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
            title={
              notifStatus === 'granted'
                ? 'Thông báo Desktop đã được bật'
                : 'Bật thông báo Desktop khi hết giờ'
            }
          >
            <BellRing
              className={cn(
                'size-3',
                notifStatus === 'granted' && 'text-primary',
              )}
            />
            <span>
              {notifStatus === 'granted'
                ? 'Thông báo: Bật'
                : notifStatus === 'denied'
                  ? 'Thông báo: Chặn'
                  : 'Bật thông báo'}
            </span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {AMBIENT_SOUND_OPTIONS.map((opt) => {
          const Icon = getIcon(opt.id)
          const active = ambient.kind === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt.id)}
              data-testid={`ambient-sound-${opt.id}`}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                active
                  ? 'border-primary bg-primary/12 text-primary shadow-2xs'
                  : 'border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
              title={opt.hint}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{opt.label}</span>
            </button>
          )
        })}
      </div>

      {ambient.kind !== 'off' && (
        <div className="flex items-center gap-3 pt-0.5">
          <Volume2 className="size-3.5 text-muted-foreground shrink-0" />
          <input
            type="range"
            min={5}
            max={100}
            value={Math.round(ambient.volume * 100)}
            onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
            aria-label="Âm lượng nền Focus Soundscape"
            className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-primary)]"
          />
          <span className="w-8 text-right font-mono text-[10px] text-muted-foreground tabular-nums">
            {Math.round(ambient.volume * 100)}%
          </span>
        </div>
      )}
    </div>
  )
}
