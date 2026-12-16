import * as React from 'react'
import { AlertTriangle, Clock, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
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

const DAY_TEMPLATES: Array<{
  id: string
  label: string
  blocks: Array<{ title: string; startTime: string; endTime: string; category: TaskCategory }>
}> = [
  {
    id: 'study-day',
    label: 'Ngày học tập',
    blocks: [
      { title: 'Ôn bài & đọc tài liệu sáng', startTime: '08:30', endTime: '10:30', category: 'Học tập' },
      { title: 'Làm bài tập thực hành / Lab', startTime: '14:00', endTime: '16:00', category: 'Học tập' },
      { title: 'Tổng kết & chuẩn bị bài ngày mai', startTime: '20:00', endTime: '21:30', category: 'Học tập' },
    ],
  },
  {
    id: 'project-sprint',
    label: 'Sprint Đồ án',
    blocks: [
      { title: 'Deep Work: Code tính năng chính', startTime: '09:00', endTime: '11:30', category: 'Đồ án' },
      { title: 'Kiểm thử, debug & viết tài liệu', startTime: '14:00', endTime: '16:30', category: 'Đồ án' },
      { title: 'Review PR / Commit tiến độ', startTime: '19:30', endTime: '21:00', category: 'Công việc' },
    ],
  },
  {
    id: 'exam-prep',
    label: 'Ôn thi chuyên sâu',
    blocks: [
      { title: 'Giải đề thi mẫu #1 (Bấm giờ)', startTime: '08:30', endTime: '10:30', category: 'Học tập' },
      { title: 'Chữa lỗi sai & hệ thống công thức', startTime: '13:30', endTime: '15:30', category: 'Học tập' },
      { title: 'Ôn nhanh flashcard & nghỉ sớm', startTime: '19:30', endTime: '21:00', category: 'Học tập' },
    ],
  },
]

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

  const overlappingBlock = React.useMemo(() => {
    const startMin = parseHHMMToMinutes(startTime)
    const endMin = parseHHMMToMinutes(endTime)
    if (endMin <= startMin) return null
    return (
      todayBlocks.find((b) => {
        if (editingId && b.id === editingId) return false
        const bStart = parseHHMMToMinutes(b.startTime)
        const bEnd = parseHHMMToMinutes(b.endTime)
        return startMin < bEnd && endMin > bStart
      }) ?? null
    )
  }, [startTime, endTime, todayBlocks, editingId])

  const handleApplyDayTemplate = async (template: (typeof DAY_TEMPLATES)[number]) => {
    setSaving(true)
    try {
      const todayKey = getTodayKey()
      for (const blk of template.blocks) {
        await createTimeBlock({
          dateKey: todayKey,
          title: blk.title,
          startTime: blk.startTime,
          endTime: blk.endTime,
          category: blk.category,
        })
      }
      toast({
        title: `Đã nạp lịch "${template.label}"`,
        description: `Đã thêm ${template.blocks.length} time-blocks cho hôm nay.`,
        variant: 'success',
      })
    } finally {
      setSaving(false)
    }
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
            <Clock className="size-4 text-primary" />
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

          {overlappingBlock && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>
                Lưu ý: Trùng khung giờ với <strong>{overlappingBlock.title}</strong> (
                {overlappingBlock.startTime}–{overlappingBlock.endTime}).
              </span>
            </div>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}
        </form>

        <Separator />

        {/* 1-Click Day Schedule Templates */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <Sparkles className="size-3 text-[var(--accent-secondary)]" />
            Mẫu lịch nhanh:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {DAY_TEMPLATES.map((tpl) => (
              <Button
                key={tpl.id}
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => void handleApplyDayTemplate(tpl)}
                className="h-6 px-2 text-[11px]"
              >
                + {tpl.label}
              </Button>
            ))}
          </div>
        </div>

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
                        ? 'border-primary/40 bg-primary/[0.06]'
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
                            className="border-primary/40 bg-primary/15 px-1.5 py-0 font-mono text-[10px] text-primary"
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
