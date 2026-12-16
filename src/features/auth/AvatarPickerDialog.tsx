import * as React from 'react'
import { AlertCircle, Check, ImageUp, Link2, Sparkles, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from './AuthContext'
import { UserAvatar } from './UserAvatar'
import {
  compressImageToAvatarDataUrl,
  isValidAvatarInputUrl,
  PRESET_AVATARS,
} from './avatarUtils'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface AvatarPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type PickerTab = 'upload' | 'url' | 'preset'

export function AvatarPickerDialog({ open, onOpenChange }: AvatarPickerDialogProps) {
  const { username, avatarUrl, updateAvatarUrl } = useAuth()
  const { toast } = useToast()

  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [tab, setTab] = React.useState<PickerTab>('preset')
  const [draftUrl, setDraftUrl] = React.useState<string | null>(avatarUrl)
  const [urlInput, setUrlInput] = React.useState('')
  const [uploadMeta, setUploadMeta] = React.useState<string | null>(null)
  const [urlBroken, setUrlBroken] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setDraftUrl(avatarUrl)
    setUrlInput(avatarUrl && /^https?:\/\//i.test(avatarUrl) ? avatarUrl : '')
    setUploadMeta(null)
    setUrlBroken(false)
    setError(null)
    if (avatarUrl && /^https?:\/\//i.test(avatarUrl)) {
      setTab('url')
    } else if (avatarUrl && avatarUrl.startsWith('data:image/svg+xml')) {
      setTab('preset')
    } else {
      setTab('upload')
    }
  }, [open, avatarUrl])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    setUrlBroken(false)
    try {
      const result = await compressImageToAvatarDataUrl(file)
      setDraftUrl(result.dataUrl)
      setUploadMeta(`128×128 ${result.format.toUpperCase()} • ${result.sizeKb} KB`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý file ảnh.')
    }
  }

  const handleUrlInputChange = (val: string) => {
    setUrlInput(val)
    setError(null)
    setUrlBroken(false)
    setUploadMeta(null)
    const trimmed = val.trim()
    if (!trimmed) {
      setDraftUrl(null)
      return
    }
    if (isValidAvatarInputUrl(trimmed)) {
      setDraftUrl(trimmed)
    } else {
      setDraftUrl(null)
    }
  }

  const handleSelectPreset = (presetUrl: string) => {
    setError(null)
    setUrlBroken(false)
    setUploadMeta('SVG Preset tối giản')
    setDraftUrl(presetUrl)
  }

  const handleSave = async () => {
    setError(null)
    if (tab === 'url' && urlInput.trim() && !isValidAvatarInputUrl(urlInput)) {
      setError('Đường dẫn ảnh phải bắt đầu bằng https:// hoặc http://.')
      return
    }
    if (urlBroken) {
      setError('Không thể tải ảnh từ URL này. Vui lòng kiểm tra lại link.')
      return
    }

    setSaving(true)
    try {
      const res = await updateAvatarUrl(draftUrl)
      if (res.error) {
        setError(res.error)
      } else {
        toast({
          title: draftUrl ? 'Đã cập nhật Avatar' : 'Đã đặt lại Avatar mặc định',
          variant: 'success',
        })
        onOpenChange(false)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleResetDefault = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await updateAvatarUrl(null)
      if (res.error) {
        setError(res.error)
      } else {
        setDraftUrl(null)
        setUrlInput('')
        setUploadMeta(null)
        toast({ title: 'Đã xóa avatar về mặc định theo tên', variant: 'success' })
        onOpenChange(false)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tùy chỉnh Avatar</DialogTitle>
          <DialogDescription>
            Tải ảnh (tự crop vuông &amp; nén 128×128), dán link ảnh hoặc chọn bộ biểu tượng kỹ sư
            lưu riêng cho @{username ?? 'user'}.
          </DialogDescription>
        </DialogHeader>

        {/* Live Preview */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-border/80 bg-muted/20 py-4 px-3">
          <UserAvatar
            username={username}
            avatarUrl={draftUrl}
            size="xl"
            onImageLoad={() => setUrlBroken(false)}
            onImageError={() => {
              if (tab === 'url' && draftUrl) setUrlBroken(true)
            }}
          />
          <div className="mt-2.5 font-mono text-xs font-medium text-foreground">
            @{username ?? 'user'}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            {urlBroken
              ? 'Không tải được ảnh xem trước'
              : uploadMeta
                ? uploadMeta
                : draftUrl
                  ? 'Xem trước avatar mới'
                  : 'Mặc định theo chữ cái đầu'}
          </div>
        </div>

        {/* 3-Mode Tab Bar */}
        <div className="grid grid-cols-3 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => {
              setTab('upload')
              setError(null)
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              tab === 'upload'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <ImageUp className="size-3.5" />
            Tải ảnh
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('url')
              setError(null)
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              tab === 'url'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Link2 className="size-3.5" />
            Dán URL
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('preset')
              setError(null)
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              tab === 'preset'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Sparkles className="size-3.5" />
            Có sẵn
          </button>
        </div>

        {/* Tab 1: Upload & Canvas Compress */}
        {tab === 'upload' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background/60 px-4 py-6 text-center transition-colors hover:border-ring/60 hover:bg-accent/40 cursor-pointer"
            >
              <ImageUp className="size-6 text-muted-foreground" />
              <div className="text-xs font-medium">Chọn ảnh từ máy (JPG, PNG, WebP)</div>
              <div className="font-mono text-[10px] text-muted-foreground">
                Tự động cắt vuông ở giữa &amp; nén 128×128 (chất lượng 0.8) trên trình duyệt
              </div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        )}

        {/* Tab 2: Direct Image URL */}
        {tab === 'url' && (
          <div className="space-y-2">
            <Label htmlFor="avatar-url-input" className="text-xs">
              Đường dẫn ảnh trực tiếp (URL)
            </Label>
            <Input
              id="avatar-url-input"
              value={urlInput}
              onChange={(e) => handleUrlInputChange(e.target.value)}
              placeholder="https://avatars.githubusercontent.com/u/..."
              className="font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground">
              Ảnh sẽ tự động hiển thị xem trước ở khung tròn phía trên trước khi bạn bấm Lưu.
            </p>
          </div>
        )}

        {/* Tab 3: 8 Built-in Minimalist Engineer SVG Presets */}
        {tab === 'preset' && (
          <div className="grid grid-cols-4 gap-2.5">
            {PRESET_AVATARS.map((preset) => {
              const selected = draftUrl === preset.url
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.url)}
                  className={cn(
                    'relative flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-all cursor-pointer',
                    selected
                      ? 'border-primary bg-primary/10 ring-1 ring-primary/40'
                      : 'border-border bg-background/60 hover:border-foreground/30',
                  )}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="size-10 rounded-full object-cover"
                  />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {preset.label}
                  </span>
                  {selected && (
                    <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="size-2.5" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={saving || (!avatarUrl && !draftUrl)}
            onClick={() => void handleResetDefault()}
            className="gap-1.5 text-xs text-muted-foreground hover:text-destructive sm:mr-auto"
          >
            <Trash2 className="size-3.5" />
            Xóa avatar
          </Button>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving || urlBroken}
              onClick={() => void handleSave()}
            >
              {saving ? 'Đang lưu...' : 'Lưu Avatar'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
