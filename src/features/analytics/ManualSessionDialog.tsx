import * as React from 'react'
import { Plus, Timer } from 'lucide-react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Course, Task } from '@/db/types'
import { useData } from '@/store/DataContext'
import { getTodayKey } from '@/lib/date'
import { useToast } from '@/components/ui/toast'

interface ManualSessionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tasks: Task[]
  courses: Course[]
}

const NONE = '__none__'

export function ManualSessionDialog({
  open,
  onOpenChange,
  tasks,
  courses,
}: ManualSessionDialogProps) {
  const { toast } = useToast()
  const { addManualFocusSession } = useData()
  const [minutes, setMinutes] = React.useState('30')
  const [dateKey, setDateKey] = React.useState(() => getTodayKey())
  const [label, setLabel] = React.useState('')
  const [taskId, setTaskId] = React.useState(NONE)
  const [courseId, setCourseId] = React.useState(NONE)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setMinutes('30')
    setDateKey(getTodayKey())
    setLabel('')
    setTaskId(NONE)
    setCourseId(NONE)
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedMinutes = Number(minutes)
    if (!Number.isFinite(parsedMinutes) || parsedMinutes < 1) return

    setSaving(true)
    try {
      const saved = await addManualFocusSession({
        minutes: parsedMinutes,
        dateKey: dateKey || getTodayKey(),
        label: label.trim() || undefined,
        taskId: taskId === NONE ? null : taskId,
        courseId: courseId === NONE ? null : courseId,
      })
      toast({
        title: `Đã ghi nhận +${saved.actualMinutes} phút tập trung`,
        description: 'Heatmap 12 tuần và Daily Streak đã được cập nhật ngay.',
        variant: 'success',
      })
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Timer className="size-4 text-emerald-500" />
            Ghi nhận Manual Focus Session
          </DialogTitle>
          <DialogDescription>
            Thêm thủ công thời gian làm việc tập trung trên laptop để cập nhật Heatmap và Daily
            Minimum Streak.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="manual-minutes">Thời lượng (phút)</Label>
            <div className="flex flex-wrap gap-1.5">
              {[15, 25, 30, 45, 60].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  size="sm"
                  variant={Number(minutes) === preset ? 'default' : 'outline'}
                  onClick={() => setMinutes(String(preset))}
                  className="h-7 px-2.5 font-mono text-xs"
                >
                  {preset}m
                </Button>
              ))}
            </div>
            <Input
              id="manual-minutes"
              data-testid="manual-session-minutes"
              type="number"
              min={1}
              max={360}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className="font-mono"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-date">Ngày ghi nhận</Label>
              <Input
                id="manual-date"
                type="date"
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-label">Ghi chú ngắn (tùy chọn)</Label>
              <Input
                id="manual-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="VD: Đọc docs / Debug..."
              />
            </div>
          </div>

          {tasks.length > 0 && (
            <div className="space-y-1.5">
              <Label>Liên kết Task (tùy chọn)</Label>
              <Select value={taskId} onValueChange={setTaskId}>
                <SelectTrigger>
                  <SelectValue placeholder="Không gắn task" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Không gắn task</SelectItem>
                  {tasks.slice(0, 20).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      [{t.priority}] {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {courses.length > 0 && (
            <div className="space-y-1.5">
              <Label>Môn học / Đồ án (tùy chọn)</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Không gắn môn" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Không gắn môn</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code ? `${c.code} — ` : ''}
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving} className="gap-1.5">
              <Plus className="size-4" />
              Lưu phiên tập trung
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
