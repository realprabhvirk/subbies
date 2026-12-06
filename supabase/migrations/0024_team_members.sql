-- 0024: team members (upgrade Phase 5)
--
-- Additive and backward compatible: the code deployed before Phase 5 keeps
-- working once this is applied. Every existing company gets an `owner`
-- membership row (backfill, plus a trigger for new companies), owners pass
-- every new role check, and companies.user_id stays the owner column.
--
-- 1. company_members (owner | manager | member), one company per user.
-- 2. company_invites: hashed single-use tokens, 7-day expiry, one open
--    invite per company per email.
-- 3. company_activity: member_invited, member_joined, member_removed,
--    role_changed, invite_revoked (with the acting user).
-- 4. subbies_caller_company() resolves through company_members;
--    subbies_caller_role() and subbies_caller_is_manager() are new.
-- 5. Every RLS and Storage policy that used companies.user_id = auth.uid()
--    now uses membership. Writes that need a role use
--    subbies_caller_is_manager(): companies update, contractor delete,
--    document types, projects, project contractors. Members can still change
--    a contractor's status (document review) but not its details (trigger).
-- 6. Owner/manager checks in the ten RPCs that change setup.
-- 7. Seats in subbies_plan_limit (starter 1, business 5, pro 20) and
--    subbies_assert_can_add (members + open, unexpired invites, under the
--    same advisory lock). `team` moves to Business.
-- 8. Invite and member RPCs.
--
-- Requires 0020-0023. Rollback: see docs/upgrade/MIGRATIONS.md.


-- 0. Prerequisites ----------------------------------------------------------------
do $$
begin
  if to_regclass('public.project_photos') is null then
    raise exception 'Migration 0023 (project location and photos) has not been applied to this database. Run 0023 first, then 0024.';
  end if;
end $$;


-- 1. Members ------------------------------------------------------------------------
create table if not exists public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'member')),
  invited_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint company_members_company_user_uniq unique (company_id, user_id),
  -- One company per user in this phase.
  constraint company_members_user_uniq unique (user_id)
);
create unique index if not exists company_members_one_owner
  on public.company_members (company_id) where role = 'owner';
alter table public.company_members enable row level security;

-- Backfill: one owner row per existing company.
insert into public.company_members (company_id, user_id, role)
select c.id, c.user_id, 'owner'
  from public.companies c
 order by c.created_at nulls first, c.id
on conflict do nothing;

-- New companies get their owner row in the same statement. A user who is
-- already a member of a company can't create another one.
create or replace function public.subbies_companies_add_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.company_members m where m.user_id = new.user_id) then
    raise exception 'SUBBIES_ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  insert into public.company_members (company_id, user_id, role)
  values (new.id, new.user_id, 'owner');
  return new;
end;
$$;

drop trigger if exists companies_add_owner on public.companies;
create trigger companies_add_owner
  after insert on public.companies
  for each row
  execute function public.subbies_companies_add_owner();

-- The owner column is fixed from the API (owner transfer is a later phase).
revoke update on table public.companies from authenticated;
grant update (name, address, phone) on table public.companies to authenticated;


-- 2. Invites ------------------------------------------------------------------------
create table if not exists public.company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 320),
  role text not null check (role in ('manager', 'member')),
  -- sha256 hex of the emailed token. The raw token is never stored.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid null references auth.users(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz null,
  accepted_by uuid null references auth.users(id) on delete set null,
  revoked_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint company_invites_closed_once check (accepted_at is null or revoked_at is null)
);
create unique index if not exists company_invites_one_open
  on public.company_invites (company_id, email) where accepted_at is null and revoked_at is null;
alter table public.company_invites enable row level security;


-- 3. Company activity ------------------------------------------------------------
create table if not exists public.company_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  event_type text not null check (event_type in ('member_invited', 'member_joined', 'member_removed', 'role_changed', 'invite_revoked')),
  description text not null check (char_length(description) <= 500),
  actor_user_id uuid null references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists company_activity_company_idx on public.company_activity (company_id, created_at desc);
alter table public.company_activity enable row level security;


-- 4. Caller helpers ------------------------------------------------------------------
-- The caller's company, through membership. Falls back to companies.user_id
-- only for an owner row that's somehow missing, so an owner is never locked
-- out of their own company.
create or replace function public.subbies_caller_company()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.company_id from public.company_members m where m.user_id = auth.uid()),
    (select c.id from public.companies c where c.user_id = auth.uid() order by c.created_at nulls first, c.id limit 1)
  );
$$;

create or replace function public.subbies_caller_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.role from public.company_members m where m.user_id = auth.uid()),
    (select 'owner' from public.companies c where c.user_id = auth.uid() limit 1)
  );
$$;

create or replace function public.subbies_caller_is_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.subbies_caller_role() in ('owner', 'manager'), false);
$$;


-- 5. Policies ------------------------------------------------------------------------
-- (select fn()) is evaluated once per statement, not once per row.

-- companies
drop policy if exists "Users can view their own company" on public.companies;
drop policy if exists "Users can update their own company" on public.companies;
drop policy if exists "Members can view their company" on public.companies;
drop policy if exists "Managers can update their company" on public.companies;
create policy "Members can view their company" on public.companies
  for select to authenticated
  using (id = (select public.subbies_caller_company()));
create policy "Managers can update their company" on public.companies
  for update to authenticated
  using (id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (id = (select public.subbies_caller_company()));
-- "Users can insert their own company" (auth.uid() = user_id) is unchanged.

-- subscriptions (read only; billing itself is owner-only in the app)
drop policy if exists "own company subscription read" on public.subscriptions;
create policy "own company subscription read" on public.subscriptions
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));

-- contractors
drop policy if exists "own company contractors select" on public.contractors;
drop policy if exists "own company contractors update" on public.contractors;
drop policy if exists "own company contractors delete" on public.contractors;
create policy "own company contractors select" on public.contractors
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
create policy "own company contractors update" on public.contractors
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company contractors delete" on public.contractors
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

-- Members may change a contractor's status (review) but not its details.
create or replace function public.subbies_contractors_member_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null
     and not public.subbies_caller_is_manager()
     and (new.business_name, new.contact_name, new.email, new.phone, new.trade, new.abn)
         is distinct from (old.business_name, old.contact_name, old.email, old.phone, old.trade, old.abn) then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists contractors_member_guard on public.contractors;
create trigger contractors_member_guard
  before update on public.contractors
  for each row
  execute function public.subbies_contractors_member_guard();

-- contractor_documents (reviewing is a member right)
drop policy if exists "own company contractor_documents" on public.contractor_documents;
create policy "own company contractor_documents" on public.contractor_documents
  for all to authenticated
  using (contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())))
  with check (contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())));

-- contractor_document_files
drop policy if exists "own company contractor_document_files" on public.contractor_document_files;
create policy "own company contractor_document_files" on public.contractor_document_files
  for all to authenticated
  using (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())))
  with check (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())));

-- contractor_tokens
drop policy if exists "own company contractor_tokens select" on public.contractor_tokens;
create policy "own company contractor_tokens select" on public.contractor_tokens
  for select to authenticated
  using (contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())));

-- contractor_notes (delete: the author, or an owner or manager)
drop policy if exists "own company contractor_notes read" on public.contractor_notes;
drop policy if exists "own company contractor_notes insert" on public.contractor_notes;
drop policy if exists "own company contractor_notes delete" on public.contractor_notes;
create policy "own company contractor_notes read" on public.contractor_notes
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
create policy "own company contractor_notes insert" on public.contractor_notes
  for insert to authenticated
  with check (
    company_id = (select public.subbies_caller_company())
    and author_id = (select auth.uid())
    and contractor_id in (select c.id from public.contractors c where c.company_id = contractor_notes.company_id)
  );
create policy "own company contractor_notes delete" on public.contractor_notes
  for delete to authenticated
  using (
    company_id = (select public.subbies_caller_company())
    and (author_id = (select auth.uid()) or (select public.subbies_caller_is_manager()))
  );

-- document_types (changing them is owner or manager)
drop policy if exists "own company document_types select" on public.document_types;
drop policy if exists "own company document_types update" on public.document_types;
drop policy if exists "own company document_types delete" on public.document_types;
create policy "own company document_types select" on public.document_types
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
create policy "own company document_types update" on public.document_types
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company document_types delete" on public.document_types
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

-- notifications (company-wide feed)
drop policy if exists "own company notifications read" on public.notifications;
drop policy if exists "own company notifications update" on public.notifications;
create policy "own company notifications read" on public.notifications
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
create policy "own company notifications update" on public.notifications
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()))
  with check (company_id = (select public.subbies_caller_company()));

-- projects (changing them is owner or manager)
drop policy if exists "own company projects select" on public.projects;
drop policy if exists "own company projects update" on public.projects;
drop policy if exists "own company projects delete" on public.projects;
create policy "own company projects select" on public.projects
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
create policy "own company projects update" on public.projects
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company projects delete" on public.projects
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

-- project_contractors
drop policy if exists "own company project_contractors select" on public.project_contractors;
drop policy if exists "own company project_contractors update" on public.project_contractors;
drop policy if exists "own company project_contractors delete" on public.project_contractors;
create policy "own company project_contractors select" on public.project_contractors
  for select to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company())));
create policy "own company project_contractors update" on public.project_contractors
  for update to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager()))
  with check (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company())));
create policy "own company project_contractors delete" on public.project_contractors
  for delete to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager()));

-- read-only project tables
drop policy if exists "own company project_requirements select" on public.project_requirements;
create policy "own company project_requirements select" on public.project_requirements
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
drop policy if exists "own company project_activity select" on public.project_activity;
create policy "own company project_activity select" on public.project_activity
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
drop policy if exists "own company project_photos select" on public.project_photos;
create policy "own company project_photos select" on public.project_photos
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));

-- team tables: everyone sees the team; invites and the team log are for owners and managers
drop policy if exists "own company members select" on public.company_members;
create policy "own company members select" on public.company_members
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));
drop policy if exists "managers company_invites select" on public.company_invites;
create policy "managers company_invites select" on public.company_invites
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));
drop policy if exists "managers company_activity select" on public.company_activity;
create policy "managers company_activity select" on public.company_activity
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

-- Storage: the first folder must be the caller's company.
drop policy if exists "project photos own company read" on storage.objects;
create policy "project photos own company read" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-photos' and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text);
drop policy if exists "project photos own company insert" on storage.objects;
create policy "project photos own company insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-photos' and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text);
drop policy if exists "project photos own company delete" on storage.objects;
create policy "project photos own company delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-photos' and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text);


-- 6. Role checks in setup RPCs --------------------------------------------------
-- create_document_type: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.create_document_type(p_name text, p_default_duration_months integer, p_reminder_days integer[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  new_id uuid;
  days integer[] := coalesce(p_reminder_days, '{}'::integer[]);
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;

  p_name := btrim(coalesce(p_name, ''));
  if char_length(p_name) not between 1 and 80
     or p_default_duration_months is null
     or p_default_duration_months not between 1 and 120
     or coalesce(array_length(days, 1), 0) > 10
     or exists (select 1 from unnest(days) d where d is null or d < 1 or d > 3650) then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;

  perform public.subbies_assert_can_add(company, 'document_types');

  insert into public.document_types (company_id, name, default_duration_months, reminder_days)
  values (company, p_name, p_default_duration_months, days)
  returning id into new_id;
  return new_id;
end;
$$;

-- create_project: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.create_project(p_name text, p_address text, p_status text, p_start_date date, p_end_date date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  new_id uuid;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;

  p_name := btrim(coalesce(p_name, ''));
  p_address := nullif(btrim(coalesce(p_address, '')), '');
  if char_length(p_name) not between 1 and 120
     or char_length(coalesce(p_address, '')) > 250
     or coalesce(p_status, '') not in ('active', 'on_hold', 'completed')
     or (p_start_date is not null and p_end_date is not null and p_end_date < p_start_date) then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;

  perform public.subbies_assert_can_add(company, 'projects');

  insert into public.projects (company_id, name, address, status, start_date, end_date)
  values (company, p_name, p_address, p_status, p_start_date, p_end_date)
  returning id into new_id;
  return new_id;
end;
$$;

-- assign_project_contractor: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.assign_project_contractor(p_project_id uuid, p_contractor_id uuid, p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  new_id uuid;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.projects p where p.id = p_project_id and p.company_id = company)
     or not exists (
       select 1 from public.contractors c
        where c.id = p_contractor_id and c.company_id = company and c.archived_at is null
     ) then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;

  p_role := nullif(btrim(coalesce(p_role, '')), '');
  if char_length(coalesce(p_role, '')) > 120 then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;

  insert into public.project_contractors (project_id, contractor_id, role_on_project)
  values (p_project_id, p_contractor_id, p_role)
  returning id into new_id;
  return new_id;
end;
$$;

-- add_project_requirement: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.add_project_requirement(p_project_id uuid, p_document_type_id uuid, p_is_mandatory boolean, p_min_days_valid integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  type_name text;
  new_id uuid;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_feature(company, 'requirements') then
    raise exception 'SUBBIES_FEATURE_NOT_IN_PLAN' using errcode = 'P0001';
  end if;
  if p_min_days_valid is not null and p_min_days_valid not between 0 and 3650 then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.projects p where p.id = p_project_id and p.company_id = company) then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  select dt.name into type_name from public.document_types dt
   where dt.id = p_document_type_id and dt.company_id = company;
  if type_name is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;

  begin
    insert into public.project_requirements (company_id, project_id, document_type_id, is_mandatory, min_days_valid, created_by)
    values (company, p_project_id, p_document_type_id, coalesce(p_is_mandatory, true), p_min_days_valid, auth.uid())
    returning id into new_id;
  exception when unique_violation then
    raise exception 'SUBBIES_ALREADY_REQUIRED' using errcode = 'P0001';
  end;

  perform public.subbies_insert_project_activity(
    company, p_project_id, 'requirement_added',
    'Added requirement: ' || type_name || case when coalesce(p_is_mandatory, true) then ' (mandatory)' else ' (optional)' end,
    auth.uid(), null, null,
    jsonb_build_object('document_type_id', p_document_type_id, 'requirement_id', new_id));
  return new_id;
end;
$$;

-- update_project_requirement: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.update_project_requirement(p_requirement_id uuid, p_is_mandatory boolean, p_min_days_valid integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_feature(company, 'requirements') then
    raise exception 'SUBBIES_FEATURE_NOT_IN_PLAN' using errcode = 'P0001';
  end if;
  if p_is_mandatory is null or (p_min_days_valid is not null and p_min_days_valid not between 0 and 3650) then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  update public.project_requirements r
     set is_mandatory = p_is_mandatory, min_days_valid = p_min_days_valid
   where r.id = p_requirement_id and r.company_id = company;
  if not found then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
end;
$$;

-- remove_project_requirement: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.remove_project_requirement(p_requirement_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  gone record;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  delete from public.project_requirements r
   where r.id = p_requirement_id and r.company_id = company
  returning r.project_id, r.document_type_id into gone;
  if gone.project_id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.subbies_insert_project_activity(
    company, gone.project_id, 'requirement_removed',
    'Removed requirement: ' || coalesce((select dt.name from public.document_types dt where dt.id = gone.document_type_id), 'document type'),
    auth.uid(), null, null,
    jsonb_build_object('document_type_id', gone.document_type_id));
end;
$$;

-- set_project_location: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.set_project_location(p_project_id uuid, p_address text, p_latitude numeric, p_longitude numeric, p_place_id text, p_is_manual boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  had_location boolean;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;
  p_address := nullif(btrim(coalesce(p_address, '')), '');
  p_place_id := nullif(btrim(coalesce(p_place_id, '')), '');
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90 or p_longitude not between -180 and 180
     or char_length(coalesce(p_address, '')) > 300 or char_length(coalesce(p_place_id, '')) > 300 then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;

  select p.latitude is not null into had_location
    from public.projects p where p.id = p_project_id and p.company_id = company;
  if not found then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;

  update public.projects
     set location_address = p_address,
         latitude = round(p_latitude, 6),
         longitude = round(p_longitude, 6),
         location_place_id = p_place_id,
         location_is_manual = coalesce(p_is_manual, false)
   where id = p_project_id and company_id = company;

  perform public.subbies_insert_project_activity(
    company, p_project_id, 'location_changed',
    case when had_location then 'Moved the map location' else 'Added a map location' end
      || coalesce(' to ' || p_address, ''),
    auth.uid(), null, null,
    jsonb_build_object('manual', coalesce(p_is_manual, false)));
end;
$$;

-- clear_project_location: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.clear_project_location(p_project_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  update public.projects
     set location_address = null, latitude = null, longitude = null,
         location_place_id = null, location_is_manual = false
   where id = p_project_id and company_id = company;
  if not found then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.subbies_insert_project_activity(
    company, p_project_id, 'location_changed', 'Removed the map location', auth.uid(), null, null, '{}'::jsonb);
end;
$$;

-- archive_contractor: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.archive_contractor(p_contractor_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  stamped timestamptz;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;

  update public.contractors c
     set archived_at = coalesce(c.archived_at, now())
   where c.id = p_contractor_id
     and c.company_id = company
  returning c.archived_at into stamped;

  if stamped is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  return stamped;
end;
$$;

-- restore_contractor: owner or manager only (body otherwise unchanged from its last migration).
CREATE OR REPLACE FUNCTION public.restore_contractor(p_contractor_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  company uuid := public.subbies_caller_company();
  was_archived timestamptz;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;

  select c.archived_at into was_archived
    from public.contractors c
   where c.id = p_contractor_id and c.company_id = company;
  if not found then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  if was_archived is null then
    return; -- already live
  end if;

  -- Counts live contractors only, so the one being restored isn't counted yet.
  perform public.subbies_assert_can_add(company, 'contractors');

  update public.contractors c
     set archived_at = null
   where c.id = p_contractor_id and c.company_id = company;
end;
$$;


-- 7. Seats ---------------------------------------------------------------------------------
-- A plan's limit for one resource. NULL = unlimited, 0 = not included.
-- An unknown plan (or no plan) gets 0.
create or replace function public.subbies_plan_limit(p_plan text, p_resource text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  found_limit integer;
begin
  select l.lim into found_limit
    from (values
      -- PLAN_LIMITS_BEGIN (must match lib/billing/plans.ts)
      ('starter',  'contractors',    5),
      ('starter',  'document_types', 7),
      ('starter',  'projects',       1),
      ('starter',  'seats',          1),
      ('business', 'contractors',    25),
      ('business', 'document_types', 15),
      ('business', 'projects',       10),
      ('business', 'seats',          5),
      ('pro',      'contractors',    null::integer),
      ('pro',      'document_types', null::integer),
      ('pro',      'projects',       null::integer),
      ('pro',      'seats',          20)
      -- PLAN_LIMITS_END
    ) as l(plan, resource, lim)
   where l.plan = p_plan and l.resource = p_resource;
  if not found then
    return 0;
  end if;
  return found_limit;
end;
$$;

-- Same as 0021, plus seats: members plus open, unexpired invites. Must match
-- countResource in lib/billing/entitlements.ts and seatUsage in lib/team.
create or replace function public.subbies_assert_can_add(p_company_id uuid, p_resource text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_name text;
  lim integer;
  used integer;
begin
  perform pg_advisory_xact_lock(hashtext('subbies-limit:' || p_company_id::text));

  if not public.subbies_company_has_access(p_company_id) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;

  select s.plan into plan_name from public.subscriptions s where s.company_id = p_company_id;
  lim := public.subbies_plan_limit(plan_name, p_resource);
  if lim is null then
    return;
  end if;

  if p_resource = 'contractors' then
    select count(*) into used from public.contractors
     where company_id = p_company_id and archived_at is null;
  elsif p_resource = 'document_types' then
    select count(*) into used from public.document_types where company_id = p_company_id;
  elsif p_resource = 'projects' then
    select count(*) into used from public.projects
     where company_id = p_company_id and status <> 'completed';
  elsif p_resource = 'seats' then
    select (select count(*) from public.company_members m where m.company_id = p_company_id)
         + (select count(*) from public.company_invites i
             where i.company_id = p_company_id and i.accepted_at is null
               and i.revoked_at is null and i.expires_at > now())
      into used;
  else
    raise exception 'unknown resource %', p_resource;
  end if;

  if used >= lim then
    raise exception 'SUBBIES_LIMIT_REACHED' using errcode = 'P0001';
  end if;
end;
$$;

-- Same as 0022 with `team` on Business.
create or replace function public.subbies_plan_has_feature(p_plan text, p_feature text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  min_plan text;
  plan_rank integer;
  need_rank integer;
begin
  select f.min_plan into min_plan
    from (values
      -- PLAN_FEATURES_BEGIN (must match FEATURE_MIN_PLAN in lib/billing/plans.ts)
      ('projectCompliance', 'starter'),
      ('map',               'starter'),
      ('photos',            'starter'),
      ('requirements',      'business'),
      ('documentRegister',  'business'),
      ('activityView',      'business'),
      ('pdfExport',         'business'),
      ('team',              'business'),
      ('analytics',         'pro'),
      ('bulkTools',         'pro'),
      ('auditExports',      'pro'),
      ('prioritySupport',   'pro')
      -- PLAN_FEATURES_END
    ) as f(feature, min_plan)
   where f.feature = p_feature;
  if not found then
    return false;
  end if;
  plan_rank := case p_plan when 'starter' then 1 when 'business' then 2 when 'pro' then 3 else 0 end;
  need_rank := case min_plan when 'starter' then 1 when 'business' then 2 when 'pro' then 3 else 99 end;
  return plan_rank >= need_rank;
end;
$$;


-- 8. Team RPCs -------------------------------------------------------------------------------
create or replace function public.subbies_record_company_activity(
  p_company_id uuid, p_event_type text, p_description text, p_metadata jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.company_activity (company_id, event_type, description, actor_user_id, metadata)
  values (p_company_id, p_event_type, left(p_description, 500), auth.uid(), coalesce(p_metadata, '{}'::jsonb));
$$;

-- Owner or manager invites by email. The app makes the token and passes only
-- its sha256 hex. Counts against seats under the per-company lock, so
-- parallel invites can't overshoot.
create or replace function public.create_company_invite(p_email text, p_role text, p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  v_email text := lower(btrim(coalesce(p_email, '')));
  new_id uuid;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 320
     or p_role not in ('manager', 'member')
     or coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.company_members m join auth.users u on u.id = m.user_id
     where m.company_id = company and lower(u.email) = v_email
  ) then
    raise exception 'SUBBIES_ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  -- Takes the per-company lock and checks access and seats.
  perform public.subbies_assert_can_add(company, 'seats');

  if exists (
    select 1 from public.company_invites i
     where i.company_id = company and i.email = v_email
       and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
  ) then
    raise exception 'SUBBIES_INVITE_EXISTS' using errcode = 'P0001';
  end if;
  -- An expired invite to the same address is closed so a fresh one can go out.
  update public.company_invites
     set revoked_at = now()
   where company_id = company and email = v_email
     and accepted_at is null and revoked_at is null and expires_at <= now();

  insert into public.company_invites (company_id, email, role, token_hash, invited_by)
  values (company, v_email, p_role, p_token_hash, auth.uid())
  returning id into new_id;

  perform public.subbies_record_company_activity(company, 'member_invited',
    'Invited ' || v_email || ' as ' || p_role, jsonb_build_object('invite_id', new_id, 'role', p_role));
  return new_id;
end;
$$;

-- New token and a fresh 7 days for an open invite. Returns the address and
-- role for the email. An expired invite is re-checked against seats.
create or replace function public.resend_company_invite(p_invite_id uuid, p_token_hash text)
returns table (email text, role text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  company uuid := public.subbies_caller_company();
  inv record;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if coalesce(p_token_hash, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  select i.id, i.email, i.role, i.expires_at into inv
    from public.company_invites i
   where i.id = p_invite_id and i.company_id = company
     and i.accepted_at is null and i.revoked_at is null
     for update;
  if inv.id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  if inv.expires_at <= now() then
    perform public.subbies_assert_can_add(company, 'seats');
  end if;
  update public.company_invites
     set token_hash = p_token_hash, expires_at = now() + interval '7 days'
   where id = inv.id;
  return query select inv.email::text, inv.role::text;
end;
$$;

create or replace function public.revoke_company_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  v_email text;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  update public.company_invites
     set revoked_at = now()
   where id = p_invite_id and company_id = company and accepted_at is null and revoked_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.subbies_record_company_activity(company, 'invite_revoked',
    'Cancelled the invite to ' || v_email, jsonb_build_object('invite_id', p_invite_id));
end;
$$;

-- The signed-in user accepts with the raw token from the email. Single use,
-- unexpired, unrevoked, and only for the confirmed address it was sent to.
-- Re-opening an invite already accepted by the same user is a no-op.
create or replace function public.accept_company_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  inv record;
  me record;
begin
  if uid is null then
    raise exception 'SUBBIES_NO_SESSION' using errcode = 'P0001';
  end if;
  select i.* into inv
    from public.company_invites i
   where i.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
     for update;
  if inv.id is null then
    raise exception 'SUBBIES_INVITE_INVALID' using errcode = 'P0001';
  end if;
  if inv.accepted_at is not null then
    if inv.accepted_by = uid and exists (
      select 1 from public.company_members m where m.user_id = uid and m.company_id = inv.company_id
    ) then
      return inv.company_id;
    end if;
    raise exception 'SUBBIES_INVITE_USED' using errcode = 'P0001';
  end if;
  if inv.revoked_at is not null then
    raise exception 'SUBBIES_INVITE_REVOKED' using errcode = 'P0001';
  end if;
  if inv.expires_at <= now() then
    raise exception 'SUBBIES_INVITE_EXPIRED' using errcode = 'P0001';
  end if;

  select u.email, u.email_confirmed_at into me from auth.users u where u.id = uid;
  if lower(btrim(coalesce(me.email, ''))) <> inv.email then
    raise exception 'SUBBIES_INVITE_EMAIL_MISMATCH' using errcode = 'P0001';
  end if;
  if me.email_confirmed_at is null then
    raise exception 'SUBBIES_EMAIL_UNCONFIRMED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.company_members m where m.user_id = uid)
     or exists (select 1 from public.companies c where c.user_id = uid) then
    raise exception 'SUBBIES_ALREADY_MEMBER' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(inv.company_id) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;

  -- Same lock as the seat count. The invite already holds the seat.
  perform pg_advisory_xact_lock(hashtext('subbies-limit:' || inv.company_id::text));
  insert into public.company_members (company_id, user_id, role, invited_by)
  values (inv.company_id, uid, inv.role, inv.invited_by);
  update public.company_invites set accepted_at = now(), accepted_by = uid where id = inv.id;

  perform public.subbies_record_company_activity(inv.company_id, 'member_joined',
    inv.email || ' joined as ' || inv.role, jsonb_build_object('invite_id', inv.id, 'role', inv.role));
  return inv.company_id;
end;
$$;

-- Owner or manager removes anyone but the owner. Access ends at once: every
-- policy and RPC resolves the company through this row.
create or replace function public.remove_company_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  target record;
  v_email text;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  select m.id, m.user_id, m.role into target
    from public.company_members m
   where m.id = p_member_id and m.company_id = company
     for update;
  if target.id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  if target.role = 'owner' then
    raise exception 'SUBBIES_CANNOT_CHANGE_OWNER' using errcode = 'P0001';
  end if;
  select u.email into v_email from auth.users u where u.id = target.user_id;
  delete from public.company_members where id = target.id;
  perform public.subbies_record_company_activity(company, 'member_removed',
    'Removed ' || coalesce(v_email, 'a team member'), jsonb_build_object('user_id', target.user_id));
end;
$$;

create or replace function public.change_member_role(p_member_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  target record;
  v_email text;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  if p_role not in ('manager', 'member') then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  select m.id, m.user_id, m.role into target
    from public.company_members m
   where m.id = p_member_id and m.company_id = company
     for update;
  if target.id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  if target.role = 'owner' then
    raise exception 'SUBBIES_CANNOT_CHANGE_OWNER' using errcode = 'P0001';
  end if;
  if target.role = p_role then
    return;
  end if;
  update public.company_members set role = p_role where id = target.id;
  select u.email into v_email from auth.users u where u.id = target.user_id;
  perform public.subbies_record_company_activity(company, 'role_changed',
    coalesce(v_email, 'A team member') || ' is now a ' || p_role,
    jsonb_build_object('user_id', target.user_id, 'from', target.role, 'to', p_role));
end;
$$;

-- The team list with emails, for the team page (owner or manager).
create or replace function public.list_company_members()
returns table (member_id uuid, user_id uuid, email text, role text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_caller_is_manager() then
    raise exception 'SUBBIES_FORBIDDEN' using errcode = 'P0001';
  end if;
  return query
    select m.id, m.user_id, u.email::text, m.role, m.created_at
      from public.company_members m
      left join auth.users u on u.id = m.user_id
     where m.company_id = company
     order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, m.created_at;
end;
$$;


-- Grants ------------------------------------------------------------------------------------------
revoke insert, update, delete on table public.company_members from anon, authenticated;
revoke insert, update, delete on table public.company_invites from anon, authenticated;
revoke insert, update, delete on table public.company_activity from anon, authenticated;
revoke select on table public.company_members from anon;
revoke select on table public.company_invites from anon;
revoke select on table public.company_activity from anon;
grant select on table public.company_members to authenticated;
grant select on table public.company_invites to authenticated;
grant select on table public.company_activity to authenticated;

-- Policies call these as the signed-in user, so they need EXECUTE. Each only
-- describes the caller's own membership.
revoke all on function public.subbies_caller_company() from public, anon;
revoke all on function public.subbies_caller_role() from public, anon;
revoke all on function public.subbies_caller_is_manager() from public, anon;
grant execute on function public.subbies_caller_company() to authenticated;
grant execute on function public.subbies_caller_role() to authenticated;
grant execute on function public.subbies_caller_is_manager() to authenticated;

revoke all on function public.subbies_companies_add_owner() from public, anon, authenticated;
revoke all on function public.subbies_contractors_member_guard() from public, anon, authenticated;
revoke all on function public.subbies_record_company_activity(uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.subbies_plan_limit(text, text) from public, anon, authenticated;
revoke all on function public.subbies_assert_can_add(uuid, text) from public, anon, authenticated;
revoke all on function public.subbies_plan_has_feature(text, text) from public, anon, authenticated;

revoke all on function public.create_company_invite(text, text, text) from public, anon;
revoke all on function public.resend_company_invite(uuid, text) from public, anon;
revoke all on function public.revoke_company_invite(uuid) from public, anon;
revoke all on function public.accept_company_invite(text) from public, anon;
revoke all on function public.remove_company_member(uuid) from public, anon;
revoke all on function public.change_member_role(uuid, text) from public, anon;
revoke all on function public.list_company_members() from public, anon;
grant execute on function public.create_company_invite(text, text, text) to authenticated;
grant execute on function public.resend_company_invite(uuid, text) to authenticated;
grant execute on function public.revoke_company_invite(uuid) to authenticated;
grant execute on function public.accept_company_invite(text) to authenticated;
grant execute on function public.remove_company_member(uuid) to authenticated;
grant execute on function public.change_member_role(uuid, text) to authenticated;
grant execute on function public.list_company_members() to authenticated;
