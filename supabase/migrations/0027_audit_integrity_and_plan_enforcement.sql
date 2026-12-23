-- Subbies: audit-trail integrity, document integrity, plan enforcement (December 2026)
-- ===========================================================================
-- Fixes from the December deep audit. Run AFTER 0026, and AFTER the matching
-- app code is live: the old code calls three functions this revokes and
-- uploads jobsite photos through a Storage policy this drops.
--
-- 1. Audit log: signed-in users can no longer call record_project_activity,
--    record_contractor_activity or sync_project_statuses. Any member could
--    write any event with any wording, or flood the log. The app now records
--    activity server-side with the service role, from the real action, with
--    the real actor.
-- 2. Documents: a signed-in user can only INSERT a plain "requested" row (a
--    document type of their own company, no file, expiry, review or consent
--    stamps), and can only UPDATE through the real review moves
--    (uploaded -> approved/rejected, requested <-> revoked, back to requested
--    once its files are gone). File rows (contractor_document_files) can no
--    longer be inserted or repointed by signed-in users at all: only the
--    contractor upload flow (service role) writes them.
-- 3. Seats after a downgrade: the owner always keeps access. Other members
--    beyond the plan's seat limit (managers first, then earliest to join)
--    resolve to no company until a seat frees up or the plan goes back up.
--    Nothing is deleted. Accepting an invite now also checks free seats.
-- 4. Plan gating in the database: project activity is readable on plans with
--    activityView only (Business and up). Writes to company data need live
--    access (trialing, active or past_due), so a lapsed company can't approve,
--    reject or edit through the API. Reads are unchanged, so a lapsed owner
--    still sees their data, can pay, export and delete their account.
-- 5. Jobsite photos: signed-in users can no longer upload straight into the
--    project-photos bucket. The server uploads after decoding and re-encoding
--    (EXIF/GPS stripped), so nothing raw can be registered.
-- 6. Trial ledger: Gmail addresses are also stored in their canonical form
--    (dots and +tags removed, googlemail.com -> gmail.com).
--
-- Idempotent. One transaction. Rollback: supabase/rollbacks/0027_audit_integrity_and_plan_enforcement_down.sql
-- Tests: supabase/tests/0027_audit_integrity_and_plan_enforcement.sql
-- ===========================================================================
begin;

-- 1. Audit log ---------------------------------------------------------------------
revoke all on function public.record_project_activity(uuid, text, text, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.record_contractor_activity(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.sync_project_statuses(jsonb) from public, anon, authenticated;


-- 3. Seats -----------------------------------------------------------------------------
-- Does this member currently hold a seat? The owner always does. Everyone
-- else ranks managers first, then by when they joined; the first
-- (seats - 1) keep their seat. An unknown or missing plan (a price that
-- doesn't map, or no subscription row yet) restricts nobody: lapsed access is
-- handled by the access check, and a billing misconfiguration must not lock
-- a whole team out.
create or replace function public.subbies_member_has_seat(p_company_id uuid, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me record;
  plan_name text;
  seats integer;
  ahead integer;
begin
  select m.id, m.role, m.created_at into me
    from public.company_members m
   where m.company_id = p_company_id and m.user_id = p_user_id;
  if me.id is null then
    return false;
  end if;
  if me.role = 'owner' then
    return true;
  end if;
  select s.plan into plan_name from public.subscriptions s where s.company_id = p_company_id;
  if plan_name is null or plan_name not in ('starter', 'business', 'pro') then
    return true;
  end if;
  seats := public.subbies_plan_limit(plan_name, 'seats');
  if seats is null then
    return true;
  end if;
  select count(*) into ahead
    from public.company_members o
   where o.company_id = p_company_id
     and o.role <> 'owner'
     and (case when o.role = 'manager' then 0 else 1 end, o.created_at, o.id)
       < (case when me.role = 'manager' then 0 else 1 end, me.created_at, me.id);
  return ahead < seats - 1;
end;
$$;

-- The caller's company, through a membership that holds a seat. A member
-- whose seat is paused gets NULL, which every policy and RPC already treats
-- as "no company".
create or replace function public.subbies_caller_company()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select m.company_id from public.company_members m
      where m.user_id = auth.uid()
        and public.subbies_member_has_seat(m.company_id, m.user_id)),
    (select c.id from public.companies c where c.user_id = auth.uid() order by c.created_at nulls first, c.id limit 1)
  );
$$;

-- What the dashboard shows a member who has no company: is it because their
-- seat is paused? Describes the caller's own membership only.
create or replace function public.my_team_seat()
returns table (company_id uuid, company_name text, role text, has_seat boolean, seat_limit integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id, c.name, m.role,
         public.subbies_member_has_seat(m.company_id, m.user_id),
         public.subbies_plan_limit(s.plan, 'seats')
    from public.company_members m
    join public.companies c on c.id = m.company_id
    left join public.subscriptions s on s.company_id = m.company_id
   where m.user_id = auth.uid();
$$;

-- The team list, now with whether each person holds a seat (owner or manager).
drop function if exists public.list_company_members();
create function public.list_company_members()
returns table (member_id uuid, user_id uuid, email text, role text, created_at timestamptz, has_seat boolean)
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
    select m.id, m.user_id, u.email::text, m.role, m.created_at,
           public.subbies_member_has_seat(company, m.user_id)
      from public.company_members m
      left join auth.users u on u.id = m.user_id
     where m.company_id = company
     order by case m.role when 'owner' then 0 when 'manager' then 1 else 2 end, m.created_at;
end;
$$;

-- Same as 0024, plus: joining needs a free seat on the CURRENT plan. An
-- invite sent before a downgrade no longer adds someone past the limit.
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
  plan_name text;
  seats integer;
  used integer;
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

  perform pg_advisory_xact_lock(hashtext('subbies-limit:' || inv.company_id::text));
  select s.plan into plan_name from public.subscriptions s where s.company_id = inv.company_id;
  if plan_name in ('starter', 'business', 'pro') then
    seats := public.subbies_plan_limit(plan_name, 'seats');
    select count(*) into used from public.company_members m where m.company_id = inv.company_id;
    if seats is not null and used >= seats then
      raise exception 'SUBBIES_LIMIT_REACHED' using errcode = 'P0001';
    end if;
  end if;

  insert into public.company_members (company_id, user_id, role, invited_by)
  values (inv.company_id, uid, inv.role, inv.invited_by);
  update public.company_invites set accepted_at = now(), accepted_by = uid where id = inv.id;

  perform public.subbies_record_company_activity(inv.company_id, 'member_joined',
    inv.email || ' joined as ' || inv.role, jsonb_build_object('invite_id', inv.id, 'role', inv.role));
  return inv.company_id;
end;
$$;


-- 4. Caller helpers for policies ---------------------------------------------------------
-- Policies run as the signed-in user, who can't call the company-id versions
-- (revoked in 0020/0022). These only ever describe the caller's own company.
create or replace function public.subbies_caller_has_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.subbies_company_has_access(public.subbies_caller_company()), false);
$$;

create or replace function public.subbies_caller_has_feature(p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.subbies_company_has_feature(public.subbies_caller_company(), p_feature), false);
$$;


-- 2. Document integrity --------------------------------------------------------------
-- SECURITY INVOKER on purpose: current_user is then the real writer.
-- Signed-in API calls run as `authenticated`; the contractor upload flow,
-- the daily job (service_role) and the SECURITY DEFINER RPCs such as
-- create_contractor (the function owner) are not checked here.
create or replace function public.subbies_contractor_documents_api_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  contractor_company uuid;
  type_company uuid;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status is distinct from 'requested'
       or new.file_url is not null
       or new.expiry_date is not null
       or new.rejection_reason is not null
       or new.archived_at is not null
       or new.agreed_at is not null
       or new.agreed_terms_version is not null
       or new.agreed_privacy_version is not null
       or new.last_owner_notified_at is not null then
      raise exception 'SUBBIES_FORBIDDEN: a new document request starts empty' using errcode = 'P0001';
    end if;
    select c.company_id into contractor_company from public.contractors c where c.id = new.contractor_id;
    select dt.company_id into type_company from public.document_types dt where dt.id = new.document_type_id;
    if contractor_company is null or type_company is distinct from contractor_company then
      raise exception 'SUBBIES_FORBIDDEN: document type is not this company''s' using errcode = 'P0001';
    end if;
    if new.replaces_document_id is not null and not exists (
      select 1 from public.contractor_documents r
       where r.id = new.replaces_document_id and r.contractor_id = new.contractor_id
    ) then
      raise exception 'SUBBIES_FORBIDDEN: can only replace this contractor''s own document' using errcode = 'P0001';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.contractor_id is distinct from old.contractor_id
     or new.document_type_id is distinct from old.document_type_id then
    raise exception 'SUBBIES_FORBIDDEN: a document can''t move' using errcode = 'P0001';
  end if;
  if new.file_url is distinct from old.file_url and new.file_url is not null then
    raise exception 'SUBBIES_FORBIDDEN: files come from the contractor upload' using errcode = 'P0001';
  end if;
  if new.replaces_document_id is distinct from old.replaces_document_id and new.replaces_document_id is not null then
    raise exception 'SUBBIES_FORBIDDEN: replacement links are set by the request flow' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'uploaded' and new.status in ('approved', 'rejected'))
    or (old.status = 'requested' and new.status = 'revoked')
    or (new.status = 'requested'
        and new.file_url is null
        and new.expiry_date is null
        and not exists (select 1 from public.contractor_document_files f where f.contractor_document_id = new.id))
  ) then
    raise exception 'SUBBIES_FORBIDDEN: that status change isn''t a review step' using errcode = 'P0001';
  end if;
  if new.status = 'approved' and old.status is distinct from 'approved' and new.expiry_date is null then
    raise exception 'SUBBIES_FORBIDDEN: approving needs an expiry date' using errcode = 'P0001';
  end if;
  if new.expiry_date is distinct from old.expiry_date and new.expiry_date is not null and new.status <> 'approved' then
    raise exception 'SUBBIES_FORBIDDEN: only an approved document has an expiry' using errcode = 'P0001';
  end if;
  if new.rejection_reason is distinct from old.rejection_reason and new.rejection_reason is not null
     and new.status <> 'rejected' then
    raise exception 'SUBBIES_FORBIDDEN: only a rejected document has a reason' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists contractor_documents_api_guard on public.contractor_documents;
create trigger contractor_documents_api_guard
  before insert or update on public.contractor_documents
  for each row
  execute function public.subbies_contractor_documents_api_guard();

-- File rows: written only by the contractor upload flow (service role).
-- Owners and managers can still DELETE them (deleting a document).
revoke insert, update on table public.contractor_document_files from anon, authenticated;


-- 4. Policies: live access for writes, plan for activity reads ----------------------------
-- companies
drop policy if exists "Managers can update their company" on public.companies;
create policy "Managers can update their company" on public.companies
  for update to authenticated
  using (id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()))
  with check (id = (select public.subbies_caller_company()));
-- The 0012 owner-only update policy ORs with the one above, so it gets the
-- same access rule (a lapsed owner could otherwise still write through it).
drop policy if exists "own company companies update" on public.companies;
create policy "own company companies update" on public.companies
  for update to authenticated
  using (user_id = auth.uid() and (select public.subbies_caller_has_access()))
  with check (user_id = auth.uid());

-- contractors
drop policy if exists "own company contractors update" on public.contractors;
drop policy if exists "own company contractors delete" on public.contractors;
create policy "own company contractors update" on public.contractors
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_has_access()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company contractors delete" on public.contractors
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()));

-- contractor_documents (select unchanged)
drop policy if exists "own company contractor_documents insert" on public.contractor_documents;
drop policy if exists "own company contractor_documents update" on public.contractor_documents;
drop policy if exists "managers contractor_documents delete" on public.contractor_documents;
create policy "own company contractor_documents insert" on public.contractor_documents
  for insert to authenticated
  with check (
    contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company()))
    and (select public.subbies_caller_has_access())
  );
create policy "own company contractor_documents update" on public.contractor_documents
  for update to authenticated
  using (
    contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company()))
    and (select public.subbies_caller_has_access())
  )
  with check (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ));
create policy "managers contractor_documents delete" on public.contractor_documents
  for delete to authenticated
  using (
    contractor_id in (select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company()))
    and (select public.subbies_caller_is_manager())
    and (select public.subbies_caller_has_access())
  );

-- contractor_document_files (insert/update no longer granted; delete needs access)
drop policy if exists "managers contractor_document_files delete" on public.contractor_document_files;
create policy "managers contractor_document_files delete" on public.contractor_document_files
  for delete to authenticated
  using (
    contractor_document_id in (
      select cd.id from public.contractor_documents cd
        join public.contractors c on c.id = cd.contractor_id
       where c.company_id = (select public.subbies_caller_company())
    )
    and (select public.subbies_caller_is_manager())
    and (select public.subbies_caller_has_access())
  );

-- contractor_notes
drop policy if exists "own company contractor_notes insert" on public.contractor_notes;
drop policy if exists "own company contractor_notes delete" on public.contractor_notes;
create policy "own company contractor_notes insert" on public.contractor_notes
  for insert to authenticated
  with check (
    company_id = (select public.subbies_caller_company())
    and author_id = (select auth.uid())
    and contractor_id in (select c.id from public.contractors c where c.company_id = contractor_notes.company_id)
    and (select public.subbies_caller_has_access())
  );
create policy "own company contractor_notes delete" on public.contractor_notes
  for delete to authenticated
  using (
    company_id = (select public.subbies_caller_company())
    and (author_id = (select auth.uid()) or (select public.subbies_caller_is_manager()))
    and (select public.subbies_caller_has_access())
  );

-- document_types
drop policy if exists "own company document_types update" on public.document_types;
drop policy if exists "own company document_types delete" on public.document_types;
create policy "own company document_types update" on public.document_types
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company document_types delete" on public.document_types
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()));

-- notifications (mark read)
drop policy if exists "own company notifications update" on public.notifications;
create policy "own company notifications update" on public.notifications
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_has_access()))
  with check (company_id = (select public.subbies_caller_company()));

-- projects
drop policy if exists "own company projects update" on public.projects;
drop policy if exists "own company projects delete" on public.projects;
create policy "own company projects update" on public.projects
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company projects delete" on public.projects
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()));

-- project_contractors
drop policy if exists "own company project_contractors update" on public.project_contractors;
drop policy if exists "own company project_contractors delete" on public.project_contractors;
create policy "own company project_contractors update" on public.project_contractors
  for update to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()))
  with check (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company())));
create policy "own company project_contractors delete" on public.project_contractors
  for delete to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager())
         and (select public.subbies_caller_has_access()));

-- project_activity: viewing history is Business and up (activityView).
drop policy if exists "own company project_activity select" on public.project_activity;
create policy "own company project_activity select" on public.project_activity
  for select to authenticated
  using (company_id = (select public.subbies_caller_company())
         and (select public.subbies_caller_has_feature('activityView')));

-- Storage, project-photos: no direct uploads (5); deletes need live access.
drop policy if exists "project photos own company insert" on storage.objects;
drop policy if exists "project photos own company delete" on storage.objects;
create policy "project photos own company delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-photos'
         and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text
         and (select public.subbies_caller_has_access()));


-- 4b. Access checks in the RPCs that edit without one (bodies otherwise as before) -----------
create or replace function public.archive_contractor(p_contractor_id uuid)
returns timestamp with time zone
language plpgsql
security definer
set search_path = ''
as $$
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
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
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

create or replace function public.clear_project_location(p_project_id uuid)
returns void
language plpgsql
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
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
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

create or replace function public.delete_project_photo(p_photo_id uuid)
returns table (old_storage_path text, old_thumb_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  gone record;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;
  delete from public.project_photos ph
   where ph.id = p_photo_id and ph.company_id = company
  returning ph.project_id, ph.storage_path, ph.thumb_path into gone;
  if gone.project_id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform public.subbies_insert_project_activity(
    company, gone.project_id, 'photo_removed', 'Removed a jobsite photo', auth.uid(), null, null,
    jsonb_build_object('photo_id', p_photo_id));
  return query select gone.storage_path, gone.thumb_path;
end;
$$;

create or replace function public.move_project_photo(p_photo_id uuid, p_direction integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := public.subbies_caller_company();
  me record;
  target smallint;
  other uuid;
begin
  if company is null then
    raise exception 'SUBBIES_NO_COMPANY' using errcode = 'P0001';
  end if;
  if not public.subbies_company_has_access(company) then
    raise exception 'SUBBIES_NO_ACCESS' using errcode = 'P0001';
  end if;
  if p_direction not in (-1, 1) then
    raise exception 'SUBBIES_INVALID_INPUT' using errcode = 'P0001';
  end if;
  select ph.id, ph.project_id, ph.position into me
    from public.project_photos ph
   where ph.id = p_photo_id and ph.company_id = company
     for update;
  if me.id is null then
    raise exception 'SUBBIES_NOT_FOUND' using errcode = 'P0001';
  end if;
  target := me.position + p_direction;
  if target < 1 or target > 3 then
    return;
  end if;
  select ph.id into other from public.project_photos ph
   where ph.project_id = me.project_id and ph.position = target
     for update;

  set constraints public.project_photos_slot_uniq deferred;
  if other is null then
    update public.project_photos set position = target where id = me.id;
  else
    update public.project_photos
       set position = case when id = me.id then target else me.position end
     where id in (me.id, other);
  end if;
end;
$$;


-- 6. Trial ledger: canonical Gmail keys ---------------------------------------------------
-- Mirrors trialLedgerKey() in lib/auth/normalize-email.ts. Old rows stay;
-- the canonical copy is added beside them.
insert into public.used_trial_emails (email, deleted_at)
select replace(split_part(split_part(lower(btrim(e.email)), '@', 1), '+', 1), '.', '') || '@gmail.com', e.deleted_at
  from public.used_trial_emails e
 where split_part(lower(btrim(e.email)), '@', 2) in ('gmail.com', 'googlemail.com')
   and replace(split_part(split_part(lower(btrim(e.email)), '@', 1), '+', 1), '.', '') <> ''
on conflict (email) do nothing;


-- Grants ------------------------------------------------------------------------------------
revoke all on function public.subbies_member_has_seat(uuid, uuid) from public, anon, authenticated;
revoke all on function public.subbies_contractor_documents_api_guard() from public, anon, authenticated;
revoke all on function public.my_team_seat() from public, anon;
revoke all on function public.list_company_members() from public, anon;
revoke all on function public.subbies_caller_has_access() from public, anon;
revoke all on function public.subbies_caller_has_feature(text) from public, anon;
revoke all on function public.accept_company_invite(text) from public, anon;
grant execute on function public.my_team_seat() to authenticated;
grant execute on function public.list_company_members() to authenticated;
grant execute on function public.subbies_caller_has_access() to authenticated;
grant execute on function public.subbies_caller_has_feature(text) to authenticated;
grant execute on function public.accept_company_invite(text) to authenticated;

commit;

notify pgrst, 'reload schema';
