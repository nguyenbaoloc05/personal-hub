import * as React from 'react'
import { Plus, Trash2, Calendar, Clock, Inbox } from 'lucide-react'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type Course,
  type Subtask,
  type Task,
  type TaskCategory,
  type TaskPriority,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { getTodayKey, getTomorrowKey } from '@/lib/date'
import { createId } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'

interface TaskEditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  task: Task | null
  courses: Course[]
  defaultDueDate?: string | null
  defaultCourseId?: string | null
}

const NONE_COURSE = '__none__'

export function TaskEditorDialog({
  open,
  onOpenChange,
  task,
  courses,
  defaultDueDate = null,
  defaultCourseId = null,
}: TaskEditorDialogProps) {
  const { toast } = useToast()
  const { createTask, updateTask } = useData()
  const [title, setTitle] = React.useState('')
  const [notes, setNotes] = React.useState('')
  const [category, setCategory] = React.useState<TaskCategory>('Học tập')
  const [priority, setPriority] = React.useState<TaskPriority>('P2')
  const [dueDate, setDueDate] = React.useState<string>('')
  const [estimatedMinutes, setEstimatedMinutes] = React.useState<string>('')
  const [courseId, setCourseId] = React.useState<string>(NONE_COURSE)
  const [subtasks, setSubtasks] = React.useState<Subtask[]>([])
  const [newSubtaskTitle, setNewSubtaskTitle] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    if (task) {
      setTitle(task.title)
      setNotes(task.notes)
      setCategory(task.category)
      setPriority(task.priority)
      setDueDate(task.dueDate ?? '')
      setEstimatedMinutes(task.estimatedMinutes ? String(task.estimatedMinutes) : '')
      setCourseId(task.courseId ?? NONE_COURSE)
      setSubtasks(task.subtasks)
    } else {
      setTitle('')
      setNotes('')
      setCategory(defaultCourseId ? 'Học tập' : 'Học tập')
      setPriority('P2')
      setDueDate(defaultDueDate ?? '')
      setEstimatedMinutes('')
      setCourseId(defaultCourseId ?? NONE_COURSE)
      setSubtasks([])
    }
    setNewSubtaskTitle('')
  }, [open, task, defaultDueDate, defaultCourseId])

  const handleAddSubtask = () => {
    const trimmed = newSubtaskTitle.trim()
    if (!trimmed) return
    setSubtasks((prev) => [...prev, { id: createId(), title: trimmed, completed: false }])
    setNewSubtaskTitle('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) return

    // Include any unsaved text currently typed in the subtask box
    const finalSubtasks = newSubtaskTitle.trim()
      ? [...subtasks, { id: createId(), title: newSubtaskTitle.trim(), completed: false }]
      : subtasks

    setSaving(true)
    try {
      const parsedEst = estimatedMinutes.trim() ? Number(estimatedMinutes) : null
      const cleanEst =
        parsedEst !== null && Number.isFinite(parsedEst) && parsedEst >= 5
          ? Math.min(480, Math.round(parsedEst))
          : null

      const payload = {
        title: trimmedTitle,
        notes: notes.trim(),
        category,
        priority,
        dueDate: dueDate || null,
        courseId: courseId === NONE_COURSE ? null : courseId,
        subtasks: finalSubtasks,
        estimatedMinutes: cleanEst,
      }

      if (task) {
        await updateTask(task.id, payload)
        toast({ title: 'Đã cập nhật nhiệm vụ', variant: 'success' })
      } else {
        await createTask(payload)
        toast({ title: 'Đã tạo nhiệm vụ mới', variant: 'success' })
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
          <DialogTitle>{task ? 'Chỉnh sửa nhiệm vụ' : 'Tạo nhiệm vụ mới'}</DialogTitle>
          <DialogDescription>
            Phân loại, đặt ưu tiên P1–P4, deadline và tách nhỏ subtask để dễ hoàn thành.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Tiêu đề</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Hoàn thiện báo cáo đồ án..."
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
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

            <div className="space-y-1.5">
              <Label>Độ ưu tiên</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TASK_PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p} —{' '}
                      {p === 'P1'
                        ? 'Khẩn cấp'
                        : p === 'P2'
                          ? 'Cao'
                          : p === 'P3'
                            ? 'Trung bình'
                            : 'Thấp'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-due">Deadline</Label>
              <Input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setDueDate(getTodayKey())}
                >
                  <Calendar className="size-3" />
                  Hôm nay
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setDueDate(getTomorrowKey())}
                >
                  Ngày mai
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setDueDate('')}
                >
                  <Inbox className="size-3" />
                  Inbox
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Môn học / Đồ án (tùy chọn)</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger>
                  <SelectValue placeholder="Không liên kết" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_COURSE}>Không liên kết</SelectItem>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.code ? `${course.code} — ` : ''}
                      {course.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-est-mins" className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-muted-foreground" />
              Thời lượng dự kiến (phút — dùng cho Tự xếp lịch, mặc định 45p)
            </Label>
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                id="task-est-mins"
                type="number"
                min={5}
                max={480}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                placeholder="45"
                className="h-8 w-24 font-mono text-xs"
              />
              {[25, 45, 60, 90, 120].map((m) => (
                <Button
                  key={m}
                  type="button"
                  size="sm"
                  variant={estimatedMinutes === String(m) ? 'default' : 'outline'}
                  className="h-7 px-2 font-mono text-[11px]"
                  onClick={() => setEstimatedMinutes(String(m))}
                >
                  {m}p
                </Button>
              ))}
              {estimatedMinutes && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px] text-muted-foreground"
                  onClick={() => setEstimatedMinutes('')}
                >
                  Mặc định
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Subtasks ({subtasks.filter((s) => s.completed).length}/{subtasks.length})</Label>
            {subtasks.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-border/80 bg-muted/25 p-2.5 max-h-36 overflow-y-auto">
                {subtasks.map((sub) => (
                  <div key={sub.id} className="flex items-center justify-between gap-2 text-sm">
                    <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                      <Checkbox
                        checked={sub.completed}
                        onCheckedChange={() =>
                          setSubtasks((prev) =>
                            prev.map((s) =>
                              s.id === sub.id ? { ...s, completed: !s.completed } : s,
                            ),
                          )
                        }
                      />
                      <span
                        className={
                          sub.completed ? 'truncate line-through text-muted-foreground' : 'truncate'
                        }
                      >
                        {sub.title}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((s) => s.id !== sub.id))}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                      aria-label="Xóa subtask"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={newSubtaskTitle}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Thêm bước nhỏ rồi nhấn +"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddSubtask()
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={handleAddSubtask}
                aria-label="Thêm subtask"
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-notes">Ghi chú</Label>
            <Textarea
              id="task-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ghi chú ngắn, tài liệu liên quan..."
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving || !title.trim()}>
              {task ? 'Lưu thay đổi' : 'Tạo nhiệm vụ'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
