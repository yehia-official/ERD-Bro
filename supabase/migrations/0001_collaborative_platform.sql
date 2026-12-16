-- ERD Craft collaborative platform foundation.
-- Apply with the Supabase CLI or the SQL editor before enabling the new app.

create extension if not exists pgcrypto;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  email text not null check (char_length(email) <= 254),
  role text not null check (role in ('editor', 'viewer')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists project_invitations_pending_idx
  on public.project_invitations(project_id, lower(email))
  where accepted_at is null;

create table if not exists public.collaboration_documents (
  project_id uuid primary key references public.projects(id) on delete cascade,
  document_state bytea not null default ''::bytea,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_user_created_idx
  on public.ai_usage_events(user_id, created_at desc);

-- Security-definer membership helpers avoid recursive RLS policies.
create or replace function public.is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project_id and pm.user_id = (select auth.uid())
  );
$$;

create or replace function public.project_role(p_project_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pm.role from public.project_members pm
  where pm.project_id = p_project_id and pm.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function public.add_project_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.project_members(project_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (project_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists projects_add_owner on public.projects;
create trigger projects_add_owner
after insert on public.projects
for each row execute function public.add_project_owner();

create or replace function public.consume_ai_quota(
  p_window_seconds integer default 60,
  p_max_requests integer default 8
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  recent_count integer;
begin
  if current_user_id is null then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text, 0));
  select count(*)::integer into recent_count
  from public.ai_usage_events
  where user_id = current_user_id
    and created_at > now() - make_interval(secs => greatest(1, least(p_window_seconds, 3600)));

  if recent_count >= greatest(1, least(p_max_requests, 100)) then
    return false;
  end if;

  insert into public.ai_usage_events(user_id) values (current_user_id);
  return true;
end;
$$;

create or replace function public.accept_project_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  current_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  invitation public.project_invitations%rowtype;
begin
  if current_user_id is null or current_email = '' then
    raise exception 'Authentication required';
  end if;

  select * into invitation
  from public.project_invitations
  where token_hash = p_token_hash
    and lower(email) = current_email
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found then
    return null;
  end if;

  insert into public.project_members(project_id, user_id, role)
  values (invitation.project_id, current_user_id, invitation.role)
  on conflict (project_id, user_id) do update set role = excluded.role;

  update public.project_invitations
  set accepted_at = now()
  where id = invitation.id;

  return invitation.project_id;
end;
$$;

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_invitations enable row level security;
alter table public.collaboration_documents enable row level security;
alter table public.ai_usage_events enable row level security;

create policy "members can read projects"
  on public.projects for select to authenticated
  using (public.is_project_member(id));

create policy "authenticated users can create projects"
  on public.projects for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "owners can update projects"
  on public.projects for update to authenticated
  using (public.project_role(id) = 'owner')
  with check (public.project_role(id) = 'owner');

create policy "owners can delete projects"
  on public.projects for delete to authenticated
  using (public.project_role(id) = 'owner');

create policy "members can read project members"
  on public.project_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_project_member(project_id));

create policy "owners can add project members"
  on public.project_members for insert to authenticated
  with check (public.project_role(project_id) = 'owner');

create policy "owners can change project members"
  on public.project_members for update to authenticated
  using (public.project_role(project_id) = 'owner')
  with check (public.project_role(project_id) = 'owner');

create policy "owners can remove project members"
  on public.project_members for delete to authenticated
  using (public.project_role(project_id) = 'owner');

create policy "owners can manage invitations"
  on public.project_invitations for all to authenticated
  using (public.project_role(project_id) = 'owner')
  with check (public.project_role(project_id) = 'owner');

create policy "members can read collaboration metadata"
  on public.collaboration_documents for select to authenticated
  using (public.is_project_member(project_id));

-- The websocket process gets a dedicated PostgreSQL login with access only to
-- the Yjs binary-state table. Do not connect it as the postgres owner.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'erdcraft_collab') then
    create role erdcraft_collab login noinherit nobypassrls;
  end if;
end
$$;

grant connect on database postgres to erdcraft_collab;
grant usage on schema public to erdcraft_collab;
grant select, insert, update on public.collaboration_documents to erdcraft_collab;

create policy "collaboration process can manage binary state"
  on public.collaboration_documents for all to erdcraft_collab
  using (true) with check (true);

revoke all on function public.add_project_owner() from public, anon, authenticated;
revoke all on public.ai_usage_events from anon, authenticated;
revoke all on function public.consume_ai_quota(integer, integer) from public, anon;
grant execute on function public.consume_ai_quota(integer, integer) to authenticated;
revoke all on function public.accept_project_invitation(text) from public, anon;
grant execute on function public.accept_project_invitation(text) to authenticated;
revoke all on function public.is_project_member(uuid) from public, anon;
grant execute on function public.is_project_member(uuid) to authenticated;
revoke all on function public.project_role(uuid) from public, anon;
grant execute on function public.project_role(uuid) to authenticated;

