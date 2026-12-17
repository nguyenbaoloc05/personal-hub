import * as React from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  FolderKanban,
  Loader2,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { EmptyState } from '@/components/ui/empty-state'
import { UserAvatar } from '@/features/auth/UserAvatar'
import { useAuth } from '@/features/auth/AuthContext'
import { useToast } from '@/components/ui/toast'
import { supabase } from '@/lib/supabase'
import { formatShortDate } from '@/lib/date'
import { PRIORITY_META } from '@/features/todo/taskUtils'
import {
  TASK_PRIORITIES,
  type TaskPriority,
  type TeamProject,
  type TeamProjectMember,
  type TeamTask,
  type TeamTaskStatus,
  type UserProfileLite,
} from '@/db/types'
import {
  createTeamProjectRemote,
  createTeamTaskRemote,
  deleteTeamProjectRemote,
  deleteTeamTaskRemote,
  fetchMyTeamProjects,
  fetchTeamProjectMembers,
  fetchTeamTasks,
  inviteMemberToTeamProjectRemote,
  leaveTeamProjectRemote,
  lookupUserByUsernameRemote,
  mapTeamTaskRow,
  updateTeamTaskRemote,
} from './collabRepository'
import { cn, createId } from '@/lib/utils'

const KANBAN_COLUMNS: Array<{
  id: TeamTaskStatus
  label: string
  dotClass: string
}> = [
  { id: 'todo', label: 'Cần làm', dotClass: 'bg-slate-400' },
  { id: 'doing', label: 'Đang làm', dotClass: 'bg-amber-500' },
  { id: 'done', label: 'Hoàn thành', dotClass: 'bg-emerald-500' },
]

const STATUS_ORDER: TeamTaskStatus[] = ['todo', 'doing', 'done']

export function TeamSpacePanel() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [projects, setProjects] = React.useState<TeamProject[]>([])
  const [activeProjectId, setActiveProjectId] = React.useState<string | null>(null)
  const [loadingProjects, setLoadingProjects] = React.useState(true)

  const [members, setMembers] = React.useState<TeamProjectMember[]>([])
  const [tasks, setTasks] = React.useState<TeamTask[]>([])
  const [loadingBoard, setLoadingBoard] = React.useState(false)

  // New Project form
  const [newProjectName, setNewProjectName] = React.useState('')
  const [newProjectDesc, setNewProjectDesc] = React.useState('')
  const [creatingProject, setCreatingProject] = React.useState(false)

  // Invite by exact username
  const [inviteQuery, setInviteQuery] = React.useState('')
  const [lookupResult, setLookupResult] = React.useState<UserProfileLite | null>(null)
  const [lookupNotFound, setLookupNotFound] = React.useState(false)
  const [searchingUser, setSearchingUser] = React.useState(false)
  const [inviting, setInviting] = React.useState(false)

  // Quick Add Team Task form
  const [newTaskTitle, setNewTaskTitle] = React.useState('')
  const [newTaskPriority, setNewTaskPriority] = React.useState<TaskPriority>('P2')
  const [newTaskAssignee, setNewTaskAssignee] = React.useState<string>('')
  const [newTaskDueDate, setNewTaskDueDate] = React.useState<string>('')

  // Drag & Drop state
  const [draggingTaskId, setDraggingTaskId] = React.useState<string | null>(null)
  const [dragOverCol, setDragOverCol] = React.useState<TeamTaskStatus | null>(null)

  const tasksRef = React.useRef<TeamTask[]>(tasks)
  tasksRef.current = tasks

  const activeProject = React.useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  )

  const memberMap = React.useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  )

  const loadProjects = React.useCallback(async () => {
    setLoadingProjects(true)
    try {
      const list = await fetchMyTeamProjects()
      setProjects(list)
      setActiveProjectId((prev) =>
        prev && list.some((p) => p.id === prev) ? prev : (list[0]?.id ?? null),
      )
    } catch (err) {
      toast({
        title: 'Không thể tải danh sách dự án nhóm',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setLoadingProjects(false)
    }
  }, [toast])

  React.useEffect(() => {
    void loadProjects()
  }, [loadProjects])

  const loadBoardData = React.useCallback(async (projectId: string) => {
    setLoadingBoard(true)
    try {
      const [mList, tList] = await Promise.all([
        fetchTeamProjectMembers(projectId),
        fetchTeamTasks(projectId),
      ])
      setMembers(mList)
      setTasks(tList)
    } catch (err) {
      toast({
        title: 'Không thể tải bảng đồ án nhóm',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setLoadingBoard(false)
    }
  }, [toast])

  // Subscribe to Supabase Realtime Postgres Changes for live Kanban updates
  React.useEffect(() => {
    if (!activeProjectId) {
      setMembers([])
      setTasks([])
      return
    }
    void loadBoardData(activeProjectId)

    const channel = supabase
      .channel(`team-space:${activeProjectId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'team_tasks',
          filter: `project_id=eq.${activeProjectId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const mapped = mapTeamTaskRow(payload.new as Record<string, unknown>)
            setTasks((prev) =>
              prev.some((t) => t.id === mapped.id)
                ? prev.map((t) => (t.id === mapped.id ? mapped : t))
                : [mapped, ...prev],
            )
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const mapped = mapTeamTaskRow(payload.new as Record<string, unknown>)
            setTasks((prev) => prev.map((t) => (t.id === mapped.id ? mapped : t)))
          } else if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = String((payload.old as Record<string, unknown>).id ?? '')
            if (deletedId) {
              setTasks((prev) => prev.filter((t) => t.id !== deletedId))
            }
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'team_project_members',
          filter: `project_id=eq.${activeProjectId}`,
        },
        () => {
          void fetchTeamProjectMembers(activeProjectId)
            .then(setMembers)
            .catch(() => {})
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [activeProjectId, loadBoardData])

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newProjectName.trim() || creatingProject) return
    setCreatingProject(true)
    try {
      const created = await createTeamProjectRemote(newProjectName, newProjectDesc)
      setProjects((prev) => [created, ...prev])
      setActiveProjectId(created.id)
      setNewProjectName('')
      setNewProjectDesc('')
      toast({ title: `Đã tạo dự án "${created.name}"`, variant: 'success' })
    } catch (err) {
      toast({
        title: 'Không thể tạo dự án nhóm',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setCreatingProject(false)
    }
  }

  const handleLookupUsername = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = inviteQuery.trim().replace(/^@/, '')
    if (clean.length < 3 || searchingUser) return
    setSearchingUser(true)
    setLookupResult(null)
    setLookupNotFound(false)
    try {
      const found = await lookupUserByUsernameRemote(clean)
      if (found) {
        setLookupResult(found)
      } else {
        setLookupNotFound(true)
      }
    } catch (err) {
      toast({
        title: 'Lỗi tìm tài khoản',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setSearchingUser(false)
    }
  }

  const handleConfirmInvite = async () => {
    if (!activeProject || !lookupResult || inviting) return
    setInviting(true)
    try {
      const member = await inviteMemberToTeamProjectRemote(activeProject.id, lookupResult.username)
      setMembers((prev) =>
        prev.some((m) => m.userId === member.userId) ? prev : [...prev, member],
      )
      setInviteQuery('')
      setLookupResult(null)
      toast({
        title: `Đã mời @${member.username} vào nhóm`,
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Không thể mời thành viên',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    } finally {
      setInviting(false)
    }
  }

  // Optimistic Create Team Task with Rollback
  const handleCreateTeamTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeProject || !user?.id || !newTaskTitle.trim()) return
    const now = Date.now()
    const optimistic: TeamTask = {
      id: createId(),
      projectId: activeProject.id,
      title: newTaskTitle.trim(),
      status: 'todo',
      priority: newTaskPriority,
      assigneeId: newTaskAssignee || null,
      dueDate: newTaskDueDate || null,
      createdBy: user.id,
      createdAt: now,
      updatedAt: now,
    }
    setTasks((prev) => [optimistic, ...prev])
    setNewTaskTitle('')
    setNewTaskDueDate('')
    try {
      await createTeamTaskRemote(optimistic)
    } catch (err) {
      setTasks((prev) => prev.filter((t) => t.id !== optimistic.id))
      toast({
        title: 'Không thể tạo thẻ công việc',
        description: err instanceof Error ? err.message : 'Đã hoàn tác thay đổi.',
        variant: 'error',
      })
    }
  }

  // Optimistic Status / Assignee Update with Rollback
  const handleOptimisticUpdateTask = async (
    taskId: string,
    patch: Partial<Pick<TeamTask, 'status' | 'priority' | 'assigneeId'>>,
  ) => {
    const existing = tasksRef.current.find((t) => t.id === taskId)
    if (!existing) return
    const updated: TeamTask = { ...existing, ...patch, updatedAt: Date.now() }
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)))
    try {
      await updateTeamTaskRemote(taskId, patch)
    } catch (err) {
      setTasks((prev) => prev.map((t) => (t.id === taskId ? existing : t)))
      toast({
        title: 'Không thể cập nhật thẻ Kanban',
        description: err instanceof Error ? err.message : 'Đã hoàn tác trạng thái cũ.',
        variant: 'error',
      })
    }
  }

  // Optimistic Delete Team Task with Rollback
  const handleDeleteTask = async (taskId: string) => {
    const existing = tasksRef.current.find((t) => t.id === taskId)
    if (!existing) return
    setTasks((prev) => prev.filter((t) => t.id !== taskId))
    try {
      await deleteTeamTaskRemote(taskId)
    } catch (err) {
      setTasks((prev) => [existing, ...prev])
      toast({
        title: 'Không thể xóa thẻ Kanban',
        description: err instanceof Error ? err.message : 'Đã khôi phục thẻ.',
        variant: 'error',
      })
    }
  }

  const handleLeaveOrDeleteProject = async () => {
    if (!activeProject || !user?.id) return
    const isOwner = activeProject.createdBy === user.id
    try {
      if (isOwner) {
        await deleteTeamProjectRemote(activeProject.id)
        toast({ title: `Đã xóa dự án "${activeProject.name}"` })
      } else {
        await leaveTeamProjectRemote(activeProject.id, user.id)
        toast({ title: `Đã rời dự án "${activeProject.name}"` })
      }
      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== activeProject.id)
        setActiveProjectId(rest[0]?.id ?? null)
        return rest
      })
    } catch (err) {
      toast({
        title: 'Thao tác thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        variant: 'error',
      })
    }
  }

  const doneCount = tasks.filter((t) => t.status === 'done').length
  const progressPct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0

  return (
    <div className="space-y-5" data-testid="team-space-panel">
      {/* Create Project Bar */}
      <Card>
        <CardContent className="p-3.5">
          <form onSubmit={handleCreateProject} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <Input
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Tên đồ án / dự án nhóm mới (vd: Đồ án Công nghệ phần mềm)..."
              className="h-8 text-xs sm:col-span-5"
            />
            <Input
              value={newProjectDesc}
              onChange={(e) => setNewProjectDesc(e.target.value)}
              placeholder="Mô tả ngắn (tùy chọn)..."
              className="h-8 text-xs sm:col-span-5"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newProjectName.trim() || creatingProject}
              className="h-8 gap-1.5 text-xs sm:col-span-2"
            >
              {creatingProject ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              Tạo nhóm
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Project Switcher */}
      {projects.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {projects.map((p) => {
            const active = p.id === activeProjectId
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveProjectId(p.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <FolderKanban className="size-3.5" />
                <span className="truncate max-w-[180px]">{p.name}</span>
              </button>
            )
          })}
        </div>
      )}

      {loadingProjects ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
          <Loader2 className="size-4 animate-spin" />
          Đang tải dự án nhóm...
        </div>
      ) : activeProject ? (
        <div className="space-y-4">
          {/* Project Summary, Progress & Invite by exact username */}
          <Card>
            <CardHeader className="pb-3 flex-row flex-wrap items-start justify-between gap-3 space-y-0">
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-base">{activeProject.name}</CardTitle>
                {activeProject.description && (
                  <p className="text-xs text-muted-foreground">{activeProject.description}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center -space-x-1.5">
                  {members.slice(0, 6).map((m) => (
                    <div
                      key={m.userId}
                      title={`@${m.username} (${m.role === 'owner' ? 'Trưởng nhóm' : 'Thành viên'})`}
                      className="rounded-full ring-2 ring-card"
                    >
                      <UserAvatar username={m.username} avatarUrl={m.avatarUrl} size="xs" />
                    </div>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {members.length} thành viên
                </span>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => void handleLeaveOrDeleteProject()}
                  title={activeProject.createdBy === user?.id ? 'Xóa dự án' : 'Rời dự án'}
                  className="size-7 text-muted-foreground hover:text-destructive"
                >
                  {activeProject.createdBy === user?.id ? (
                    <Trash2 className="size-3.5" />
                  ) : (
                    <LogOut className="size-3.5" />
                  )}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5">
              {/* Group Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Tiến độ hoàn thành chung</span>
                  <span className="font-mono font-semibold text-primary tabular-nums">
                    {doneCount}/{tasks.length} task ({progressPct}%)
                  </span>
                </div>
                <Progress
                  value={progressPct}
                  className="h-2"
                  indicatorClassName="bg-accent-gradient"
                />
              </div>

              {/* Invite Member by exact username */}
              <div className="flex flex-col gap-2 border-t border-slate-200/60 dark:border-white/[0.05] pt-3 sm:flex-row sm:items-center sm:justify-between">
                <form onSubmit={handleLookupUsername} className="flex flex-1 items-center gap-2 max-w-md">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={inviteQuery}
                      onChange={(e) => {
                        setInviteQuery(e.target.value)
                        setLookupResult(null)
                        setLookupNotFound(false)
                      }}
                      placeholder="Tìm đúng username để mời (vd: engineer_01)..."
                      className="h-8 pl-8 font-mono text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={inviteQuery.trim().length < 3 || searchingUser}
                    className="h-8 text-xs shrink-0"
                  >
                    {searchingUser ? <Loader2 className="size-3.5 animate-spin" /> : 'Tìm'}
                  </Button>
                </form>

                {lookupResult && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs">
                    <UserAvatar
                      username={lookupResult.username}
                      avatarUrl={lookupResult.avatarUrl}
                      size="xs"
                    />
                    <span className="font-mono font-semibold text-foreground">
                      @{lookupResult.username}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      disabled={inviting}
                      onClick={() => void handleConfirmInvite()}
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <UserPlus className="size-3" />
                      Mời vào nhóm
                    </Button>
                  </div>
                )}

                {lookupNotFound && (
                  <span className="text-xs text-destructive">
                    Không tìm thấy tài khoản khớp chính xác.
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Quick Add Team Task Bar */}
          <form
            onSubmit={handleCreateTeamTask}
            className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-12"
          >
            <Input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Thêm đầu việc nhóm mới..."
              className="h-8 text-xs sm:col-span-5"
            />
            <select
              value={newTaskPriority}
              onChange={(e) => setNewTaskPriority(e.target.value as TaskPriority)}
              aria-label="Độ ưu tiên"
              className="h-8 rounded-lg border border-input bg-background px-2 font-mono text-xs sm:col-span-2"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={newTaskAssignee}
              onChange={(e) => setNewTaskAssignee(e.target.value)}
              aria-label="Người phụ trách"
              className="h-8 rounded-lg border border-input bg-background px-2 text-xs sm:col-span-2"
            >
              <option value="">Chưa giao...</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  @{m.username}
                </option>
              ))}
            </select>
            <Input
              type="date"
              value={newTaskDueDate}
              onChange={(e) => setNewTaskDueDate(e.target.value)}
              aria-label="Hạn hoàn thành"
              className="h-8 font-mono text-xs sm:col-span-2"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!newTaskTitle.trim()}
              className="h-8 gap-1 text-xs sm:col-span-1"
            >
              <Plus className="size-3.5" />
              Thêm
            </Button>
          </form>

          {/* 3-Column Realtime Kanban Board */}
          {loadingBoard ? (
            <div className="flex items-center justify-center py-10 text-xs text-muted-foreground gap-2">
              <Loader2 className="size-4 animate-spin" />
              Đang đồng bộ bảng Kanban...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {KANBAN_COLUMNS.map((col) => {
                const colTasks = tasks.filter((t) => t.status === col.id)
                const colIdx = STATUS_ORDER.indexOf(col.id)
                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => {
                      e.preventDefault()
                      if (dragOverCol !== col.id) setDragOverCol(col.id)
                    }}
                    onDragLeave={() => {
                      if (dragOverCol === col.id) setDragOverCol(null)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      const droppedId = e.dataTransfer.getData('text/plain') || draggingTaskId
                      setDraggingTaskId(null)
                      setDragOverCol(null)
                      if (droppedId) {
                        const t = tasksRef.current.find((item) => item.id === droppedId)
                        if (t && t.status !== col.id) {
                          void handleOptimisticUpdateTask(droppedId, { status: col.id })
                        }
                      }
                    }}
                    className={cn(
                      'flex min-h-[260px] flex-col rounded-xl border bg-card/75 p-3 space-y-2.5 transition-colors',
                      dragOverCol === col.id ? 'border-primary bg-primary/[0.06]' : 'border-border',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 dark:border-white/[0.05] pb-2">
                      <div className="flex items-center gap-2">
                        <span className={cn('size-2 rounded-full', col.dotClass)} />
                        <span className="text-xs font-semibold text-foreground">{col.label}</span>
                      </div>
                      <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground tabular-nums">
                        {colTasks.length}
                      </span>
                    </div>

                    {colTasks.length > 0 ? (
                      <div className="space-y-2">
                        {colTasks.map((task) => {
                          const assignee = task.assigneeId
                            ? memberMap.get(task.assigneeId)
                            : undefined
                          return (
                            <div
                              key={task.id}
                              draggable
                              onDragStart={(e) => {
                                setDraggingTaskId(task.id)
                                e.dataTransfer.setData('text/plain', task.id)
                                e.dataTransfer.effectAllowed = 'move'
                              }}
                              onDragEnd={() => {
                                setDraggingTaskId(null)
                                setDragOverCol(null)
                              }}
                              className={cn(
                                'group rounded-xl border border-border/80 bg-background/85 p-3 space-y-2.5 transition-all hover:border-foreground/20 cursor-grab active:cursor-grabbing',
                                draggingTaskId === task.id && 'opacity-50',
                                task.status === 'done' && 'opacity-75',
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p
                                  className={cn(
                                    'text-xs font-medium leading-snug text-foreground break-words',
                                    task.status === 'done' && 'line-through text-muted-foreground',
                                  )}
                                >
                                  {task.title}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTask(task.id)}
                                  aria-label="Xóa thẻ"
                                  className="rounded p-1 text-muted-foreground opacity-60 transition-opacity hover:text-destructive group-hover:opacity-100 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="size-3" />
                                </button>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge
                                    variant="outline"
                                    className={cn('px-1.5 py-0 font-mono text-[10px]', PRIORITY_META[task.priority].badgeClass)}
                                  >
                                    {task.priority}
                                  </Badge>
                                  {task.dueDate && (
                                    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground">
                                      <Calendar className="size-2.5" />
                                      {formatShortDate(task.dueDate)}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {assignee && (
                                    <div
                                      title={`Phụ trách: @${assignee.username}`}
                                      className="inline-flex items-center gap-1 rounded-full bg-muted/70 pr-1.5 pl-0.5 py-0.5"
                                    >
                                      <UserAvatar
                                        username={assignee.username}
                                        avatarUrl={assignee.avatarUrl}
                                        size="xs"
                                      />
                                      <span className="font-mono text-[9.5px] text-muted-foreground max-w-[68px] truncate">
                                        {assignee.username}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Quick Assignee & Mobile-Friendly Column Move Controls */}
                              <div className="flex items-center justify-between gap-1.5 border-t border-slate-200/50 dark:border-white/[0.04] pt-2">
                                <select
                                  value={task.assigneeId ?? ''}
                                  onChange={(e) =>
                                    void handleOptimisticUpdateTask(task.id, {
                                      assigneeId: e.target.value || null,
                                    })
                                  }
                                  aria-label="Đổi người phụ trách"
                                  className="h-6 max-w-[116px] rounded border border-border/70 bg-transparent px-1.5 font-mono text-[10px] text-muted-foreground focus:outline-none"
                                >
                                  <option value="">Chưa giao</option>
                                  {members.map((m) => (
                                    <option key={m.userId} value={m.userId}>
                                      @{m.username}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex items-center gap-1">
                                  {colIdx > 0 && (
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      onClick={() =>
                                        void handleOptimisticUpdateTask(task.id, {
                                          status: STATUS_ORDER[colIdx - 1],
                                        })
                                      }
                                      title="Chuyển sang cột trước"
                                      aria-label="Chuyển sang cột trước"
                                      className="size-6 text-muted-foreground hover:text-foreground"
                                    >
                                      <ArrowLeft className="size-3" />
                                    </Button>
                                  )}
                                  {colIdx < STATUS_ORDER.length - 1 && (
                                    <Button
                                      type="button"
                                      size="icon-sm"
                                      variant="ghost"
                                      onClick={() =>
                                        void handleOptimisticUpdateTask(task.id, {
                                          status: STATUS_ORDER[colIdx + 1],
                                        })
                                      }
                                      title={
                                        colIdx === 1
                                          ? 'Đánh dấu hoàn thành'
                                          : 'Chuyển sang Đang làm'
                                      }
                                      aria-label="Chuyển sang cột tiếp theo"
                                      className="size-6 text-muted-foreground hover:text-primary"
                                    >
                                      {colIdx === 1 ? (
                                        <Check className="size-3" />
                                      ) : (
                                        <ArrowRight className="size-3" />
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="py-8 text-center text-[11px] text-muted-foreground/70">
                        Kéo thẻ vào đây hoặc thêm đầu việc mới
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="Chưa có dự án đồ án nhóm nào"
          description="Tạo dự án chung, mời thành viên bằng username và cùng kéo thả bảng Kanban cập nhật tức thời."
        />
      )}
    </div>
  )
}
