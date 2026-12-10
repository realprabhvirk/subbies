-- Subbies: undo 0025_security_sweep.sql (restores the 0024 state exactly).
begin;

drop policy if exists "own company contractor_documents select" on public.contractor_documents;
drop policy if exists "own company contractor_documents insert" on public.contractor_documents;
drop policy if exists "own company contractor_documents update" on public.contractor_documents;
drop policy if exists "managers contractor_documents delete" on public.contractor_documents;
drop policy if exists "own company contractor_documents" on public.contractor_documents;
create policy "own company contractor_documents" on public.contractor_documents
  for all to authenticated
  using (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ))
  with check (contractor_id in (
    select c.id from public.contractors c where c.company_id = (select public.subbies_caller_company())
  ));

drop policy if exists "own company contractor_document_files select" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files insert" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files update" on public.contractor_document_files;
drop policy if exists "managers contractor_document_files delete" on public.contractor_document_files;
drop policy if exists "own company contractor_document_files" on public.contractor_document_files;
create policy "own company contractor_document_files" on public.contractor_document_files
  for all to authenticated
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

revoke update (read_at) on public.notifications from authenticated;
grant update on public.notifications to authenticated;

alter table public.companies drop constraint if exists companies_name_length;

commit;
