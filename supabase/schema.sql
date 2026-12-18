-- ============================================================================
-- Personal Productivity Hub — Supabase Multi-User Schema & RLS
-- Run this script once in Supabase SQL Editor.
-- Also disable "Confirm email" under Authentication -> Providers -> Email
-- so username-based accounts (username@personalhub.app) can sign in immediately.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (
    char_length(username) >= 3
    and char_length(username) <= 32
    and username ~ '^[a-z0-9_]+$'
  ),
  avatar_url text,
  hub_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. study_items (Môn học / Đồ án)
-- ----------------------------------------------------------------------------
create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text not null default '',
  type text not null default 'Môn học' check (type in ('Môn học', 'Đồ án')),
  color text not null default 'indigo',
  deadline text,
  progress_mode text not null default 'auto' check (progress_mode in ('auto', 'manual')),
  manual_progress integer not null default 0 check (manual_progress >= 0 and manual_progress <= 100),
  milestones jsonb not null default '[]'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_study_items_user_id on public.study_items(user_id);
create index if not exists idx_study_items_user_deadline on public.study_items(user_id, deadline);

-- ----------------------------------------------------------------------------
-- 3. tasks
-- ----------------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  notes text not null default '',
  category text not null default 'Học tập' check (category in ('Học tập', 'Đồ án', 'Công việc', 'Cá nhân')),
  priority text not null default 'P2' check (priority in ('P1', 'P2', 'P3', 'P4')),
  due_date text,
  completed boolean not null default false,
  completed_at timestamptz,
  subtasks jsonb not null default '[]'::jsonb,
  course_id uuid references public.study_items(id) on delete set null,
  completed_pomodoros integer not null default 0 check (completed_pomodoros >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_id on public.tasks(user_id);
create index if not exists idx_tasks_user_due_date on public.tasks(user_id, due_date);
create index if not exists idx_tasks_user_course on public.tasks(user_id, course_id);
create index if not exists idx_tasks_course_id on public.tasks(course_id);

-- ----------------------------------------------------------------------------
-- 4. pomodoro_sessions
-- ----------------------------------------------------------------------------
create table if not exists public.pomodoro_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  task_title_snapshot text,
  course_id uuid references public.study_items(id) on delete set null,
  category_snapshot text,
  mode text not null default 'focus' check (mode in ('focus', 'break')),
  planned_minutes integer not null default 25 check (planned_minutes > 0),
  actual_minutes integer not null default 25 check (actual_minutes >= 0),
  completed_at timestamptz not null default now(),
  date_key text not null
);

create index if not exists idx_pomodoro_sessions_user_date on public.pomodoro_sessions(user_id, date_key);
create index if not exists idx_pomodoro_sessions_user_task on public.pomodoro_sessions(user_id, task_id);
create index if not exists idx_pomodoro_sessions_task_id on public.pomodoro_sessions(task_id);
create index if not exists idx_pomodoro_sessions_course_id on public.pomodoro_sessions(course_id);

-- ----------------------------------------------------------------------------
-- 5. time_blocks
-- ----------------------------------------------------------------------------
create table if not exists public.time_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date_key text not null,
  title text not null,
  start_time text not null,
  end_time text not null,
  category text not null default 'Đồ án' check (category in ('Học tập', 'Đồ án', 'Công việc', 'Cá nhân')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_time_blocks_user_date on public.time_blocks(user_id, date_key);

-- ----------------------------------------------------------------------------
-- 6. scratchpad_notes
-- ----------------------------------------------------------------------------
create table if not exists public.scratchpad_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scratchpad_notes_user_id on public.scratchpad_notes(user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 7. ai_quotas
-- ----------------------------------------------------------------------------
create table if not exists public.ai_quotas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  note text not null default '',
  status text not null default 'ready' check (status in ('ready', 'low', 'cooldown')),
  cooldown_until timestamptz,
  cooldown_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_quotas_user_id on public.ai_quotas(user_id, created_at);

-- ----------------------------------------------------------------------------
-- 8. user_settings
-- ----------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'engineer-dark' check (theme in (
    'engineer-dark',
    'academic-paper',
    'botanical-lab',
    'blossom-lavender',
    'oceanic-pro',
    'midnight-glow'
  )),
  layout_mode text not null default 'command-center' check (layout_mode in ('clean', 'command-center')),
  sound_enabled boolean not null default true,
  pomodoro_preset text not null default '25-5' check (pomodoro_preset in ('25-5', '50-10', 'custom')),
  focus_minutes integer not null default 25 check (focus_minutes >= 1 and focus_minutes <= 180),
  break_minutes integer not null default 5 check (break_minutes >= 1 and break_minutes <= 60),
  daily_focus_goal_minutes integer not null default 60 check (daily_focus_goal_minutes >= 10 and daily_focus_goal_minutes <= 480),
  work_links jsonb,
  break_links jsonb,
  focus_playlists jsonb,
  active_pomodoro jsonb,
  ai_prompt_draft jsonb not null default '{"context":"","request":"","updatedAt":0}'::jsonb,
  ai_tools_initialized boolean not null default false,
  onboarding_completed boolean not null default false,
  dynamic_island_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. calendar_events (Google Calendar-style Events & Reminders)
-- ----------------------------------------------------------------------------
create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  location text not null default '',
  start_at timestamptz not null,
  end_at timestamptz not null,
  all_day boolean not null default false,
  color text not null default 'study' check (color in ('study', 'work', 'project', 'sport', 'personal')),
  recurrence text not null default 'none' check (recurrence in ('none', 'daily', 'weekly', 'monthly')),
  recurrence_days integer[] not null default '{}',
  recurrence_until date,
  reminders integer[] not null default '{10}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_end_after_start check (end_at >= start_at)
);

create index if not exists idx_calendar_events_user_start
  on public.calendar_events(user_id, start_at);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.study_items enable row level security;
alter table public.tasks enable row level security;
alter table public.pomodoro_sessions enable row level security;
alter table public.time_blocks enable row level security;
alter table public.scratchpad_notes enable row level security;
alter table public.ai_quotas enable row level security;
alter table public.user_settings enable row level security;
alter table public.calendar_events enable row level security;

-- profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using ((select auth.uid()) = id);

-- study_items policies
drop policy if exists "study_items_select_own" on public.study_items;
create policy "study_items_select_own" on public.study_items
  for select using ((select auth.uid()) = user_id);

drop policy if exists "study_items_insert_own" on public.study_items;
create policy "study_items_insert_own" on public.study_items
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "study_items_update_own" on public.study_items;
create policy "study_items_update_own" on public.study_items
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "study_items_delete_own" on public.study_items;
create policy "study_items_delete_own" on public.study_items
  for delete using ((select auth.uid()) = user_id);

-- tasks policies
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
  for select using ((select auth.uid()) = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
  for delete using ((select auth.uid()) = user_id);

-- pomodoro_sessions policies
drop policy if exists "pomodoro_sessions_select_own" on public.pomodoro_sessions;
create policy "pomodoro_sessions_select_own" on public.pomodoro_sessions
  for select using ((select auth.uid()) = user_id);

drop policy if exists "pomodoro_sessions_insert_own" on public.pomodoro_sessions;
create policy "pomodoro_sessions_insert_own" on public.pomodoro_sessions
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "pomodoro_sessions_update_own" on public.pomodoro_sessions;
create policy "pomodoro_sessions_update_own" on public.pomodoro_sessions
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "pomodoro_sessions_delete_own" on public.pomodoro_sessions;
create policy "pomodoro_sessions_delete_own" on public.pomodoro_sessions
  for delete using ((select auth.uid()) = user_id);

-- time_blocks policies
drop policy if exists "time_blocks_select_own" on public.time_blocks;
create policy "time_blocks_select_own" on public.time_blocks
  for select using ((select auth.uid()) = user_id);

drop policy if exists "time_blocks_insert_own" on public.time_blocks;
create policy "time_blocks_insert_own" on public.time_blocks
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "time_blocks_update_own" on public.time_blocks;
create policy "time_blocks_update_own" on public.time_blocks
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "time_blocks_delete_own" on public.time_blocks;
create policy "time_blocks_delete_own" on public.time_blocks
  for delete using ((select auth.uid()) = user_id);

-- scratchpad_notes policies
drop policy if exists "scratchpad_notes_select_own" on public.scratchpad_notes;
create policy "scratchpad_notes_select_own" on public.scratchpad_notes
  for select using ((select auth.uid()) = user_id);

drop policy if exists "scratchpad_notes_insert_own" on public.scratchpad_notes;
create policy "scratchpad_notes_insert_own" on public.scratchpad_notes
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "scratchpad_notes_update_own" on public.scratchpad_notes;
create policy "scratchpad_notes_update_own" on public.scratchpad_notes
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "scratchpad_notes_delete_own" on public.scratchpad_notes;
create policy "scratchpad_notes_delete_own" on public.scratchpad_notes
  for delete using ((select auth.uid()) = user_id);

-- ai_quotas policies
drop policy if exists "ai_quotas_select_own" on public.ai_quotas;
create policy "ai_quotas_select_own" on public.ai_quotas
  for select using ((select auth.uid()) = user_id);

drop policy if exists "ai_quotas_insert_own" on public.ai_quotas;
create policy "ai_quotas_insert_own" on public.ai_quotas
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "ai_quotas_update_own" on public.ai_quotas;
create policy "ai_quotas_update_own" on public.ai_quotas
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "ai_quotas_delete_own" on public.ai_quotas;
create policy "ai_quotas_delete_own" on public.ai_quotas
  for delete using ((select auth.uid()) = user_id);

-- user_settings policies
drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select using ((select auth.uid()) = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own" on public.user_settings
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own" on public.user_settings
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own" on public.user_settings
  for delete using ((select auth.uid()) = user_id);

-- ============================================================================
-- Helper Trigger & RPC for Username Auth
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
begin
  v_username := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)));
  v_username := regexp_replace(v_username, '[^a-z0-9_]', '_', 'g');
  if char_length(v_username) < 3 then
    v_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  insert into public.profiles (id, username)
  values (new.id, substr(v_username, 1, 32))
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ============================================================================
-- RLS Policies for calendar_events
-- ============================================================================

drop policy if exists "calendar_events_select_own" on public.calendar_events;
create policy "calendar_events_select_own" on public.calendar_events
  for select using ((select auth.uid()) = user_id);

drop policy if exists "calendar_events_insert_own" on public.calendar_events;
create policy "calendar_events_insert_own" on public.calendar_events
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "calendar_events_update_own" on public.calendar_events;
create policy "calendar_events_update_own" on public.calendar_events
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "calendar_events_delete_own" on public.calendar_events;
create policy "calendar_events_delete_own" on public.calendar_events
  for delete using ((select auth.uid()) = user_id);

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.is_username_taken(p_username text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.profiles where username = lower(trim(p_username))
  );
$$;

grant execute on function public.is_username_taken(text) to anon, authenticated;

-- ============================================================================
-- Migration: Layout Mode (Clean / Command Center)
-- Safe to run on existing databases that already executed the initial schema.
-- ============================================================================

alter table public.user_settings
  add column if not exists layout_mode text not null default 'command-center';

alter table public.user_settings
  drop constraint if exists user_settings_layout_mode_check;

alter table public.user_settings
  add constraint user_settings_layout_mode_check
  check (layout_mode in ('clean', 'command-center'));

-- ============================================================================
-- Migration: Custom Avatar URL & Hub Name per user profile
-- ============================================================================

alter table public.profiles
  add column if not exists avatar_url text;

alter table public.profiles
  add column if not exists hub_name text;

-- ============================================================================
-- Migration: Focus Audio YouTube Playlists per user
-- ============================================================================

alter table public.user_settings
  add column if not exists focus_playlists jsonb;

-- ============================================================================
-- Migration: Upgrade Theme System to 6 Multi-Accent Themes
-- ============================================================================

alter table public.user_settings
  drop constraint if exists user_settings_theme_check;

update public.user_settings
  set theme = case
    when theme in ('minimal-calm', 'light') then 'oceanic-pro'
    when theme = 'midnight-nord' then 'midnight-glow'
    when theme = 'dark' then 'engineer-dark'
    else theme
  end
  where theme in ('minimal-calm', 'midnight-nord', 'light', 'dark');

alter table public.user_settings
  add constraint user_settings_theme_check
  check (theme in (
    'engineer-dark',
    'academic-paper',
    'botanical-lab',
    'blossom-lavender',
    'oceanic-pro',
    'midnight-glow'
  ));

alter table public.user_settings
  alter column theme set default 'engineer-dark';

-- ============================================================================
-- Migration: Scratchpad Pinned Notes, FK Indexes & RLS InitPlan Hardening
-- ============================================================================

alter table public.scratchpad_notes
  add column if not exists pinned boolean not null default false;

create index if not exists idx_tasks_course_id on public.tasks(course_id);
create index if not exists idx_pomodoro_sessions_task_id on public.pomodoro_sessions(task_id);
create index if not exists idx_pomodoro_sessions_course_id on public.pomodoro_sessions(course_id);

revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ============================================================================
-- Migration: Web Push Subscriptions, Notification Deduplication & pg_cron/pg_net
-- ============================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  timezone text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint)
);

create index if not exists idx_push_subscriptions_user_id
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select using ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete using ((select auth.uid()) = user_id);

create table if not exists public.sent_notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  reminder_minutes integer not null,
  occurrence_at timestamptz not null,
  sent_at timestamptz not null default now(),
  constraint sent_notifications_unique_occurrence unique (event_id, reminder_minutes, occurrence_at)
);

create index if not exists idx_sent_notifications_sent_at
  on public.sent_notifications(sent_at);

alter table public.sent_notifications enable row level security;

drop policy if exists "sent_notifications_select_own" on public.sent_notifications;
create policy "sent_notifications_select_own" on public.sent_notifications
  for select using (
    exists (
      select 1
      from public.calendar_events e
      where e.id = sent_notifications.event_id
        and e.user_id = (select auth.uid())
    )
  );

create or replace function public.get_push_runtime_secrets()
returns jsonb
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_result jsonb;
begin
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  into v_result
  from vault.decrypted_secrets
  where name in (
    'vapid_public_key',
    'vapid_private_key',
    'vapid_subject',
    'cron_secret',
    'project_url'
  );
  return v_result;
end;
$$;

revoke all on function public.get_push_runtime_secrets() from public, anon, authenticated;
grant execute on function public.get_push_runtime_secrets() to service_role;

-- ============================================================================
-- Migration: Quick Onboarding flag per user (false for new users, true for existing)
-- ============================================================================

alter table public.user_settings
  add column if not exists onboarding_completed boolean not null default false;

update public.user_settings
  set onboarding_completed = true
  where onboarding_completed = false;

-- ============================================================================
-- Migration: Smart Auto-Scheduler (tasks.estimated_minutes & calendar 'auto')
-- ============================================================================

alter table public.tasks
  add column if not exists estimated_minutes integer;

alter table public.tasks
  drop constraint if exists tasks_estimated_minutes_check;

alter table public.tasks
  add constraint tasks_estimated_minutes_check
  check (estimated_minutes is null or (estimated_minutes >= 5 and estimated_minutes <= 480));

alter table public.calendar_events
  drop constraint if exists calendar_events_color_check;

alter table public.calendar_events
  add constraint calendar_events_color_check
  check (color in ('study', 'work', 'project', 'sport', 'personal', 'auto'));

-- ============================================================================
-- Migration: Realtime Collaboration (Co-Focus Study Rooms & Mini Team Space)
-- ============================================================================

create table if not exists public.study_rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check (
    char_length(code) >= 6 and char_length(code) <= 10 and code ~ '^[A-Z0-9-]+$'
  ),
  name text not null,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists idx_study_rooms_created_by on public.study_rooms(created_by);

create table if not exists public.study_room_members (
  room_id uuid not null references public.study_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists idx_study_room_members_user_id on public.study_room_members(user_id);

create table if not exists public.team_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists idx_team_projects_created_by on public.team_projects(created_by);

create table if not exists public.team_project_members (
  project_id uuid not null references public.team_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists idx_team_project_members_user_id on public.team_project_members(user_id);

create table if not exists public.team_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.team_projects(id) on delete cascade,
  title text not null,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority text not null default 'P2' check (priority in ('P1', 'P2', 'P3', 'P4')),
  assignee_id uuid references auth.users(id) on delete set null,
  due_date text,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_team_tasks_project_status on public.team_tasks(project_id, status);
create index if not exists idx_team_tasks_assignee_id on public.team_tasks(assignee_id);
create index if not exists idx_team_tasks_created_by on public.team_tasks(created_by);

create or replace function public.is_study_room_member(p_room_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.study_room_members where room_id = p_room_id and user_id = auth.uid());
$$;
revoke all on function public.is_study_room_member(uuid) from public, anon;
grant execute on function public.is_study_room_member(uuid) to authenticated;

create or replace function public.is_team_project_member(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_project_members where project_id = p_project_id and user_id = auth.uid());
$$;
revoke all on function public.is_team_project_member(uuid) from public, anon;
grant execute on function public.is_team_project_member(uuid) to authenticated;

create or replace function public.is_team_project_owner(p_project_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.team_project_members where project_id = p_project_id and user_id = auth.uid() and role = 'owner');
$$;
revoke all on function public.is_team_project_owner(uuid) from public, anon;
grant execute on function public.is_team_project_owner(uuid) to authenticated;

alter table public.study_rooms enable row level security;
alter table public.study_room_members enable row level security;
alter table public.team_projects enable row level security;
alter table public.team_project_members enable row level security;
alter table public.team_tasks enable row level security;

drop policy if exists "study_rooms_select_member" on public.study_rooms;
create policy "study_rooms_select_member" on public.study_rooms for select using (public.is_study_room_member(id) or (select auth.uid()) = created_by);
drop policy if exists "study_rooms_insert_own" on public.study_rooms;
create policy "study_rooms_insert_own" on public.study_rooms for insert with check ((select auth.uid()) = created_by);
drop policy if exists "study_rooms_update_creator" on public.study_rooms;
create policy "study_rooms_update_creator" on public.study_rooms for update using ((select auth.uid()) = created_by) with check ((select auth.uid()) = created_by);
drop policy if exists "study_rooms_delete_creator" on public.study_rooms;
create policy "study_rooms_delete_creator" on public.study_rooms for delete using ((select auth.uid()) = created_by);

drop policy if exists "study_room_members_select_member" on public.study_room_members;
create policy "study_room_members_select_member" on public.study_room_members for select using (public.is_study_room_member(room_id));
drop policy if exists "study_room_members_insert_self" on public.study_room_members;
create policy "study_room_members_insert_self" on public.study_room_members for insert with check ((select auth.uid()) = user_id);
drop policy if exists "study_room_members_delete_self" on public.study_room_members;
create policy "study_room_members_delete_self" on public.study_room_members for delete using ((select auth.uid()) = user_id);

drop policy if exists "team_projects_select_member" on public.team_projects;
create policy "team_projects_select_member" on public.team_projects for select using (public.is_team_project_member(id) or (select auth.uid()) = created_by);
drop policy if exists "team_projects_insert_own" on public.team_projects;
create policy "team_projects_insert_own" on public.team_projects for insert with check ((select auth.uid()) = created_by);
drop policy if exists "team_projects_update_owner" on public.team_projects;
create policy "team_projects_update_owner" on public.team_projects for update using (public.is_team_project_owner(id)) with check (public.is_team_project_owner(id));
drop policy if exists "team_projects_delete_owner" on public.team_projects;
create policy "team_projects_delete_owner" on public.team_projects for delete using (public.is_team_project_owner(id) or (select auth.uid()) = created_by);

drop policy if exists "team_project_members_select_member" on public.team_project_members;
create policy "team_project_members_select_member" on public.team_project_members for select using (public.is_team_project_member(project_id));
drop policy if exists "team_project_members_insert_member" on public.team_project_members;
create policy "team_project_members_insert_member" on public.team_project_members for insert with check (public.is_team_project_member(project_id) or (select auth.uid()) = user_id);
drop policy if exists "team_project_members_delete_self_or_owner" on public.team_project_members;
create policy "team_project_members_delete_self_or_owner" on public.team_project_members for delete using ((select auth.uid()) = user_id or public.is_team_project_owner(project_id));

drop policy if exists "team_tasks_select_member" on public.team_tasks;
create policy "team_tasks_select_member" on public.team_tasks for select using (public.is_team_project_member(project_id));
drop policy if exists "team_tasks_insert_member" on public.team_tasks;
create policy "team_tasks_insert_member" on public.team_tasks for insert with check (public.is_team_project_member(project_id) and (select auth.uid()) = created_by);
drop policy if exists "team_tasks_update_member" on public.team_tasks;
create policy "team_tasks_update_member" on public.team_tasks for update using (public.is_team_project_member(project_id)) with check (public.is_team_project_member(project_id));
drop policy if exists "team_tasks_delete_member" on public.team_tasks;
create policy "team_tasks_delete_member" on public.team_tasks for delete using (public.is_team_project_member(project_id));

create or replace function public.lookup_profile_by_username(p_username text)
returns table (id uuid, username text, avatar_url text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar_url
  from public.profiles p
  where auth.uid() is not null and p.username = lower(trim(p_username))
  limit 1;
$$;
revoke all on function public.lookup_profile_by_username(text) from public, anon;
grant execute on function public.lookup_profile_by_username(text) to authenticated;

create or replace function public.create_study_room(p_name text, p_code text)
returns public.study_rooms
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9-]', '', 'g'));
  v_room public.study_rooms;
begin
  if v_uid is null then raise exception 'Chưa đăng nhập'; end if;
  if char_length(v_clean_name) < 2 then raise exception 'Tên phòng cần tối thiểu 2 ký tự'; end if;
  if char_length(v_clean_code) < 6 or char_length(v_clean_code) > 10 then raise exception 'Mã phòng không hợp lệ'; end if;
  insert into public.study_rooms (code, name, created_by)
  values (v_clean_code, substr(v_clean_name, 1, 80), v_uid)
  returning * into v_room;
  insert into public.study_room_members (room_id, user_id)
  values (v_room.id, v_uid) on conflict (room_id, user_id) do nothing;
  return v_room;
end;
$$;
revoke all on function public.create_study_room(text, text) from public, anon;
grant execute on function public.create_study_room(text, text) to authenticated;

create or replace function public.join_study_room_by_code(p_code text)
returns public.study_rooms
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := upper(regexp_replace(trim(coalesce(p_code, '')), '[^A-Za-z0-9-]', '', 'g'));
  v_compact text := replace(v_norm, '-', '');
  v_room public.study_rooms;
begin
  if v_uid is null then raise exception 'Chưa đăng nhập'; end if;
  select * into v_room from public.study_rooms
  where code = v_norm or replace(code, '-', '') = v_compact limit 1;
  if v_room.id is null then raise exception 'Không tìm thấy phòng học với mã %', v_norm; end if;
  insert into public.study_room_members (room_id, user_id)
  values (v_room.id, v_uid) on conflict (room_id, user_id) do nothing;
  return v_room;
end;
$$;
revoke all on function public.join_study_room_by_code(text) from public, anon;
grant execute on function public.join_study_room_by_code(text) to authenticated;

create or replace function public.get_study_room_leaderboard(p_room_id uuid)
returns table (user_id uuid, username text, avatar_url text, joined_at timestamptz, minutes_7d bigint, sessions_7d bigint)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(p.username, 'member') as username, p.avatar_url, m.joined_at,
    coalesce(sum(s.actual_minutes), 0)::bigint as minutes_7d, count(s.id)::bigint as sessions_7d
  from public.study_room_members m
  left join public.profiles p on p.id = m.user_id
  left join public.pomodoro_sessions s
    on s.user_id = m.user_id and s.mode = 'focus' and s.completed_at >= now() - interval '7 days'
  where m.room_id = p_room_id and public.is_study_room_member(p_room_id)
  group by m.user_id, p.username, p.avatar_url, m.joined_at
  order by minutes_7d desc, sessions_7d desc, m.joined_at asc;
$$;
revoke all on function public.get_study_room_leaderboard(uuid) from public, anon;
grant execute on function public.get_study_room_leaderboard(uuid) to authenticated;

create or replace function public.create_team_project(p_name text, p_description text default '')
returns public.team_projects
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_clean_name text := trim(coalesce(p_name, ''));
  v_project public.team_projects;
begin
  if v_uid is null then raise exception 'Chưa đăng nhập'; end if;
  if char_length(v_clean_name) < 2 then raise exception 'Tên dự án cần tối thiểu 2 ký tự'; end if;
  insert into public.team_projects (name, description, created_by)
  values (substr(v_clean_name, 1, 100), substr(trim(coalesce(p_description, '')), 1, 400), v_uid)
  returning * into v_project;
  insert into public.team_project_members (project_id, user_id, role)
  values (v_project.id, v_uid, 'owner') on conflict (project_id, user_id) do nothing;
  return v_project;
end;
$$;
revoke all on function public.create_team_project(text, text) from public, anon;
grant execute on function public.create_team_project(text, text) to authenticated;

create or replace function public.get_team_project_members_profiles(p_project_id uuid)
returns table (user_id uuid, username text, avatar_url text, role text, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(p.username, 'member') as username, p.avatar_url, m.role, m.joined_at
  from public.team_project_members m
  left join public.profiles p on p.id = m.user_id
  where m.project_id = p_project_id and public.is_team_project_member(p_project_id)
  order by case when m.role = 'owner' then 0 else 1 end, m.joined_at asc;
$$;
revoke all on function public.get_team_project_members_profiles(uuid) from public, anon;
grant execute on function public.get_team_project_members_profiles(uuid) to authenticated;

create or replace function public.invite_member_to_team_project(p_project_id uuid, p_username text)
returns table (user_id uuid, username text, avatar_url text, role text, joined_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_target public.profiles;
  v_joined timestamptz;
begin
  if auth.uid() is null or not public.is_team_project_member(p_project_id) then
    raise exception 'Bạn không có quyền mời thành viên vào dự án này';
  end if;
  select * into v_target from public.profiles
  where profiles.username = lower(trim(coalesce(p_username, ''))) limit 1;
  if v_target.id is null then
    raise exception 'Không tìm thấy tài khoản @%', lower(trim(coalesce(p_username, '')));
  end if;
  insert into public.team_project_members (project_id, user_id, role)
  values (p_project_id, v_target.id, 'member')
  on conflict (project_id, user_id) do nothing
  returning team_project_members.joined_at into v_joined;
  if v_joined is null then
    select m.joined_at into v_joined from public.team_project_members m
    where m.project_id = p_project_id and m.user_id = v_target.id;
  end if;
  return query select v_target.id, v_target.username, v_target.avatar_url, 'member'::text, coalesce(v_joined, now());
end;
$$;
revoke all on function public.invite_member_to_team_project(uuid, text) from public, anon;
grant execute on function public.invite_member_to_team_project(uuid, text) to authenticated;

alter table public.team_tasks replica identity full;
alter publication supabase_realtime add table public.team_tasks, public.team_project_members, public.team_projects, public.study_room_members;

-- ============================================================================
-- Migration: Hub AI Agent Conversation History (agent_messages)
-- ============================================================================

create table if not exists public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  tool_actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_messages_user_created
  on public.agent_messages(user_id, created_at asc);

alter table public.agent_messages enable row level security;

drop policy if exists "agent_messages_select_own" on public.agent_messages;
create policy "agent_messages_select_own" on public.agent_messages
  for select using ((select auth.uid()) = user_id);

drop policy if exists "agent_messages_insert_own" on public.agent_messages;
create policy "agent_messages_insert_own" on public.agent_messages
  for insert with check ((select auth.uid()) = user_id);

drop policy if exists "agent_messages_update_own" on public.agent_messages;
create policy "agent_messages_update_own" on public.agent_messages
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "agent_messages_delete_own" on public.agent_messages;
create policy "agent_messages_delete_own" on public.agent_messages
  for delete using ((select auth.uid()) = user_id);

-- ============================================================================
-- Migration: Dynamic Island visibility toggle (user_settings)
-- ============================================================================
alter table public.user_settings
  add column if not exists dynamic_island_enabled boolean not null default true;
