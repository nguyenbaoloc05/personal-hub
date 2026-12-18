import * as React from 'react'
import { ArrowDown, ArrowUp, Lock, Pencil, Plus, RotateCcw, Trash2, Unlock } from 'lucide-react'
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
import { SiteFavicon } from './SiteFavicon'
import { cn, createId } from '@/lib/utils'

interface LaunchLinksDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type DockZone = 'work' | 'break'

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function LaunchLinksDialog({ open, onOpenChange }: LaunchLinksDialogProps) {
  const { settings, patchSettings } = useData()
  const { toast } = useToast()

  const [listTab, setListTab] = React.useState<DockZone>('work')
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editingOriginZone, setEditingOriginZone] = React.useState<DockZone | null>(null)
  const [formZone, setFormZone] = React.useState<DockZone>('work')
  const [name, setName] = React.useState('')
  const [subtitle, setSubtitle] = React.useState('')
  const [url, setUrl] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)

  const currentLinks = listTab === 'work' ? settings.workLinks : settings.breakLinks

  const resetForm = React.useCallback((targetZone: DockZone) => {
    setEditingId(null)
    setEditingOriginZone(null)
    setFormZone(targetZone)
    setName('')
    setSubtitle('')
    setUrl('')
    setError(null)
  }, [])

  React.useEffect(() => {
    if (!open) return
    resetForm(listTab)
  }, [open, resetForm, listTab])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = name.trim()
    const cleanUrl = normalizeUrl(url)
    if (!cleanName || !cleanUrl) {
      setError('Vui lòng nhập đầy đủ tên hiển thị và đường dẫn URL.')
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

    let nextWork = [...settings.workLinks]
    let nextBreak = [...settings.breakLinks]

    if (editingId && editingOriginZone) {
      if (editingOriginZone === formZone) {
        if (formZone === 'work') {
          nextWork = nextWork.map((item) => (item.id === editingId ? nextItem : item))
        } else {
          nextBreak = nextBreak.map((item) => (item.id === editingId ? nextItem : item))
        }
      } else {
        // Move link across Work <-> Break Zone cleanly
        if (editingOriginZone === 'work') {
          nextWork = nextWork.filter((item) => item.id !== editingId)
          nextBreak = [...nextBreak, nextItem]
        } else {
          nextBreak = nextBreak.filter((item) => item.id !== editingId)
          nextWork = [...nextWork, nextItem]
        }
      }
    } else {
      if (formZone === 'work') nextWork = [...nextWork, nextItem]
      else nextBreak = [...nextBreak, nextItem]
    }

    await patchSettings({ workLinks: nextWork, breakLinks: nextBreak })
    setListTab(formZone)
    toast({
      title: editingId ? 'Đã cập nhật link trên Dock' : 'Đã thêm link vào Quick Launch Dock',
      variant: 'success',
    })
    resetForm(formZone)
  }

  const handleEdit = (item: LaunchLink, originZone: DockZone) => {
    setEditingId(item.id)
    setEditingOriginZone(originZone)
    setFormZone(originZone)
    setName(item.name)
    setSubtitle(item.subtitle)
    setUrl(item.url)
    setError(null)
  }

  const handleDelete = async (id: string, zone: DockZone) => {
    if (zone === 'work') {
      await patchSettings({ workLinks: settings.workLinks.filter((item) => item.id !== id) })
    } else {
      await patchSettings({ breakLinks: settings.breakLinks.filter((item) => item.id !== id) })
    }
    if (editingId === id) resetForm(zone)
    toast({ title: 'Đã xóa link khỏi Dock' })
  }

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= currentLinks.length) return
    const copy = [...currentLinks]
    const [moved] = copy.splice(index, 1)
    copy.splice(target, 0, moved)
    if (listTab === 'work') {
      await patchSettings({ workLinks: copy })
    } else {
      await patchSettings({ breakLinks: copy })
    }
  }

  const handleResetDefaults = async () => {
    if (listTab === 'work') {
      await patchSettings({ workLinks: DEFAULT_WORK_LINKS.map((l) => ({ ...l })) })
    } else {
      await patchSettings({ breakLinks: DEFAULT_BREAK_LINKS.map((l) => ({ ...l })) })
    }
    resetForm(listTab)
    toast({ title: 'Đã khôi phục bộ link mặc định cho vùng này', variant: 'success' })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Customize Quick Launch Dock</DialogTitle>
          <DialogDescription>
            Thêm, sửa, xóa và sắp xếp link riêng cho tài khoản của bạn. Tối đa 9 link đầu trong
            Work Zone tự động nhận phím tắt Alt+1 đến Alt+9.
          </DialogDescription>
        </DialogHeader>

        {/* Add / Edit Form */}
        <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border/80 bg-muted/20 p-3.5">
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
                className="h-8 bg-background text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Phân loại vùng</Label>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-input bg-background p-0.5 h-8">
                <button
                  type="button"
                  onClick={() => setFormZone('work')}
                  className={cn(
                    'inline-flex items-center justify-center gap-1 rounded text-[11px] font-medium transition-colors cursor-pointer',
                    formZone === 'work'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Unlock className="size-3" />
                  Work
                </button>
                <button
                  type="button"
                  onClick={() => setFormZone('break')}
                  className={cn(
                    'inline-flex items-center justify-center gap-1 rounded text-[11px] font-medium transition-colors cursor-pointer',
                    formZone === 'break'
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Lock className="size-3" />
                  Break Zone
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="dock-url" className="text-xs">
                URL (tự lấy favicon theo domain)
              </Label>
              <div className="flex items-center gap-2">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-input bg-background">
                  <SiteFavicon url={url} name={name || 'link'} />
                </div>
                <Input
                  id="dock-url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://github.com"
                  className="h-8 bg-background font-mono text-xs"
                />
              </div>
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
                className="h-8 bg-background text-xs"
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void handleResetDefaults()}
              className="h-7 gap-1 px-2 text-xs text-muted-foreground"
            >
              <RotateCcw className="size-3" />
              Khôi phục mặc định
            </Button>

            <div className="flex items-center gap-1.5">
              {editingId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => resetForm(listTab)}
                  className="h-7 text-xs"
                >
                  Hủy sửa
                </Button>
              )}
              <Button type="submit" size="sm" className="h-7 gap-1 px-3 text-xs">
                <Plus className="size-3.5" />
                {editingId ? 'Lưu cập nhật' : 'Thêm link'}
              </Button>
            </div>
          </div>
        </form>

        <Separator />

        {/* List Zone Switcher */}
        <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setListTab('work')}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              listTab === 'work'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Work Zone ({settings.workLinks.length})
          </button>
          <button
            type="button"
            onClick={() => setListTab('break')}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-all cursor-pointer',
              listTab === 'break'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Break Zone ({settings.breakLinks.length})
          </button>
        </div>

        {/* Existing Links */}
        <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
          {currentLinks.length > 0 ? (
            currentLinks.map((item, idx) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/20 px-3 py-2 text-xs',
                  editingId === item.id && 'ring-1 ring-ring',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-background">
                    <SiteFavicon url={item.url} id={item.id} name={item.name} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {listTab === 'work' && idx < 9 && (
                        <kbd className="hidden md:inline-flex rounded border border-border bg-background px-1 py-0.2 font-mono text-[10px]">
                          Alt+{idx + 1}
                        </kbd>
                      )}
                      <span className="truncate font-medium">{item.name}</span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                      {item.url}
                    </p>
                  </div>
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
                    onClick={() => handleEdit(item, listTab)}
                    className="size-6"
                    aria-label={`Sửa ${item.name}`}
                  >
                    <Pencil className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void handleDelete(item.id, listTab)}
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
