import * as React from 'react'
import { ArrowDown, ArrowUp, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import type { LaunchLink } from '@/db/types'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import { DEFAULT_BREAK_LINKS, DEFAULT_WORK_LINKS } from './launchConfig'
import { cn, createId } from '@/lib/utils'

interface LaunchLinksDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function LaunchLinksDialog({ open, onOpenChange }: LaunchLinksDialogProps) {
  const { settings, patchSettings } = useData()
  const { toast } = useToast()

  const [zone, setZone] = React.useState<'work' | 'break'>('work')
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [name, setName] = React.useState('')
  const [subtitle, setSubtitle] = React.useState('')
  const [url, setUrl] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  const currentLinks = zone === 'work' ? settings.workLinks : settings.breakLinks

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setSubtitle('')
    setUrl('')
    setError(null)
  }

  React.useEffect(() => {
    if (!open) return
    resetForm()
  }, [open, zone])

  const saveZoneLinks = async (nextLinks: LaunchLink[]) => {
    if (zone === 'work') {
      await patchSettings({ workLinks: nextLinks })
    } else {
      await patchSettings({ breakLinks: nextLinks })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = name.trim()
    const cleanUrl = normalizeUrl(url)
    if (!cleanName || !cleanUrl) {
      setError('Vui lòng nhập đầy đủ tên và đường dẫn URL.')
      return
    }
    try {
      new URL(cleanUrl)
    } catch {
      setError('Đường dẫn URL không hợp lệ.')
      return
    }

    const nextItem: LaunchLink = {
      id: editingId ?? createId(),
      name: cleanName,
      subtitle: subtitle.trim(),
      url: cleanUrl,
    }

    const nextLinks = editingId
      ? currentLinks.map((item) => (item.id === editingId ? nextItem : item))
      : [...currentLinks, nextItem]

    await saveZoneLinks(nextLinks)
    toast({
      title: editingId ? 'Đã cập nhật phím tắt Dock' : 'Đã thêm link vào Quick Launch Dock',
      variant: 'success',
    })
    resetForm()
  }

  const handleEdit = (item: LaunchLink) => {
    setEditingId(item.id)
    setName(item.name)
    setSubtitle(item.subtitle)
    setUrl(item.url)
    setError(null)
  }

  const handleDelete = async (id: string) => {
    const nextLinks = currentLinks.filter((item) => item.id !== id)
    await saveZoneLinks(nextLinks)
    if (editingId === id) resetForm()
    toast({ title: 'Đã xóa link khỏi Dock' })
  }

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= currentLinks.length) return
    const copy = [...currentLinks]
    const [moved] = copy.splice(index, 1)
    copy.splice(target, 0, moved)
    await saveZoneLinks(copy)
  }

  const handleResetDefaults = async () => {
    await saveZoneLinks(
      zone === 'work'
        ? DEFAULT_WORK_LINKS.map((l) => ({ ...l }))
        : DEFAULT_BREAK_LINKS.map((l) => ({ ...l })),
    )
    resetForm()
    toast({ title: 'Đã khôi phục bộ link mặc định', variant: 'success' })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tùy chỉnh Quick Launch Dock</DialogTitle>
          <DialogDescription>
            Mỗi tài khoản lưu bộ link riêng trong Supabase. 4 link đầu của Work Zone tự động nhận
            phím tắt Alt+1 đến Alt+4.
          </DialogDescription>
        </DialogHeader>

        {/* Zone Switcher */}
        <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setZone('work')}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              zone === 'work'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Work Zone ({settings.workLinks.length})
          </button>
          <button
            type="button"
            onClick={() => setZone('break')}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              zone === 'break'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Break Zone ({settings.breakLinks.length})
          </button>
        </div>

        {/* Add / Edit Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="dock-name" className="text-xs">
                Tên hiển thị
              </Label>
              <Input
                id="dock-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: GitHub, Notion..."
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="dock-subtitle" className="text-xs">
                Mô tả ngắn (tùy chọn)
              </Label>
              <Input
                id="dock-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="VD: Kho mã nguồn & PR"
                className="h-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="dock-url" className="text-xs">
              URL
            </Label>
            <Input
              id="dock-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="h-8 font-mono text-xs"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void handleResetDefaults()}
              className="h-7 gap-1 px-2 text-xs text-muted-foreground"
            >
              <RotateCcw className="size-3" />
              Mặc định
            </Button>

            <div className="flex items-center gap-1.5">
              {editingId && (
                <Button type="button" size="sm" variant="ghost" onClick={resetForm} className="h-7 text-xs">
                  Hủy sửa
                </Button>
              )}
              <Button type="submit" size="sm" className="h-7 gap-1 px-3 text-xs">
                <Plus className="size-3.5" />
                {editingId ? 'Lưu link' : 'Thêm link'}
              </Button>
            </div>
          </div>
        </form>

        <Separator />

        {/* Existing Links */}
        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {currentLinks.length > 0 ? (
            currentLinks.map((item, idx) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs',
                  editingId === item.id && 'ring-1 ring-ring',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {zone === 'work' && idx < 4 && (
                      <kbd className="rounded border border-border bg-background px-1 py-0.2 font-mono text-[10px]">
                        Alt+{idx + 1}
                      </kbd>
                    )}
                    <span className="truncate font-medium">{item.name}</span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {item.url}
                  </p>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="size-6"
                    aria-label="Lên trên"
                  >
                    <ArrowUp className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={idx === currentLinks.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="size-6"
                    aria-label="Xuống dưới"
                  >
                    <ArrowDown className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => handleEdit(item)}
                    className="size-6"
                    aria-label={`Sửa ${item.name}`}
                  >
                    <Pencil className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void handleDelete(item.id)}
                    className="size-6 hover:text-destructive"
                    aria-label={`Xóa ${item.name}`}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="py-4 text-center text-xs text-muted-foreground">
              Chưa có link nào trong vùng này.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
