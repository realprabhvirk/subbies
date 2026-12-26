-- Rollback for 0028: removes the two indexes. Changes no rows.
begin;
set local lock_timeout = '5s';
drop index if exists public.contractor_documents_contractor_idx;
drop index if exists public.contractors_company_id_idx;
commit;
