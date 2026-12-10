-- Subbies: security sweep fixes (December 2026)
-- ===========================================================================
-- Three database-side fixes from the post-Phase-5 security sweep. Run after
-- the matching app code is live (it is safe before as well: nothing the app
-- does today needs what this removes).
--
-- 1. Only owners and managers can DELETE compliance documents and their
--    file rows. The old policies were "ALL" for every team member, so a
--    member could delete documents straight through the API even though the
--    app only offers Delete to owners and managers. Select, insert and update
--    are unchanged: members still request, review, approve and reject.
--    (The two member-facing actions that tidy up a row they created moments
--    earlier, on a failed archive or resend, now do that one delete server-side.)
--
-- 2. Notifications: team members can only mark them read. Before, any team
--    member could rewrite an alert's message for the whole team through the
--    API (an insider could plant a misleading alert). The app only ever
--    updates read_at.
--
-- 3. Company names are capped at 200 characters in the database. Signup
--    inserts the company from the browser, so the app's 120-character limit
--    could be skipped, and the name goes out in emails to contractors and
--    invitees. NOT VALID: existing rows are not re-checked, only new writes.
--
-- Idempotent. One transaction. Rollback: supabase/rollbacks/0025_security_sweep_down.sql
-- ===========================================================================
begin;

-- 1a. contractor_documents --------------------------------------------------------------
drop policy if exists "own company contractor_documents" on public.contractor_documents;
drop policy if exists "own company contractor_documents select" on public.contractor_documents;
drop policy if exists "own company contractor_documents insert" on public.contractor_documents;
drop policy if exists "own company contractor_documents update" on public.contractor_documents;
drop policy if exists "managers contractor_documents delete" on public.contractor_documents;

create policy "own company contractor_documents select" on public.contractor_documents
  for select to authenticated
  using (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ));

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

-- 1b. contractor_document_files ---------------------------------------------------------
drop policy if exists "own company contractor_document_files" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files select" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files insert" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files update" on public.contractor_document_files;
drop policy if exists "managers contractor_document_files delete" on public.contractor_document_files;

create policy "own company contractor_document_files select" on public.contractor_document_files
  for select to authenticated
  using (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())
  ));

create policy "own company contractor_document_files insert" on public.contractor_document_files
  for insert to authenticated
  with check (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())
  ));

create policy "own company contractor_document_files update" on public.contractor_document_files
  for update to authenticated
  using (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())
  ))
  with check (contractor_document_id in (
    select cd.id from public.contractor_documents cd
      join public.contractors c on c.id = cd.contractor_id
     where c.company_id = (select public.subbies_caller_company())
  ));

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

-- 2. notifications: mark read only ------------------------------------------------------
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- 3. companies.name length ---------------------------------------------------------------
alter table public.companies drop constraint if exists companies_name_length;
alter table public.companies
  add constraint companies_name_length check (char_length(name) <= 200) not valid;

commit;
