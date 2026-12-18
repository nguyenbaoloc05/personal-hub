import * as React from 'react'
import {
  CheckCircle2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  Bell,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Course, PomodoroSession, Task } from '@/db/types'
import { usePomodoro } from './PomodoroContext'
import { PomodoroRing } from './PomodoroRing'
import { FocusAudioPlayer } from '@/features/audio/FocusAudioPlayer'
import { EmptyState } from '@/components/ui/empty-state'
import { useData } from '@/store/DataContext'
import { formatMinutesHuman, getTodayKey } from '@/lib/date'
import { playChime, unlockAudio } from '@/lib/sound'
import { PRIORITY_META } from '@/features/todo/taskUtils'
import { cn } from '@/lib/utils'

interface PomodoroViewProps {
  tasks: Task[]
  courses: Course[]
  sessions: PomodoroSession[]
}

const NO_TASK_VALUE = '__free__'

export function PomodoroView({ tasks, courses, sessions }: PomodoroViewProps) {
  const {
    state,
    displayRemainingMs,
    progressRatio,
    selectedTask,
    selectTask,
    toggleStartPause,
    reset,
    extendMinutes,
    switchPhase,
    applyPreset,
    completeNow,
    setFocusMode,
  } = usePomodoro()
  const { settings, patchSettings } = useData()

  const [customFocus, setCustomFocus] = React.useState(String(settings.focusMinutes))
  const [customBreak, setCustomBreak] = React.useState(String(settings.breakMinutes))

  React.useEffect(() => {
    setCustomFocus(String(settings.focusMinutes))
    setCustomBreak(String(settings.breakMinutes))
  }, [settings.focusMinutes, settings.breakMinutes])

  // Keyboard shortcuts while in PomodoroView (Space = play/pause, F = Focus Mode)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return

      if (e.code === 'Space') {
        e.preventDefault()
        void toggleStartPause()
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        void setFocusMode(!state.focusMode)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleStartPause, setFocusMode, state.focusMode])

  const selectableTasks = React.useMemo(
    () => tasks.filter((t) => !t.completed || t.id === state.selectedTaskId),
    [tasks, state.selectedTaskId],
  )

  const courseMap = React.useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses])

  const todayKey = getTodayKey()
  const todaySessions = React.useMemo(
    () =>
      sessions
        .filter((s) => s.mode === 'focus' && s.dateKey === todayKey)
        .sort((a, b) => b.completedAt - a.completedAt),
    [sessions, todayKey],
  )

  const todayFocusMinutes = React.useMemo(
    () => todaySessions.reduce((acc, s) => acc + s.actualMinutes, 0),
    [todaySessions],
  )

  const handleApplyCustom = () => {
    const f = Number(customFocus)
    const b = Number(customBreak)
    if (!Number.isFinite(f) || !Number.isFinite(b)) return
    void applyPreset('custom', f, b)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Pomodoro Timer</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Liên kết trực tiếp với Task, Focus Audio (Ambient Mixer &amp; YouTube Stream) tự đồng bộ Focus/Break.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void patchSettings({ soundEnabled: !settings.soundEnabled })}
            className="gap-1.5"
          >
            {settings.soundEnabled ? (
              <Volume2 className="size-3.5" />
            ) : (
              <VolumeX className="size-3.5 text-muted-foreground" />
            )}
            <span className="text-xs">{settings.soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              unlockAudio()
              playChime('focus-complete')
            }}
            aria-label="Thử âm thanh báo hết giờ"
            title="Thử chuông"
          >
            <Bell className="size-3.5" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void setFocusMode(true)}
            className="gap-1.5"
          >
            <Maximize2 className="size-3.5" />
            Focus Mode
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Timer Card */}
        <Card className="lg:col-span-7">
          <CardContent className="pt-6 pb-6 flex flex-col items-center">
            {/* Phase Switcher */}
            <div className="inline-flex rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => void switchPhase('focus')}
                className={cn(
                  'rounded-md px-4 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  state.phase === 'focus'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Tập trung ({settings.focusMinutes}p)
              </button>
              <button
                type="button"
                onClick={() => void switchPhase('break')}
                className={cn(
                  'rounded-md px-4 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  state.phase === 'break'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Nghỉ giải lao ({settings.breakMinutes}p)
              </button>
            </div>

            {/* Precision SVG Progress Ring */}
            <div className="my-7 flex items-center justify-center">
              <PomodoroRing
                remainingMs={displayRemainingMs}
                progressRatio={progressRatio}
                phase={state.phase}
                status={state.status}
                subtitle={selectedTask ? selectedTask.title : 'Phiên tập trung tự do'}
                size="md"
              />
            </div>

            {/* Primary Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button
                size="lg"
                onClick={() => void toggleStartPause()}
                className="min-w-36 gap-2"
              >
                {state.status === 'running' ? (
                  <>
                    <Pause className="size-4" />
                    Tạm dừng
                  </>
                ) : (
                  <>
                    <Play className="size-4" />
                    {state.status === 'paused' ? 'Tiếp tục' : 'Bắt đầu'}
                  </>
                )}
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={() => void reset()}
                disabled={state.status === 'idle'}
                className="gap-1.5"
              >
                <RotateCcw className="size-4" />
                Đặt lại
              </Button>

              {state.status !== 'idle' && (
                <>
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => void extendMinutes(5)}
                    className="font-mono text-xs"
                    title="Gia hạn thêm 5 phút khi đang vào nhịp tập trung"
                  >
                    +5p
                  </Button>
                  <Button
                    size="lg"
                    variant="secondary"
                    onClick={() => void completeNow()}
                    className="gap-1.5"
                    title={
                      state.phase === 'focus'
                        ? 'Kết thúc sớm và ghi nhận phiên này vào lịch sử tập trung'
                        : 'Bỏ qua giờ nghỉ'
                    }
                  >
                    <CheckCircle2 className="size-4" />
                    {state.phase === 'focus' ? 'Hoàn tất phiên' : 'Bỏ qua nghỉ'}
                  </Button>
                </>
              )}
            </div>

            <div className="mt-6 w-full max-w-xl border-t border-border/70 pt-4">
              <FocusAudioPlayer showNotificationToggle />
            </div>

            <p className="hidden md:block mt-4 text-[11px] text-muted-foreground">
              Phím tắt: <kbd className="rounded border border-border px-1 font-mono">Space</kbd> chạy/dừng
              • <kbd className="rounded border border-border px-1 font-mono">F</kbd> Focus Mode
            </p>
          </CardContent>
        </Card>

        {/* Right Column: Task Link + Presets + Today Summary */}
        <div className="space-y-5 lg:col-span-5">
          {/* Task Selector Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Task đang liên kết</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select
                value={state.selectedTaskId ?? NO_TASK_VALUE}
                onValueChange={(val) =>
                  void selectTask(val === NO_TASK_VALUE ? null : val)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn task để chạy Pomodoro..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TASK_VALUE}>Tập trung tự do (không gắn task)</SelectItem>
                  {selectableTasks.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      [{t.priority}] {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {selectedTask && (
                <div className="rounded-lg bg-muted/40 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-snug">{selectedTask.title}</p>
                    <Badge
                      variant="outline"
                      className={PRIORITY_META[selectedTask.priority].badgeClass}
                    >
                      {selectedTask.priority}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{selectedTask.category}</span>
                    {selectedTask.courseId && courseMap.get(selectedTask.courseId) && (
                      <>
                        <span>•</span>
                        <span>{courseMap.get(selectedTask.courseId)?.name}</span>
                      </>
                    )}
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-mono font-medium text-primary tabular-nums">
                      <Timer className="size-3" />
                      {selectedTask.completedPomodoros} phiên
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Preset & Custom Duration Card */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Cấu hình thời lượng</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: '25-5', label: '25 / 5', sub: 'Chuẩn' },
                    { id: '50-10', label: '50 / 10', sub: 'Chuyên sâu' },
                    { id: 'custom', label: 'Tùy chỉnh', sub: `${settings.focusMinutes}/${settings.breakMinutes}` },
                  ] as const
                ).map((preset) => {
                  const active = settings.pomodoroPreset === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void applyPreset(preset.id)}
                      className={cn(
                        'flex flex-col items-center rounded-lg border px-2 py-2 text-center transition-colors cursor-pointer',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-accent',
                      )}
                    >
                      <span className="text-xs font-semibold">{preset.label}</span>
                      <span
                        className={cn(
                          'text-[10px]',
                          active ? 'text-primary-foreground/75' : 'text-muted-foreground',
                        )}
                      >
                        {preset.sub}
                      </span>
                    </button>
                  )
                })}
              </div>

              {settings.pomodoroPreset === 'custom' && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <Label htmlFor="custom-focus" className="text-xs">
                      Tập trung (phút)
                    </Label>
                    <Input
                      id="custom-focus"
                      type="number"
                      min={1}
                      max={180}
                      value={customFocus}
                      onChange={(e) => setCustomFocus(e.target.value)}
                      onBlur={handleApplyCustom}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="custom-break" className="text-xs">
                      Nghỉ (phút)
                    </Label>
                    <Input
                      id="custom-break"
                      type="number"
                      min={1}
                      max={60}
                      value={customBreak}
                      onChange={(e) => setCustomBreak(e.target.value)}
                      onBlur={handleApplyCustom}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={handleApplyCustom}
                      className="w-full h-7 text-xs"
                    >
                      Áp dụng thời lượng tùy chỉnh
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Today's Completed Sessions */}
          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm">Phiên hôm nay</CardTitle>
              <Badge variant="secondary" className="tabular-nums">
                {todaySessions.length} phiên • {formatMinutesHuman(todayFocusMinutes)}
              </Badge>
            </CardHeader>
            <CardContent>
              {todaySessions.length > 0 ? (
                <div className="divide-y divide-border/60 max-h-48 overflow-y-auto pr-1">
                  {todaySessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs first:pt-1 last:pb-0"
                    >
                      <span className="truncate font-medium">
                        {session.taskTitleSnapshot ?? 'Tập trung tự do'}
                      </span>
                      <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                        {session.actualMinutes}p •{' '}
                        {new Date(session.completedAt).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={Timer}
                  title="Chưa có phiên hoàn thành hôm nay"
                  description="Chọn 1 task và bấm Bắt đầu để ghi nhận phiên đầu tiên."
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
