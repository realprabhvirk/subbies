-- Rollback for 0024_team_members.sql. Generated from a database built from
-- migrations 0001-0023, and tested: apply 0024, run this, and the policies,
-- functions, columns and grants match the pre-0024 state exactly.
--
-- What is lost: team members (only owners keep access), open invites and
-- the team log. Company data is untouched.
begin;

-- Team RPCs, helpers and triggers.
drop function if exists public.list_company_members();
drop function if exists public.change_member_role(uuid, text);
drop function if exists public.remove_company_member(uuid);
drop function if exists public.accept_company_invite(text);
drop function if exists public.revoke_company_invite(uuid);
drop function if exists public.resend_company_invite(uuid, text);
drop function if exists public.create_company_invite(text, text, text);
drop function if exists public.subbies_record_company_activity(uuid, text, text, jsonb);
drop trigger if exists contractors_member_guard on public.contractors;
drop function if exists public.subbies_contractors_member_guard();
drop trigger if exists companies_add_owner on public.companies;
drop function if exists public.subbies_companies_add_owner();

-- Policies back to their pre-0024 definitions.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
            where (schemaname = 'public' and tablename = any('{companies,subscriptions,contractors,contractor_documents,contractor_document_files,contractor_tokens,contractor_notes,document_types,notifications,projects,project_contractors,project_requirements,project_activity,project_photos}'))
               or (schemaname = 'storage' and policyname like 'project photos%') loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;
create policy "Users can insert their own company" on public.companies as permissive for insert to authenticated
  with check ((auth.uid() = user_id));
create policy "Users can update their own company" on public.companies as permissive for update to authenticated
  using ((auth.uid() = user_id));
create policy "Users can view their own company" on public.companies as permissive for select to authenticated
  using ((auth.uid() = user_id));
create policy "own company contractor_document_files" on public.contractor_document_files as permissive for all to authenticated
  using ((contractor_document_id IN ( SELECT cd.id
   FROM ((public.contractor_documents cd
     JOIN public.contractors c ON ((c.id = cd.contractor_id)))
     JOIN public.companies co ON ((co.id = c.company_id)))
  WHERE (co.user_id = auth.uid()))))
  with check ((contractor_document_id IN ( SELECT cd.id
   FROM ((public.contractor_documents cd
     JOIN public.contractors c ON ((c.id = cd.contractor_id)))
     JOIN public.companies co ON ((co.id = c.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company contractor_documents" on public.contractor_documents as permissive for all to authenticated
  using ((contractor_id IN ( SELECT c.id
   FROM (public.contractors c
     JOIN public.companies co ON ((co.id = c.company_id)))
  WHERE (co.user_id = auth.uid()))))
  with check ((contractor_id IN ( SELECT c.id
   FROM (public.contractors c
     JOIN public.companies co ON ((co.id = c.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company contractor_notes delete" on public.contractor_notes as permissive for delete to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company contractor_notes insert" on public.contractor_notes as permissive for insert to authenticated
  with check (((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))) AND (author_id = auth.uid()) AND (contractor_id IN ( SELECT c.id
   FROM public.contractors c
  WHERE (c.company_id = contractor_notes.company_id)))));
create policy "own company contractor_notes read" on public.contractor_notes as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company contractor_tokens select" on public.contractor_tokens as permissive for select to authenticated
  using ((contractor_id IN ( SELECT c.id
   FROM (public.contractors c
     JOIN public.companies co ON ((co.id = c.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company contractors delete" on public.contractors as permissive for delete to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company contractors select" on public.contractors as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company contractors update" on public.contractors as permissive for update to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))))
  with check ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company document_types delete" on public.document_types as permissive for delete to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company document_types select" on public.document_types as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company document_types update" on public.document_types as permissive for update to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))))
  with check ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company notifications read" on public.notifications as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company notifications update" on public.notifications as permissive for update to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))))
  with check ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company project_activity select" on public.project_activity as permissive for select to authenticated
  using ((company_id IN ( SELECT c.id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid)))));
create policy "own company project_contractors delete" on public.project_contractors as permissive for delete to authenticated
  using ((project_id IN ( SELECT p.id
   FROM (public.projects p
     JOIN public.companies co ON ((co.id = p.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company project_contractors select" on public.project_contractors as permissive for select to authenticated
  using ((project_id IN ( SELECT p.id
   FROM (public.projects p
     JOIN public.companies co ON ((co.id = p.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company project_contractors update" on public.project_contractors as permissive for update to authenticated
  using ((project_id IN ( SELECT p.id
   FROM (public.projects p
     JOIN public.companies co ON ((co.id = p.company_id)))
  WHERE (co.user_id = auth.uid()))))
  with check ((project_id IN ( SELECT p.id
   FROM (public.projects p
     JOIN public.companies co ON ((co.id = p.company_id)))
  WHERE (co.user_id = auth.uid()))));
create policy "own company project_photos select" on public.project_photos as permissive for select to authenticated
  using ((company_id IN ( SELECT c.id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid)))));
create policy "own company project_requirements select" on public.project_requirements as permissive for select to authenticated
  using ((company_id IN ( SELECT c.id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid)))));
create policy "own company projects delete" on public.projects as permissive for delete to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company projects select" on public.projects as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company projects update" on public.projects as permissive for update to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))))
  with check ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "own company subscription read" on public.subscriptions as permissive for select to authenticated
  using ((company_id IN ( SELECT companies.id
   FROM public.companies
  WHERE (companies.user_id = auth.uid()))));
create policy "project photos own company delete" on storage.objects as permissive for delete to authenticated
  using (((bucket_id = 'project-photos'::text) AND ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid))))));
create policy "project photos own company insert" on storage.objects as permissive for insert to authenticated
  with check (((bucket_id = 'project-photos'::text) AND ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid))))));
create policy "project photos own company read" on storage.objects as permissive for select to authenticated
  using (((bucket_id = 'project-photos'::text) AND ((storage.foldername(name))[1] IN ( SELECT (c.id)::text AS id
   FROM public.companies c
  WHERE (c.user_id = ( SELECT auth.uid() AS uid))))));

-- Functions back to their pre-0024 bodies (role checks, seats and membership removed).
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

CREATE OR REPLACE FUNCTION public.subbies_caller_company()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $$
  select c.id from public.companies c
   where c.user_id = auth.uid()
   order by c.created_at nulls first, c.id
   limit 1;
$$;

CREATE OR REPLACE FUNCTION public.subbies_plan_limit(p_plan text, p_resource text)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $$
declare
  found_limit integer;
begin
  select l.lim into found_limit
    from (values
      -- PLAN_LIMITS_BEGIN (must match lib/billing/plans.ts)
      ('starter',  'contractors',    5),
      ('starter',  'document_types', 7),
      ('starter',  'projects',       1),
      ('business', 'contractors',    25),
      ('business', 'document_types', 15),
      ('business', 'projects',       10),
      ('pro',      'contractors',    null::integer),
      ('pro',      'document_types', null::integer),
      ('pro',      'projects',       null::integer)
      -- PLAN_LIMITS_END
    ) as l(plan, resource, lim)
   where l.plan = p_plan and l.resource = p_resource;
  if not found then
    return 0;
  end if;
  return found_limit;
end;
$$;

CREATE OR REPLACE FUNCTION public.subbies_assert_can_add(p_company_id uuid, p_resource text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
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
  else
    raise exception 'unknown resource %', p_resource;
  end if;

  if used >= lim then
    raise exception 'SUBBIES_LIMIT_REACHED' using errcode = 'P0001';
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.subbies_plan_has_feature(p_plan text, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $$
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
      ('analytics',         'pro'),
      ('team',              'pro'),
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

drop table if exists public.company_activity;
drop table if exists public.company_invites;
drop table if exists public.company_members;
drop function if exists public.subbies_caller_is_manager();
drop function if exists public.subbies_caller_role();

-- Grants as before 0024.
grant update on table public.companies to authenticated;
revoke all on function public.subbies_caller_company() from public, anon, authenticated;
revoke all on function public.subbies_plan_limit(text, text) from public, anon, authenticated;
revoke all on function public.subbies_assert_can_add(uuid, text) from public, anon, authenticated;
revoke all on function public.subbies_plan_has_feature(text, text) from public, anon, authenticated;

commit;
