import * as React from 'react'
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TASK_CATEGORIES, type TaskCategory, type TimeBlock } from '@/db/types'
import { useData } from '@/store/DataContext'
import { getTodayKey } from '@/lib/date'
import { CATEGORY_META } from '@/features/todo/taskUtils'
import {
  getBlockStatus,
  minutesToHHMM,
  parseHHMMToMinutes,
} from './timeBlockUtils'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

export type TimeBlockQuickPreset = 'now' | 'next' | null

interface TimeBlockDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  todayBlocks: TimeBlock[]
  initialEditingBlock?: TimeBlock | null
  quickPreset?: TimeBlockQuickPreset
}

export function TimeBlockDialog({
  open,
  onOpenChange,
  todayBlocks,
  initialEditingBlock = null,
  quickPreset = null,
}: TimeBlockDialogProps) {
  const { toast } = useToast()
  const { createTimeBlock, deleteTimeBlock, updateTimeBlock } = useData()
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [title, setTitle] = React.useState('')
  const [startTime, setStartTime] = React.useState('09:00')
  const [endTime, setEndTime] = React.useState('10:00')
  const [category, setCategory] = React.useState<TaskCategory>('Đồ án')
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  const todayBlocksRef = React.useRef(todayBlocks)
  todayBlocksRef.current = todayBlocks

  const populateDefaults = React.useCallback(
    (preset: TimeBlockQuickPreset, afterEndTime?: string) => {
      const now = new Date()
      const nowMin = now.getHours() * 60 + now.getMinutes()
      let defaultStart = nowMin

      if (afterEndTime) {
        const afterMin = parseHHMMToMinutes(afterEndTime)
        defaultStart = Math.max(nowMin + 5, afterMin + 10)
      } else if (preset === 'next') {
        const blocks = todayBlocksRef.current
        const lastBlock = blocks[blocks.length - 1]
        if (lastBlock) {
          const lastEnd = parseHHMMToMinutes(lastBlock.endTime)
          defaultStart = Math.max(nowMin + 10, lastEnd + 10)
        } else {
          defaultStart = nowMin + 30
        }
      }

      const clampedStart = Math.min(23 * 60 + 20, Math.max(0, defaultStart))
      const clampedEnd = Math.min(23 * 60 + 55, clampedStart + 60)

      setEditingId(null)
      setTitle('')
      setStartTime(minutesToHHMM(clampedStart))
      setEndTime(minutesToHHMM(clampedEnd))
      setCategory('Đồ án')
      setError(null)
    },
    [],
  )

  React.useEffect(() => {
    if (!open) return
    if (initialEditingBlock) {
      setEditingId(initialEditingBlock.id)
      setTitle(initialEditingBlock.title)
      setStartTime(initialEditingBlock.startTime)
      setEndTime(initialEditingBlock.endTime)
      setCategory(initialEditingBlock.category)
      setError(null)
    } else {
      populateDefaults(quickPreset)
    }
  }, [open, initialEditingBlock, quickPreset, populateDefaults])

  const applyDuration = (minutes: number) => {
    const startMin = parseHHMMToMinutes(startTime)
    setEndTime(minutesToHHMM(Math.min(23 * 60 + 59, startMin + minutes)))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setError('Vui lòng nhập tên khung giờ.')
      return
    }
    if (parseHHMMToMinutes(endTime) <= parseHHMMToMinutes(startTime)) {
      setError('Giờ kết thúc phải lớn hơn giờ bắt đầu.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      if (editingId) {
        await updateTimeBlock(editingId, {
          title: trimmed,
          startTime,
          endTime,
          category,
        })
        toast({ title: 'Đã cập nhật time-block', variant: 'success' })
      } else {
        await createTimeBlock({
          dateKey: getTodayKey(),
          title: trimmed,
          startTime,
          endTime,
          category,
        })
        toast({ title: 'Đã thêm time-block vào lịch hôm nay', variant: 'success' })
      }
      populateDefaults('next', endTime)
    } finally {
      setSaving(false)
    }
  }

  const handleEditClick = (block: TimeBlock) => {
    setEditingId(block.id)
    setTitle(block.title)
    setStartTime(block.startTime)
    setEndTime(block.endTime)
    setCategory(block.category)
    setError(null)
  }

  const handleDelete = async (block: TimeBlock) => {
    await deleteTimeBlock(block.id)
    if (editingId === block.id) {
      populateDefaults('now')
    }
    toast({ title: 'Đã xóa time-block', description: block.title })
  }

  const now = new Date()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-4 text-emerald-500" />
            Lịch Time-blocks hôm nay
          </DialogTitle>
          <DialogDescription>
            Thêm hoặc chỉnh sửa các khung giờ trong ngày. Now &amp; Next HUD tự động cập nhật theo
            giờ hệ thống và đồng bộ lên Supabase.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="tb-title">
              {editingId ? 'Sửa tên công việc' : 'Tên khung giờ (Time-block)'}
            </Label>
            <Input
              id="tb-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Deep Work: Code Backend API"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="tb-start">Bắt đầu</Label>
              <Input
                id="tb-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tb-end">Kết thúc</Label>
              <Input
                id="tb-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <Label>Danh mục</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as TaskCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Quick Duration Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono text-muted-foreground">Thời lượng:</span>
              {[30, 60, 90, 120].map((mins) => (
                <Button
                  key={mins}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => applyDuration(mins)}
                  className="h-6 px-2 font-mono text-[11px]"
                >
                  +{mins}m
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {editingId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => populateDefaults('now')}
                  className="h-8 text-xs"
                >
                  Hủy sửa
                </Button>
              )}
              <Button type="submit" size="sm" disabled={saving || !title.trim()} className="gap-1">
                <Plus className="size-3.5" />
                {editingId ? 'Lưu cập nhật' : 'Thêm block'}
              </Button>
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}
        </form>

        <Separator />

        {/* Today's Time-blocks List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Lịch trình hôm nay ({todayBlocks.length})
            </span>
          </div>

          {todayBlocks.length > 0 ? (
            <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {todayBlocks.map((block) => {
                const status = getBlockStatus(block, now)
                return (
                  <div
                    key={block.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                      status === 'live'
                        ? 'border-emerald-500/40 bg-emerald-500/[0.06]'
                        : 'border-border/80 bg-muted/20',
                      editingId === block.id && 'ring-1 ring-ring',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-medium tabular-nums text-foreground">
                          {block.startTime}–{block.endTime}
                        </span>
                        {status === 'live' && (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0 font-mono text-[10px] text-emerald-500"
                          >
                            LIVE
                          </Badge>
                        )}
                        <Badge
                          variant="outline"
                          className={cn('px-1.5 py-0 text-[10px]', CATEGORY_META[block.category].badgeClass)}
                        >
                          {block.category}
                        </Badge>
                      </div>
                      <p
                        className={cn(
                          'mt-0.5 truncate font-medium',
                          status === 'done' && 'text-muted-foreground line-through',
                        )}
                      >
                        {block.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => handleEditClick(block)}
                        className="size-7 text-muted-foreground hover:text-foreground"
                        aria-label={`Sửa ${block.title}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => void handleDelete(block)}
                        className="size-7 text-muted-foreground hover:text-destructive"
                        aria-label={`Xóa ${block.title}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border py-4 text-center text-xs text-muted-foreground">
              Chưa có time-block nào hôm nay. Thêm khung giờ đầu tiên ở trên nhé.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
