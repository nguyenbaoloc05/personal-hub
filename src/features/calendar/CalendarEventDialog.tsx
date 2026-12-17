import * as React from 'react'
import {
  Bell,
  Calendar,
  CalendarPlus,
  Download,
  ExternalLink,
  MapPin,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react'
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
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  CALENDAR_COLORS,
  CALENDAR_RECURRENCES,
  type CalendarColor,
  type CalendarEvent,
  type CalendarRecurrence,
} from '@/db/types'
import { useData } from '@/store/DataContext'
import { useToast } from '@/components/ui/toast'
import {
  CALENDAR_COLOR_META,
  combineLocalDateTime,
  formatReminderLabel,
  RECURRENCE_LABELS,
  REMINDER_PRESETS,
  toLocalDateInput,
  toLocalTimeInput,
  WEEKDAY_OPTIONS,
} from './calendarUtils'
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  type ExportableCalendarEvent,
} from './calendarExport'
import { cn } from '@/lib/utils'

export interface CalendarSlotPrefill {
  dateKey: string
  startTime?: string
  endTime?: string
  allDay?: boolean
}

interface CalendarEventDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  event: CalendarEvent | null
  prefill?: CalendarSlotPrefill | null
}

function isUrl(text: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(text.trim())
}

export function CalendarEventDialog({
  open,
  onOpenChange,
  event,
  prefill = null,
}: CalendarEventDialogProps) {
  const { toast } = useToast()
  const { createCalendarEvent, updateCalendarEvent, deleteCalendarEvent } = useData()

  const [title, setTitle] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [location, setLocation] = React.useState('')
  const [startDate, setStartDate] = React.useState('')
  const [startTime, setStartTime] = React.useState('09:00')
  const [endDate, setEndDate] = React.useState('')
  const [endTime, setEndTime] = React.useState('10:00')
  const [allDay, setAllDay] = React.useState(false)
  const [color, setColor] = React.useState<CalendarColor>('study')
  const [recurrence, setRecurrence] = React.useState<CalendarRecurrence>('none')
  const [recurrenceDays, setRecurrenceDays] = React.useState<number[]>([])
  const [recurrenceUntil, setRecurrenceUntil] = React.useState('')
  const [reminders, setReminders] = React.useState<number[]>([10])
  const [customReminderInput, setCustomReminderInput] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [confirmDelete, setConfirmDelete] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setConfirmDelete(false)
    setError(null)
    setCustomReminderInput('')

    if (event) {
      const s = new Date(event.startAt)
      const e = new Date(event.endAt)
      setTitle(event.title)
      setDescription(event.description)
      setLocation(event.location)
      setStartDate(toLocalDateInput(s))
      setStartTime(toLocalTimeInput(s))
      setEndDate(toLocalDateInput(e))
      setEndTime(toLocalTimeInput(e))
      setAllDay(event.allDay)
      setColor(event.color)
      setRecurrence(event.recurrence)
      setRecurrenceDays(
        event.recurrenceDays.length > 0 ? event.recurrenceDays : [s.getDay()],
      )
      setRecurrenceUntil(event.recurrenceUntil ?? '')
      setReminders([...event.reminders].sort((a, b) => a - b))
    } else {
      const now = new Date()
      const defaultDate = prefill?.dateKey ?? toLocalDateInput(now)
      const nextHour = Math.min(22, now.getHours() + 1)
      const defaultStartTime =
        prefill?.startTime ?? `${String(nextHour).padStart(2, '0')}:00`
      const [sh, sm] = defaultStartTime.split(':').map(Number)
      const computedEndHour = Math.min(23, (sh || 9) + 1)
      const defaultEndTime =
        prefill?.endTime ??
        `${String(computedEndHour).padStart(2, '0')}:${String(sm || 0).padStart(2, '0')}`
      const anchorDate = combineLocalDateTime(defaultDate, defaultStartTime)

      setTitle('')
      setDescription('')
      setLocation('')
      setStartDate(defaultDate)
      setStartTime(defaultStartTime)
      setEndDate(defaultDate)
      setEndTime(defaultEndTime)
      setAllDay(Boolean(prefill?.allDay))
      setColor('study')
      setRecurrence('none')
      setRecurrenceDays([anchorDate.getDay()])
      setRecurrenceUntil('')
      setReminders([10])
    }
  }, [open, event, prefill])

  const toggleWeekday = (day: number) => {
    setRecurrenceDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    )
  }

  const toggleReminder = (minutes: number) => {
    setReminders((prev) => {
      if (prev.includes(minutes)) return prev.filter((m) => m !== minutes)
      return [...prev, minutes].sort((a, b) => a - b)
    })
  }

  const handleAddCustomReminder = () => {
    const mins = Number(customReminderInput)
    if (!Number.isFinite(mins) || mins < 0 || mins > 43200) return
    const rounded = Math.round(mins)
    if (!reminders.includes(rounded)) {
      setReminders((prev) => [...prev, rounded].sort((a, b) => a - b))
    }
    setCustomReminderInput('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) {
      setError('Vui lòng nhập tên sự kiện.')
      return
    }
    if (!startDate) {
      setError('Vui lòng chọn ngày bắt đầu.')
      return
    }

    const effectiveEndDate = endDate || startDate
    const startObj = allDay
      ? combineLocalDateTime(startDate, '00:00')
      : combineLocalDateTime(startDate, startTime)
    const endObj = allDay
      ? new Date(
          combineLocalDateTime(effectiveEndDate, '23:59').getTime() + 59_000,
        )
      : combineLocalDateTime(effectiveEndDate, endTime)

    if (endObj.getTime() < startObj.getTime()) {
      setError('Thời gian kết thúc phải lớn hơn hoặc bằng thời gian bắt đầu.')
      return
    }

    const finalRecDays =
      recurrence === 'weekly'
        ? recurrenceDays.length > 0
          ? [...new Set(recurrenceDays)].sort((a, b) => a - b)
          : [startObj.getDay()]
        : []

    setSaving(true)
    setError(null)
    try {
      const payload = {
        title: trimmed,
        description: description.trim(),
        location: location.trim(),
        startAt: startObj.toISOString(),
        endAt: endObj.toISOString(),
        allDay,
        color,
        recurrence,
        recurrenceDays: finalRecDays,
        recurrenceUntil: recurrence === 'none' ? null : recurrenceUntil || null,
        reminders,
      }

      if (event) {
        await updateCalendarEvent(event.id, payload)
        toast({ title: 'Đã cập nhật sự kiện lịch', description: trimmed, variant: 'success' })
      } else {
        await createCalendarEvent(payload)
        toast({ title: 'Đã tạo sự kiện lịch mới', description: trimmed, variant: 'success' })
      }
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu sự kiện.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!event) return
    setSaving(true)
    try {
      await deleteCalendarEvent(event.id)
      toast({ title: 'Đã xóa sự kiện', description: event.title })
      onOpenChange(false)
    } finally {
      setSaving(false)
    }
  }

  const exportableEvent = React.useMemo<ExportableCalendarEvent | null>(() => {
    const trimmed = title.trim()
    if (!trimmed || !startDate) return null
    const effectiveEndDate = endDate || startDate
    const startObj = allDay
      ? combineLocalDateTime(startDate, '00:00')
      : combineLocalDateTime(startDate, startTime)
    const endObj = allDay
      ? new Date(combineLocalDateTime(effectiveEndDate, '23:59').getTime() + 59_000)
      : combineLocalDateTime(effectiveEndDate, endTime)
    if (
      !Number.isFinite(startObj.getTime()) ||
      !Number.isFinite(endObj.getTime()) ||
      endObj.getTime() < startObj.getTime()
    ) {
      return null
    }
    const finalRecDays =
      recurrence === 'weekly'
        ? recurrenceDays.length > 0
          ? [...new Set(recurrenceDays)].sort((a, b) => a - b)
          : [startObj.getDay()]
        : []
    return {
      id: event?.id,
      title: trimmed,
      description: description.trim(),
      location: location.trim(),
      startAt: startObj.toISOString(),
      endAt: endObj.toISOString(),
      allDay,
      color,
      recurrence,
      recurrenceDays: finalRecDays,
      recurrenceUntil: recurrence === 'none' ? null : recurrenceUntil || null,
      reminders,
    }
  }, [
    event?.id,
    title,
    description,
    location,
    startDate,
    startTime,
    endDate,
    endTime,
    allDay,
    color,
    recurrence,
    recurrenceDays,
    recurrenceUntil,
    reminders,
  ])

  const googleCalendarUrl = React.useMemo(
    () => (exportableEvent ? buildGoogleCalendarUrl(exportableEvent) : null),
    [exportableEvent],
  )

  const handleDownloadIcs = () => {
    if (!exportableEvent) return
    downloadIcsFile(exportableEvent)
    toast({
      title: 'Đã tải file .ics',
      description: 'Mở file bằng app Lịch trên iPhone/Android để thêm kèm đầy đủ mốc nhắc.',
      variant: 'success',
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="size-4 text-primary" />
            {event ? 'Chi tiết & Chỉnh sửa sự kiện' : 'Tạo sự kiện mới'}
          </DialogTitle>
          <DialogDescription>
            Tự động đồng bộ giữa các thiết bị và tích hợp nhắc nhở trước giờ hẹn.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Title */}
          <div className="space-y-1.5">
            <Label htmlFor="cal-title">Tên sự kiện</Label>
            <Input
              id="cal-title"
              data-testid="cal-event-title-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Học Giải tích 2, Họp nhóm Đồ án, Chạy bộ..."
              autoFocus
              required
            />
          </div>

          {/* Color Category */}
          <div className="space-y-1.5">
            <Label>Phân loại màu</Label>
            <div className="flex flex-wrap gap-1.5">
              {CALENDAR_COLORS.map((c) => {
                const meta = CALENDAR_COLOR_META[c]
                const active = color === c
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                      active
                        ? cn(meta.chipClass, 'ring-1 ring-current/40')
                        : 'border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    <span className={cn('size-2 rounded-full shrink-0', meta.dot)} />
                    <span>{meta.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* All Day + Start/End Date & Time */}
          <div className="space-y-2.5 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-foreground">Thời gian</span>
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <span>Cả ngày</span>
                <Switch checked={allDay} onCheckedChange={setAllDay} aria-label="Sự kiện cả ngày" />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cal-start-date" className="text-[11px] text-muted-foreground">
                  Bắt đầu
                </Label>
                <div className="flex gap-1.5">
                  <Input
                    id="cal-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value
                      setStartDate(next)
                      if (!endDate || endDate < next) setEndDate(next)
                    }}
                    className="h-8 flex-1 font-mono text-xs"
                    required
                  />
                  {!allDay && (
                    <Input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      aria-label="Giờ bắt đầu"
                      className="h-8 w-28 font-mono text-xs"
                      required
                    />
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="cal-end-date" className="text-[11px] text-muted-foreground">
                  Kết thúc
                </Label>
                <div className="flex gap-1.5">
                  <Input
                    id="cal-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 flex-1 font-mono text-xs"
                    required
                  />
                  {!allDay && (
                    <Input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      aria-label="Giờ kết thúc"
                      className="h-8 w-28 font-mono text-xs"
                      required
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recurrence */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Repeat className="size-3.5 text-muted-foreground" />
              Lặp lại
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {CALENDAR_RECURRENCES.map((rec) => (
                <button
                  key={rec}
                  type="button"
                  onClick={() => setRecurrence(rec)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer',
                    recurrence === rec
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  {RECURRENCE_LABELS[rec]}
                </button>
              ))}
            </div>

            {recurrence === 'weekly' && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-muted-foreground mr-1">Các thứ:</span>
                {WEEKDAY_OPTIONS.map((w) => {
                  const selected = recurrenceDays.includes(w.day)
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleWeekday(w.day)}
                      className={cn(
                        'size-7 rounded-lg border font-mono text-[11px] font-medium transition-all duration-150 cursor-pointer',
                        selected
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-background/60 text-muted-foreground hover:text-foreground',
                      )}
                      title={w.label}
                    >
                      {w.short}
                    </button>
                  )
                })}
              </div>
            )}

            {recurrence !== 'none' && (
              <div className="flex items-center gap-2 pt-1">
                <Label htmlFor="cal-until" className="text-xs text-muted-foreground shrink-0">
                  Lặp đến ngày (tùy chọn):
                </Label>
                <Input
                  id="cal-until"
                  type="date"
                  value={recurrenceUntil}
                  onChange={(e) => setRecurrenceUntil(e.target.value)}
                  className="h-7 w-40 font-mono text-xs"
                />
                {recurrenceUntil && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => setRecurrenceUntil('')}
                    aria-label="Xóa ngày kết thúc lặp"
                    className="size-7"
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Multi-Reminders */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5">
              <Bell className="size-3.5 text-primary" />
              Nhắc nhở trước
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {REMINDER_PRESETS.map((preset) => {
                const active = reminders.includes(preset.minutes)
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => toggleReminder(preset.minutes)}
                    className={cn(
                      'rounded-lg border px-2 py-1 text-[11px] font-medium transition-all duration-150 cursor-pointer',
                      active
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground',
                    )}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>

            {/* Custom reminder chips + input */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {reminders
                .filter((m) => !REMINDER_PRESETS.some((p) => p.minutes === m))
                .map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary"
                  >
                    {formatReminderLabel(m)}
                    <button
                      type="button"
                      onClick={() => toggleReminder(m)}
                      aria-label={`Bỏ mốc ${m} phút`}
                      className="hover:text-destructive cursor-pointer"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}

              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  max={43200}
                  value={customReminderInput}
                  onChange={(e) => setCustomReminderInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCustomReminder()
                    }
                  }}
                  placeholder="Tự nhập phút..."
                  aria-label="Số phút nhắc trước tùy chỉnh"
                  className="h-7 w-28 font-mono text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddCustomReminder}
                  disabled={!customReminderInput.trim()}
                  className="h-7 px-2 text-xs"
                >
                  <Plus className="size-3" />
                </Button>
              </div>
            </div>
          </div>

          {/* Location / Meeting Link & Notes */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cal-location" className="flex items-center gap-1.5">
                <MapPin className="size-3.5 text-muted-foreground" />
                Địa điểm hoặc Link họp
              </Label>
              <div className="flex items-center gap-1.5">
                <Input
                  id="cal-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Phòng A2.304 hoặc https://meet..."
                  className="h-8 text-xs"
                />
                {isUrl(location) && (
                  <a
                    href={location.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Mở liên kết"
                  >
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cal-desc">Ghi chú</Label>
              <Textarea
                id="cal-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Nội dung chuẩn bị, tài liệu..."
                className="min-h-[34px] text-xs"
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

          {/* Instant Export to Mobile / Native Calendar Apps */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/20 px-3 py-2">
            <span className="text-[11px] font-medium text-muted-foreground">
              Xuất sang lịch điện thoại
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {googleCalendarUrl ? (
                <a
                  href={googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="cal-export-gcal-btn"
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <CalendarPlus className="size-3.5 text-primary" />
                  <span>Mở Google Calendar</span>
                  <ExternalLink className="size-3 opacity-60" />
                </a>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled
                  data-testid="cal-export-gcal-btn"
                  className="h-7 gap-1.5 px-2.5 text-[11px]"
                >
                  <CalendarPlus className="size-3.5" />
                  Mở Google Calendar
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!exportableEvent}
                onClick={handleDownloadIcs}
                data-testid="cal-export-ics-btn"
                className="h-7 gap-1.5 px-2.5 text-[11px]"
              >
                <Download className="size-3.5 text-primary" />
                Tải file .ics
              </Button>
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {event &&
                (confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={saving}
                      onClick={() => void handleDelete()}
                      className="h-8 text-xs"
                    >
                      Xác nhận xóa
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDelete(false)}
                      className="h-8 text-xs"
                    >
                      Hủy
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDelete(true)}
                    className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                    Xóa sự kiện
                  </Button>
                ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving || !title.trim()}
                data-testid="cal-event-submit-btn"
              >
                {saving ? 'Đang lưu...' : event ? 'Lưu thay đổi' : 'Tạo sự kiện'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
