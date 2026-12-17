import { supabase } from '@/lib/supabase'
import type {
  StudyRoom,
  StudyRoomLeaderboardEntry,
  TaskPriority,
  TeamProject,
  TeamProjectMember,
  TeamTask,
  TeamTaskStatus,
  UserProfileLite,
} from '@/db/types'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateStudyRoomCode(): string {
  const bytes = new Uint8Array(4)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 4; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  let suffix = ''
  for (let i = 0; i < 4; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length]
  }
  return `HUB-${suffix}`
}

export function normalizeStudyRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
}

function toMs(iso: unknown): number {
  if (typeof iso !== 'string') return Date.now()
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : Date.now()
}

function mapStudyRoom(row: Record<string, unknown>): StudyRoom {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    name: String(row.name ?? ''),
    createdBy: String(row.created_by ?? ''),
    createdAt: toMs(row.created_at),
  }
}

function mapTeamProject(row: Record<string, unknown>): TeamProject {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    description: String(row.description ?? ''),
    createdBy: String(row.created_by ?? ''),
    createdAt: toMs(row.created_at),
  }
}

export function mapTeamTaskRow(row: Record<string, unknown>): TeamTask {
  const rawStatus = String(row.status ?? 'todo')
  const status: TeamTaskStatus =
    rawStatus === 'doing' || rawStatus === 'done' ? rawStatus : 'todo'
  const rawPrio = String(row.priority ?? 'P2')
  const priority: TaskPriority =
    rawPrio === 'P1' || rawPrio === 'P2' || rawPrio === 'P3' || rawPrio === 'P4'
      ? rawPrio
      : 'P2'
  return {
    id: String(row.id),
    projectId: String(row.project_id ?? ''),
    title: String(row.title ?? ''),
    status,
    priority,
    assigneeId: typeof row.assignee_id === 'string' ? row.assignee_id : null,
    dueDate: typeof row.due_date === 'string' && row.due_date ? row.due_date : null,
    createdBy: String(row.created_by ?? ''),
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
  }
}

// ---------------------------------------------------------------------------
// Study Rooms (Co-Focus)
// ---------------------------------------------------------------------------

export async function fetchMyStudyRooms(): Promise<StudyRoom[]> {
  const { data, error } = await supabase
    .from('study_rooms')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => mapStudyRoom(r as Record<string, unknown>))
}

export async function createStudyRoomRemote(name: string): Promise<StudyRoom> {
  // Retry up to 3 times if random code collides
  let lastError: Error | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateStudyRoomCode()
    const { data, error } = await supabase.rpc('create_study_room', {
      p_name: name.trim(),
      p_code: code,
    })
    if (!error && data) {
      return mapStudyRoom(data as Record<string, unknown>)
    }
    lastError = new Error(error?.message ?? 'Không thể tạo phòng học chung.')
    if (!error?.message?.toLowerCase().includes('duplicate')) break
  }
  throw lastError ?? new Error('Không thể tạo phòng học chung.')
}

export async function joinStudyRoomByCodeRemote(rawCode: string): Promise<StudyRoom> {
  const code = normalizeStudyRoomCode(rawCode)
  if (code.length < 4) {
    throw new Error('Vui lòng nhập mã phòng hợp lệ (vd: HUB-7X2A).')
  }
  const { data, error } = await supabase.rpc('join_study_room_by_code', {
    p_code: code,
  })
  if (error || !data) {
    throw new Error(error?.message ?? 'Không tìm thấy phòng học với mã này.')
  }
  return mapStudyRoom(data as Record<string, unknown>)
}

export async function leaveStudyRoomRemote(roomId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('study_room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function deleteStudyRoomRemote(roomId: string): Promise<void> {
  const { error } = await supabase.from('study_rooms').delete().eq('id', roomId)
  if (error) throw new Error(error.message)
}

export async function fetchStudyRoomLeaderboard(
  roomId: string,
): Promise<StudyRoomLeaderboardEntry[]> {
  const { data, error } = await supabase.rpc('get_study_room_leaderboard', {
    p_room_id: roomId,
  })
  if (error) throw new Error(error.message)
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    userId: String(row.user_id),
    username: String(row.username ?? 'member'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    joinedAt: toMs(row.joined_at),
    minutes7d: Number(row.minutes_7d ?? 0),
    sessions7d: Number(row.sessions_7d ?? 0),
  }))
}

// ---------------------------------------------------------------------------
// Team Projects & Realtime Kanban
// ---------------------------------------------------------------------------

export async function lookupUserByUsernameRemote(
  username: string,
): Promise<UserProfileLite | null> {
  const clean = username.trim().replace(/^@/, '').toLowerCase()
  if (clean.length < 3) return null
  const { data, error } = await supabase.rpc('lookup_profile_by_username', {
    p_username: clean,
  })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Array<Record<string, unknown>>
  if (rows.length === 0) return null
  return {
    id: String(rows[0].id),
    username: String(rows[0].username),
    avatarUrl: typeof rows[0].avatar_url === 'string' ? rows[0].avatar_url : null,
  }
}

export async function fetchMyTeamProjects(): Promise<TeamProject[]> {
  const { data, error } = await supabase
    .from('team_projects')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => mapTeamProject(r as Record<string, unknown>))
}

export async function createTeamProjectRemote(
  name: string,
  description: string,
): Promise<TeamProject> {
  const { data, error } = await supabase.rpc('create_team_project', {
    p_name: name.trim(),
    p_description: description.trim(),
  })
  if (error || !data) throw new Error(error?.message ?? 'Không thể tạo dự án nhóm.')
  return mapTeamProject(data as Record<string, unknown>)
}

export async function deleteTeamProjectRemote(projectId: string): Promise<void> {
  const { error } = await supabase.from('team_projects').delete().eq('id', projectId)
  if (error) throw new Error(error.message)
}

export async function leaveTeamProjectRemote(projectId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('team_project_members')
    .delete()
    .eq('project_id', projectId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
}

export async function fetchTeamProjectMembers(projectId: string): Promise<TeamProjectMember[]> {
  const { data, error } = await supabase.rpc('get_team_project_members_profiles', {
    p_project_id: projectId,
  })
  if (error) throw new Error(error.message)
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    userId: String(row.user_id),
    username: String(row.username ?? 'member'),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    role: row.role === 'owner' ? 'owner' : 'member',
    joinedAt: toMs(row.joined_at),
  }))
}

export async function inviteMemberToTeamProjectRemote(
  projectId: string,
  username: string,
): Promise<TeamProjectMember> {
  const clean = username.trim().replace(/^@/, '').toLowerCase()
  const { data, error } = await supabase.rpc('invite_member_to_team_project', {
    p_project_id: projectId,
    p_username: clean,
  })
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Array<Record<string, unknown>>
  if (rows.length === 0) throw new Error('Không thể mời thành viên.')
  const row = rows[0]
  return {
    userId: String(row.user_id),
    username: String(row.username),
    avatarUrl: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    role: row.role === 'owner' ? 'owner' : 'member',
    joinedAt: toMs(row.joined_at),
  }
}

export async function fetchTeamTasks(projectId: string): Promise<TeamTask[]> {
  const { data, error } = await supabase
    .from('team_tasks')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => mapTeamTaskRow(r as Record<string, unknown>))
}

export async function createTeamTaskRemote(task: TeamTask): Promise<void> {
  const { error } = await supabase.from('team_tasks').insert({
    id: task.id,
    project_id: task.projectId,
    title: task.title,
    status: task.status,
    priority: task.priority,
    assignee_id: task.assigneeId,
    due_date: task.dueDate,
    created_by: task.createdBy,
    created_at: new Date(task.createdAt).toISOString(),
    updated_at: new Date(task.updatedAt).toISOString(),
  })
  if (error) throw new Error(error.message)
}

export async function updateTeamTaskRemote(
  taskId: string,
  patch: Partial<{
    title: string
    status: TeamTaskStatus
    priority: TaskPriority
    assigneeId: string | null
    dueDate: string | null
  }>,
): Promise<void> {
  const payload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (patch.title !== undefined) payload.title = patch.title
  if (patch.status !== undefined) payload.status = patch.status
  if (patch.priority !== undefined) payload.priority = patch.priority
  if (patch.assigneeId !== undefined) payload.assignee_id = patch.assigneeId
  if (patch.dueDate !== undefined) payload.due_date = patch.dueDate

  const { error } = await supabase.from('team_tasks').update(payload).eq('id', taskId)
  if (error) throw new Error(error.message)
}

export async function deleteTeamTaskRemote(taskId: string): Promise<void> {
  const { error } = await supabase.from('team_tasks').delete().eq('id', taskId)
  if (error) throw new Error(error.message)
}
