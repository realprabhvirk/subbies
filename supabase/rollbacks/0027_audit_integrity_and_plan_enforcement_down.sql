-- Rollback for 0027: puts back the 0024/0025 functions, policies and grants.
-- Changes no rows. The canonical Gmail rows added to used_trial_emails stay
-- (removing them would re-open trials; they're harmless if the app is rolled back).
-- Roll the app code back FIRST if it is still the 0027 version, or uploads of
-- jobsite photos and activity recording break.
begin;

grant execute on function public.record_project_activity(uuid, text, text, uuid, uuid, jsonb) to authenticated;
grant execute on function public.record_contractor_activity(uuid, text, text, uuid, jsonb) to authenticated;
grant execute on function public.sync_project_statuses(jsonb) to authenticated;

drop trigger if exists contractor_documents_api_guard on public.contractor_documents;
drop function if exists public.subbies_contractor_documents_api_guard();
grant insert, update on table public.contractor_document_files to authenticated;

-- Policies as 0024/0025 left them.
drop policy if exists "Managers can update their company" on public.companies;
create policy "Managers can update their company" on public.companies
  for update to authenticated
  using (id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (id = (select public.subbies_caller_company()));
drop policy if exists "own company companies update" on public.companies;
create policy "own company companies update" on public.companies
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "own company contractors update" on public.contractors;
drop policy if exists "own company contractors delete" on public.contractors;
create policy "own company contractors update" on public.contractors
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company contractors delete" on public.contractors
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

drop policy if exists "own company contractor_documents insert" on public.contractor_documents;
drop policy if exists "own company contractor_documents update" on public.contractor_documents;
drop policy if exists "managers contractor_documents delete" on public.contractor_documents;
create policy "own company contractor_documents insert" on public.contractor_documents
  for insert to authenticated
  with check (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ));
create policy "own company contractor_documents update" on public.contractor_documents
  for update to authenticated
  using (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ))
  with check (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ));
create policy "managers contractor_documents delete" on public.contractor_documents
  for delete to authenticated
  using (
    contractor_id in (
      select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
    )
    and (select public.subbies_caller_is_manager())
  );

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
  );

drop policy if exists "own company contractor_notes insert" on public.contractor_notes;
drop policy if exists "own company contractor_notes delete" on public.contractor_notes;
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

drop policy if exists "own company document_types update" on public.document_types;
drop policy if exists "own company document_types delete" on public.document_types;
create policy "own company document_types update" on public.document_types
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company document_types delete" on public.document_types
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

drop policy if exists "own company notifications update" on public.notifications;
create policy "own company notifications update" on public.notifications
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()))
  with check (company_id = (select public.subbies_caller_company()));

drop policy if exists "own company projects update" on public.projects;
drop policy if exists "own company projects delete" on public.projects;
create policy "own company projects update" on public.projects
  for update to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()))
  with check (company_id = (select public.subbies_caller_company()));
create policy "own company projects delete" on public.projects
  for delete to authenticated
  using (company_id = (select public.subbies_caller_company()) and (select public.subbies_caller_is_manager()));

drop policy if exists "own company project_contractors update" on public.project_contractors;
drop policy if exists "own company project_contractors delete" on public.project_contractors;
create policy "own company project_contractors update" on public.project_contractors
  for update to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager()))
  with check (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company())));
create policy "own company project_contractors delete" on public.project_contractors
  for delete to authenticated
  using (project_id in (select p.id from public.projects p where p.company_id = (select public.subbies_caller_company()))
         and (select public.subbies_caller_is_manager()));

drop policy if exists "own company project_activity select" on public.project_activity;
create policy "own company project_activity select" on public.project_activity
  for select to authenticated
  using (company_id = (select public.subbies_caller_company()));

drop policy if exists "project photos own company insert" on storage.objects;
create policy "project photos own company insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-photos' and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text);
drop policy if exists "project photos own company delete" on storage.objects;
create policy "project photos own company delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-photos' and (storage.foldername(name))[1] = (select public.subbies_caller_company())::text);

-- Functions as 0023/0024 defined them.
drop function if exists public.list_company_members();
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

create function public.list_company_members()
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

drop function if exists public.my_team_seat();
drop function if exists public.subbies_caller_has_access();
drop function if exists public.subbies_caller_has_feature(text);
drop function if exists public.subbies_member_has_seat(uuid, uuid);

revoke all on function public.list_company_members() from public, anon;
grant execute on function public.list_company_members() to authenticated;

commit;

notify pgrst, 'reload schema';
