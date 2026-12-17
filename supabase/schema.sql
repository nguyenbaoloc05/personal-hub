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
  active_pomodoro jsonb,
  ai_prompt_draft jsonb not null default '{"context":"","request":"","updatedAt":0}'::jsonb,
  ai_tools_initialized boolean not null default false,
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
-- Migration: Custom Avatar URL per user profile
-- ============================================================================

alter table public.profiles
  add column if not exists avatar_url text;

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
