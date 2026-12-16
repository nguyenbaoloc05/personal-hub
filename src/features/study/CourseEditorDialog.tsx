import * as React from 'react'
import { Plus, Trash2 } from 'lucide-react'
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
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Slider } from '@/components/ui/slider'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  COURSE_COLORS,
  COURSE_TYPES,
  type Course,
  type CourseColor,
  type CourseType,
  type Milestone,
  type ProgressMode,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { COURSE_COLOR_STYLES } from './courseUtils'
import { createId, cn } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'

interface CourseEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  course: Course | null
}

export function CourseEditorDialog({ open, onOpenChange, course }: CourseEditorDialogProps) {
  const { toast } = useToast()
  const { createCourse, updateCourse } = useData()
  const [name, setName] = React.useState('')
  const [code, setCode] = React.useState('')
  const [type, setType] = React.useState<CourseType>('Môn học')
  const [color, setColor] = React.useState<CourseColor>('indigo')
  const [deadline, setDeadline] = React.useState('')
  const [progressMode, setProgressMode] = React.useState<ProgressMode>('auto')
  const [manualProgress, setManualProgress] = React.useState(0)
  const [milestones, setMilestones] = React.useState<Milestone[]>([])
  const [newMilestone, setNewMilestone] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    if (course) {
      setName(course.name)
      setCode(course.code)
      setType(course.type)
      setColor(course.color)
      setDeadline(course.deadline ?? '')
      setProgressMode(course.progressMode)
      setManualProgress(course.manualProgress)
      setMilestones(course.milestones)
      setNotes(course.notes)
    } else {
      setName('')
      setCode('')
      setType('Môn học')
      setColor('indigo')
      setDeadline('')
      setProgressMode('auto')
      setManualProgress(0)
      setMilestones([])
      setNotes('')
    }
    setNewMilestone('')
  }, [open, course])

  const handleAddMilestone = () => {
    const trimmed = newMilestone.trim()
    if (!trimmed) return
    setMilestones((prev) => [...prev, { id: createId(), title: trimmed, completed: false }])
    setNewMilestone('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    const finalMilestones = newMilestone.trim()
      ? [...milestones, { id: createId(), title: newMilestone.trim(), completed: false }]
      : milestones

    setSaving(true)
    try {
      const payload = {
        name: name.trim(),
        code: code.trim(),
        type,
        color,
        deadline: deadline || null,
        progressMode,
        manualProgress,
        milestones: finalMilestones,
        notes: notes.trim(),
      }
      if (course) {
        await updateCourse(course.id, payload)
        toast({ title: 'Đã cập nhật môn học / đồ án', variant: 'success' })
      } else {
        await createCourse(payload)
        toast({ title: 'Đã thêm môn học / đồ án mới', variant: 'success' })
      }
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {course ? 'Chỉnh sửa môn học / đồ án' : 'Thêm môn học / đồ án mới'}
          </DialogTitle>
          <DialogDescription>
            Theo dõi deadline đếm ngược, mốc hoàn thành và tổng thời gian tập trung từ Pomodoro.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="course-name">Tên môn học / Đồ án</Label>
              <Input
                id="course-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: Đồ án Tốt nghiệp"
                autoFocus
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-code">Mã (tùy chọn)</Label>
              <Input
                id="course-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="IT4409"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Phân loại</Label>
              <Select value={type} onValueChange={(v) => setType(v as CourseType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COURSE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course-deadline">Deadline</Label>
              <Input
                id="course-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Màu nhận diện</Label>
            <div className="flex items-center gap-2">
              {COURSE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Chọn màu ${COURSE_COLOR_STYLES[c].label}`}
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full border transition-all cursor-pointer',
                    color === c ? 'border-foreground scale-110' : 'border-transparent opacity-70 hover:opacity-100',
                  )}
                >
                  <span className={cn('size-4.5 rounded-full', COURSE_COLOR_STYLES[c].dot)} />
                </button>
              ))}
            </div>
          </div>

          {/* Progress Mode */}
          <div className="space-y-2.5 rounded-lg border border-border bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Cách tính tiến độ (%)</Label>
              <div className="inline-flex rounded-md bg-muted p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setProgressMode('auto')}
                  className={cn(
                    'rounded px-2.5 py-1 transition-colors cursor-pointer',
                    progressMode === 'auto'
                      ? 'bg-background text-foreground shadow-xs font-medium'
                      : 'text-muted-foreground',
                  )}
                >
                  Tự động
                </button>
                <button
                  type="button"
                  onClick={() => setProgressMode('manual')}
                  className={cn(
                    'rounded px-2.5 py-1 transition-colors cursor-pointer',
                    progressMode === 'manual'
                      ? 'bg-background text-foreground shadow-xs font-medium'
                      : 'text-muted-foreground',
                  )}
                >
                  Chỉnh tay
                </button>
              </div>
            </div>

            {progressMode === 'manual' ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Tiến độ thủ công</span>
                  <span className="font-semibold tabular-nums">{manualProgress}%</span>
                </div>
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[manualProgress]}
                  onValueChange={(vals) => setManualProgress(vals[0] ?? 0)}
                />
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Tự tính % theo tỷ lệ hoàn thành của các mốc (milestones) bên dưới cộng với các Task
                được gắn với môn này.
              </p>
            )}
          </div>

          {/* Milestones */}
          <div className="space-y-2">
            <Label>Các mốc hoàn thành ({milestones.length})</Label>
            {milestones.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-border/80 bg-muted/25 p-2.5 max-h-36 overflow-y-auto">
                {milestones.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <Checkbox
                        checked={m.completed}
                        onCheckedChange={() =>
                          setMilestones((prev) =>
                            prev.map((item) =>
                              item.id === m.id ? { ...item, completed: !item.completed } : item,
                            ),
                          )
                        }
                      />
                      <span
                        className={
                          m.completed ? 'truncate line-through text-muted-foreground' : 'truncate'
                        }
                      >
                        {m.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setMilestones((prev) => prev.filter((item) => item.id !== m.id))}
                      className="rounded p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                      aria-label="Xóa mốc"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                placeholder="Ví dụ: Nộp đề cương, Hoàn thành Lab 3..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddMilestone()
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={handleAddMilestone}
                aria-label="Thêm mốc hoàn thành"
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="course-notes">Ghi chú</Label>
            <Textarea
              id="course-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mục tiêu điểm số, link tài liệu, ghi chú giảng viên..."
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving || !name.trim()}>
              {course ? 'Lưu thay đổi' : 'Thêm mới'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
