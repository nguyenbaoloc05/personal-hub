import * as React from 'react'
import {
  Check,
  Copy,
  DoorOpen,
  Flame,
  Loader2,
  LogOut,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { EmptyState } from '@/components/ui/empty-state'
import { UserAvatar } from '@/features/auth/UserAvatar'
import { useAuth } from '@/features/auth/AuthContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import { useToast } from '@/components/ui/toast'
import { supabase } from '@/lib/supabase'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
import { formatClock } from '@/lib/date'
import type { StudyRoom, StudyRoomLeaderboardEntry } from '@/db/types'
import {
  createStudyRoomRemote,
  deleteStudyRoomRemote,
  fetchMyStudyRooms,
  fetchStudyRoomLeaderboard,
  joinStudyRoomByCodeRemote,
  leaveStudyRoomRemote,
} from './collabRepository'
import { cn, createId } from '@/lib/utils'

interface PresencePayload {
  userId: string
  username: string
  avatarUrl: string | null
  mode: 'focus' | 'break' | 'idle'
  endTimestamp: number | null
  remainingMs: number
  taskTitle: string | null
  updatedAt: number
}

interface FloatingCheer {
  id: string
  emoji: string
  fromUsername: string
  leftPct: number
}

const CHEER_EMOJIS = ['🔥', '👏', '⚡', '☕'] as const

export function StudyRoomPanel() {
  const { user, username, avatarUrl } = useAuth()
  const pomodoro = usePomodoro()
  const { toast } = useToast()

  const [rooms, setRooms] = React.useState<StudyRoom[]>([])
  const [activeRoomId, setActiveRoomId] = React.useState<string | null>(null)
  const [loadingRooms, setLoadingRooms] = React.useState(true)

  const [newRoomName, setNewRoomName] = React.useState('')
  const [joinCode, setJoinCode] = React.useState('')
  const [creating, setCreating] = React.useState(false)
  const [joining, setJoining] = React.useState(false)
  const [copiedCode, setCopiedCode] = React.useState(false)

  const [shareTaskTitle, setShareTaskTitle] = React.useState(true)
  const [onlineMembers, setOnlineMembers] = React.useState<PresencePayload[]>([])
  const [leaderboard, setLeaderboard] = React.useState<StudyRoomLeaderboardEntry[]>([])
  const [loadingBoard, setLoadingBoard] = React.useState(false)
  const [cheers, setCheers] = React.useState<FloatingCheer[]>([])
  const [lastCheerText, setLastCheerText] = React.useState<string | null>(null)
  const [nowMs, setNowMs] = React.useState(() => Date.now())

  const channelRef = React.useRef<ReturnType<typeof supabase.channel> | null>(null)

  const activeRoom = React.useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId],
  )
  const activeRoomNameRef = React.useRef<string | null>(null)
  activeRoomNameRef.current = activeRoom?.name ?? null

  // Live 1s tick for real-time countdowns of focusing room members
  React.useEffect(() => {
    if (!activeRoomId) return
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [activeRoomId])

  const loadRooms = React.useCallback(async () => {
    setLoadingRooms(true)
    try {
      const list = await fetchMyStudyRooms()
      setRooms(list)
      setActiveRoomId((prev) =>
        prev && list.some((r) => r.id === prev) ? prev : (list[0]?.id ?? null),
      )
    } catch (err) {
      toast({
        title: 'Không thể tải danh sách phòng học',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setLoadingRooms(false)
    }
  }, [toast])

  React.useEffect(() => {
    void loadRooms()
  }, [loadRooms])

  const loadLeaderboard = React.useCallback(async (roomId: string) => {
    setLoadingBoard(true)
    try {
      const rows = await fetchStudyRoomLeaderboard(roomId)
      setLeaderboard(rows)
    } catch {
      // Non-fatal
    } finally {
      setLoadingBoard(false)
    }
  }, [])

  const spawnCheer = React.useCallback((emoji: string, fromUser: string) => {
    const id = createId()
    const leftPct = 14 + Math.floor(Math.random() * 72)
    setCheers((prev) => [...prev.slice(-10), { id, emoji, fromUsername: fromUser, leftPct }])
    setLastCheerText(`@${fromUser} vừa cổ vũ ${emoji}`)
    emitDynamicIslandAlert({
      kind: 'cheer',
      emoji,
      title: `@${fromUser} vừa thả ${emoji}`,
      subtitle: activeRoomNameRef.current ? `Phòng ${activeRoomNameRef.current}` : 'Phòng học chung',
    })
    window.setTimeout(() => {
      setCheers((prev) => prev.filter((c) => c.id !== id))
    }, 2200)
  }, [])

  // Build current user's Presence payload synced with PomodoroContext
  const myPresence = React.useMemo<PresencePayload | null>(() => {
    if (!user?.id) return null
    const mode: PresencePayload['mode'] =
      pomodoro.state.status === 'running'
        ? pomodoro.state.phase === 'focus'
          ? 'focus'
          : 'break'
        : 'idle'
    return {
      userId: user.id,
      username: username ?? 'engineer',
      avatarUrl: avatarUrl ?? null,
      mode,
      endTimestamp: pomodoro.state.status === 'running' ? pomodoro.state.endTimestamp : null,
      remainingMs: pomodoro.displayRemainingMs,
      taskTitle: shareTaskTitle && pomodoro.selectedTask ? pomodoro.selectedTask.title : null,
      updatedAt: Date.now(),
    }
  }, [
    user?.id,
    username,
    avatarUrl,
    pomodoro.state.status,
    pomodoro.state.phase,
    pomodoro.state.endTimestamp,
    pomodoro.displayRemainingMs,
    pomodoro.selectedTask,
    shareTaskTitle,
  ])

  const myPresenceRef = React.useRef<PresencePayload | null>(myPresence)
  myPresenceRef.current = myPresence

  // Connect Supabase Realtime Presence + Broadcast channel for active study room
  React.useEffect(() => {
    if (!activeRoomId || !user?.id) {
      setOnlineMembers([])
      setLeaderboard([])
      return
    }

    void loadLeaderboard(activeRoomId)

    const channel = supabase.channel(`study-room:${activeRoomId}`, {
      config: {
        presence: { key: user.id },
        broadcast: { self: false },
      },
    })
    channelRef.current = channel

    const syncPresence = () => {
      const state = channel.presenceState<PresencePayload>()
      const flattened: PresencePayload[] = []
      for (const entries of Object.values(state)) {
        if (entries.length > 0) {
          flattened.push(entries[entries.length - 1])
        }
      }
      // Order: focusing first, then break, then idle
      const rank = { focus: 0, break: 1, idle: 2 }
      flattened.sort((a, b) => rank[a.mode] - rank[b.mode] || a.username.localeCompare(b.username))
      setOnlineMembers(flattened)
    }

    channel
      .on('presence', { event: 'sync' }, syncPresence)
      .on('presence', { event: 'join' }, syncPresence)
      .on('presence', { event: 'leave' }, syncPresence)
      .on('broadcast', { event: 'cheer' }, ({ payload }) => {
        const data = payload as { emoji?: string; fromUsername?: string } | null
        if (data?.emoji && data?.fromUsername) {
          spawnCheer(data.emoji, data.fromUsername)
        }
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'study_room_members',
          filter: `room_id=eq.${activeRoomId}`,
        },
        () => {
          void loadLeaderboard(activeRoomId)
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && myPresenceRef.current) {
          void channel.track(myPresenceRef.current)
        }
      })

    return () => {
      channelRef.current = null
      void supabase.removeChannel(channel)
    }
  }, [activeRoomId, user?.id, loadLeaderboard, spawnCheer])

  // Re-track Presence whenever Pomodoro state / task sharing changes
  React.useEffect(() => {
    if (channelRef.current && myPresence) {
      void channelRef.current.track(myPresence)
    }
  }, [
    myPresence?.mode,
    myPresence?.endTimestamp,
    myPresence?.taskTitle,
    myPresence?.avatarUrl,
  ])

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newRoomName.trim() || creating) return
    setCreating(true)
    try {
      const created = await createStudyRoomRemote(newRoomName)
      setRooms((prev) => [created, ...prev])
      setActiveRoomId(created.id)
      setNewRoomName('')
      toast({
        title: `Đã tạo phòng "${created.name}"`,
        description: `Mã mời: ${created.code}`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Không thể tạo phòng',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setCreating(false)
    }
  }

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!joinCode.trim() || joining) return
    setJoining(true)
    try {
      const joined = await joinStudyRoomByCodeRemote(joinCode)
      setRooms((prev) => (prev.some((r) => r.id === joined.id) ? prev : [joined, ...prev]))
      setActiveRoomId(joined.id)
      setJoinCode('')
      toast({
        title: `Đã tham gia phòng "${joined.name}"`,
        description: `Mã phòng: ${joined.code}`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Không thể tham gia phòng',
        description: err instanceof Error ? err.message : 'Kiểm tra lại mã mời.',
        variant: 'error',
      })
    } finally {
      setJoining(false)
    }
  }

  const handleCopyCode = async () => {
    if (!activeRoom) return
    try {
      await navigator.clipboard?.writeText(activeRoom.code)
      setCopiedCode(true)
      toast({ title: `Đã sao chép mã mời ${activeRoom.code}`, variant: 'success' })
      window.setTimeout(() => setCopiedCode(false), 1800)
    } catch {
      // Ignore clipboard failure
    }
  }

  const handleSendCheer = (emoji: string) => {
    if (!channelRef.current) return
    const sender = username ?? 'engineer'
    spawnCheer(emoji, sender)
    void channelRef.current.send({
      type: 'broadcast',
      event: 'cheer',
      payload: { emoji, fromUsername: sender },
    })
  }

  const handleLeaveOrDelete = async () => {
    if (!activeRoom || !user?.id) return
    const isCreator = activeRoom.createdBy === user.id
    try {
      if (isCreator) {
        await deleteStudyRoomRemote(activeRoom.id)
        toast({ title: `Đã giải tán phòng "${activeRoom.name}"` })
      } else {
        await leaveStudyRoomRemote(activeRoom.id, user.id)
        toast({ title: `Đã rời phòng "${activeRoom.name}"` })
      }
      setRooms((prev) => {
        const remaining = prev.filter((r) => r.id !== activeRoom.id)
        setActiveRoomId(remaining[0]?.id ?? null)
        return remaining
      })
    } catch (err) {
      toast({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    }
  }

  const maxMinutes7d = Math.max(1, ...leaderboard.map((l) => l.minutes7d))

  return (
    <div className="space-y-5" data-testid="study-room-panel">
      {/* Create & Join Bar */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card>
          <CardContent className="p-3.5">
            <form onSubmit={handleCreateRoom} className="flex items-center gap-2">
              <Input
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Tạo phòng mới (vd: Ôn thi Giải tích tối nay)..."
                className="h-8 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!newRoomName.trim() || creating}
                className="h-8 gap-1.5 shrink-0 text-xs"
              >
                {creating ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                Tạo phòng
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3.5">
            <form onSubmit={handleJoinRoom} className="flex items-center gap-2">
              <Input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã mời (vd: HUB-7X2A)..."
                className="h-8 font-mono text-xs uppercase"
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={!joinCode.trim() || joining}
                className="h-8 gap-1.5 shrink-0 text-xs"
              >
                {joining ? <Loader2 className="size-3.5 animate-spin" /> : <DoorOpen className="size-3.5" />}
                Tham gia
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Joined Rooms Selector Pills */}
      {rooms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {rooms.map((room) => {
            const active = room.id === activeRoomId
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => setActiveRoomId(room.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <span className="truncate max-w-[160px]">{room.name}</span>
                <span
                  className={cn(
                    'rounded px-1.5 py-0.2 font-mono text-[10px]',
                    active ? 'bg-primary-foreground/20' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {room.code}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {loadingRooms ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
          <Loader2 className="size-4 animate-spin" />
          Đang tải phòng học chung...
        </div>
      ) : activeRoom ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          {/* Left: Live Co-Focus Presence + Cheer Bar */}
          <Card className="relative overflow-hidden lg:col-span-7">
            {/* Floating Cheer Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
            >
              {cheers.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.leftPct}%` }}
                  className="animate-cheer-float absolute bottom-12 flex items-center gap-1 rounded-full border border-border/60 bg-card/90 px-2.5 py-1 shadow-md backdrop-blur-sm"
                >
                  <span className="text-lg leading-none">{c.emoji}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    @{c.fromUsername}
                  </span>
                </div>
              ))}
            </div>

            <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-slate-200/60 dark:border-white/[0.05]">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <CardTitle className="truncate">{activeRoom.name}</CardTitle>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground transition-colors hover:border-primary hover:text-primary cursor-pointer"
                    title="Bấm để sao chép mã mời phòng"
                  >
                    <span>{activeRoom.code}</span>
                    {copiedCode ? <Check className="size-3 text-primary" /> : <Copy className="size-3" />}
                  </button>
                  <span className="font-mono text-[11px] tabular-nums">
                    {onlineMembers.length} đang online
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer">
                  <Switch
                    checked={shareTaskTitle}
                    onCheckedChange={setShareTaskTitle}
                    aria-label="Chia sẻ tên task đang làm"
                  />
                  <span className="hidden sm:inline">Chia sẻ task</span>
                </label>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => void handleLeaveOrDelete()}
                  title={activeRoom.createdBy === user?.id ? 'Xóa phòng này' : 'Rời phòng'}
                  aria-label={activeRoom.createdBy === user?.id ? 'Xóa phòng' : 'Rời phòng'}
                  className="size-7 text-muted-foreground hover:text-destructive"
                >
                  {activeRoom.createdBy === user?.id ? (
                    <Trash2 className="size-3.5" />
                  ) : (
                    <LogOut className="size-3.5" />
                  )}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Online Presence Roster */}
              {onlineMembers.length > 0 ? (
                <div className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                  {onlineMembers.map((m) => {
                    const liveRemMs =
                      m.mode !== 'idle' && m.endTimestamp
                        ? Math.max(0, m.endTimestamp - nowMs)
                        : m.remainingMs
                    const isMe = m.userId === user?.id
                    return (
                      <div
                        key={m.userId}
                        className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar username={m.username} avatarUrl={m.avatarUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-mono text-xs font-semibold text-foreground">
                                @{m.username}
                              </span>
                              {isMe && (
                                <Badge variant="secondary" className="px-1.5 py-0 text-[9.5px]">
                                  Bạn
                                </Badge>
                              )}
                            </div>
                            {m.taskTitle ? (
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                {m.taskTitle}
                              </p>
                            ) : (
                              <p className="mt-0.5 text-[11px] text-muted-foreground/70">
                                {m.mode === 'focus'
                                  ? 'Đang tập trung yên tĩnh'
                                  : m.mode === 'break'
                                    ? 'Nghỉ giải lao ngắn'
                                    : 'Sẵn sàng vào phiên mới'}
                              </p>
                            )}
                          </div>
                        </div>

                        <Badge
                          variant="outline"
                          className={cn(
                            'shrink-0 gap-1 font-mono text-[10.5px] tabular-nums',
                            m.mode === 'focus'
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                              : m.mode === 'break'
                                ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300'
                                : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
                          )}
                        >
                          {m.mode === 'focus'
                            ? `🔥 Đang Focus — còn ${formatClock(liveRemMs)}`
                            : m.mode === 'break'
                              ? `☕ Đang nghỉ — ${formatClock(liveRemMs)}`
                              : '🟢 Đang rảnh'}
                        </Badge>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                  <Radio className="size-3.5 animate-pulse text-primary" />
                  Đang kết nối Presence thời gian thực...
                </div>
              )}

              {/* Zero-Chat Cheer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-muted/25 px-3 py-2">
                <div className="text-[11px] text-muted-foreground">
                  {lastCheerText ?? 'Cổ vũ thầm lặng (không chat để giữ tập trung)'}
                </div>
                <div className="flex items-center gap-1.5">
                  {CHEER_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSendCheer(emoji)}
                      aria-label={`Thả cổ vũ ${emoji}`}
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-base transition-transform duration-150 hover:scale-110 hover:border-primary/50 active:scale-95 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Right: 7-Day Pomodoro Leaderboard */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0 border-b border-slate-200/60 dark:border-white/[0.05]">
              <div className="flex items-center gap-2">
                <Trophy className="size-4 text-primary" />
                <CardTitle>Bảng xếp hạng 7 ngày</CardTitle>
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={loadingBoard}
                onClick={() => void loadLeaderboard(activeRoom.id)}
                aria-label="Cập nhật bảng xếp hạng"
                className="size-7 text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className={cn('size-3.5', loadingBoard && 'animate-spin')} />
              </Button>
            </CardHeader>

            <CardContent className="pt-4 space-y-3">
              {leaderboard.length > 0 ? (
                leaderboard.map((entry, idx) => {
                  const pct = Math.round((entry.minutes7d / maxMinutes7d) * 100)
                  const isMe = entry.userId === user?.id
                  return (
                    <div key={entry.userId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={cn(
                              'flex size-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold',
                              idx === 0
                                ? 'bg-amber-500/20 text-amber-500'
                                : idx === 1
                                  ? 'bg-slate-400/20 text-slate-400'
                                  : idx === 2
                                    ? 'bg-orange-500/20 text-orange-400'
                                    : 'bg-muted text-muted-foreground',
                            )}
                          >
                            {idx + 1}
                          </span>
                          <UserAvatar
                            username={entry.username}
                            avatarUrl={entry.avatarUrl}
                            size="xs"
                          />
                          <span className={cn('truncate font-mono', isMe && 'font-semibold text-primary')}>
                            @{entry.username}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-foreground">
                          <Flame className="mr-1 inline size-3 text-primary" />
                          {entry.minutes7d}p
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-accent-gradient transition-all duration-300"
                          style={{ width: `${entry.minutes7d > 0 ? Math.max(6, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Chưa có dữ liệu Pomodoro 7 ngày gần nhất trong phòng.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={Users}
          title="Chưa tham gia phòng học chung nào"
          description="Tạo phòng mới để lấy mã mời (vd: HUB-7X2A) gửi cho bạn bè, hoặc nhập mã để cùng chạy Pomodoro realtime."
        />
      )}
    </div>
  )
}
