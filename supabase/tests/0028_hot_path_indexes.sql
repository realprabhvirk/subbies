-- Subbies: tests for migration 0028 (hot path indexes)
-- ---------------------------------------------------------------------------
-- Run AFTER 0028, with or without 0027. One transaction, rolled back at the
-- end. Success: the last line reads "0028 tests: all passed".
-- ---------------------------------------------------------------------------
\set ON_ERROR_STOP on
begin;

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
end $$;

-- "create index if not exists" only compares names, so check the definition:
-- a leftover index with the same name but other columns would be kept.
create function pg_temp.has_index(idx text, tbl text, cols text) returns boolean language sql as $$
  select exists (
    select 1 from pg_index i
     where i.indexrelid = to_regclass('public.' || idx)
       and i.indrelid = to_regclass('public.' || tbl)
       and i.indisvalid and i.indpred is null and not i.indisunique
       and pg_get_indexdef(i.indexrelid) like '%USING btree (' || cols || ')'
  )
$$;

create function pg_temp.plan_of(stmt text) returns text language plpgsql as $$
declare line text; res text := '';
begin
  for line in execute 'explain (costs off) ' || stmt loop res := res || line || E'\n'; end loop;
  return res;
end $$;

select pg_temp.check(pg_temp.has_index('contractor_documents_contractor_idx', 'contractor_documents', 'contractor_id'),
  'contractor_documents (contractor_id) index');
select pg_temp.check(pg_temp.has_index('contractors_company_id_idx', 'contractors', 'company_id, id'),
  'contractors (company_id, id) index');

-- Two companies with one contractor and one document each.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000028a0', 'a28@example.test'),
  ('00000000-0000-4000-8000-0000000028b0', 'b28@example.test');
insert into public.companies (id, user_id, name) values
  ('10000000-0000-4000-8000-0000000028a0', '00000000-0000-4000-8000-0000000028a0', 'Company A'),
  ('10000000-0000-4000-8000-0000000028b0', '00000000-0000-4000-8000-0000000028b0', 'Company B');
insert into public.document_types (id, company_id, name) values
  ('20000000-0000-4000-8000-0000000028a1', '10000000-0000-4000-8000-0000000028a0', 'Insurance'),
  ('20000000-0000-4000-8000-0000000028b1', '10000000-0000-4000-8000-0000000028b0', 'Insurance');
insert into public.contractors (id, company_id, business_name, email) values
  ('30000000-0000-4000-8000-0000000028a1', '10000000-0000-4000-8000-0000000028a0', 'Sub A', 'a@example.test'),
  ('30000000-0000-4000-8000-0000000028b1', '10000000-0000-4000-8000-0000000028b0', 'Sub B', 'b@example.test');
insert into public.contractor_documents (contractor_id, document_type_id) values
  ('30000000-0000-4000-8000-0000000028a1', '20000000-0000-4000-8000-0000000028a1'),
  ('30000000-0000-4000-8000-0000000028b1', '20000000-0000-4000-8000-0000000028b1');

-- As company A's owner. Small tables are always scanned whole, so that is
-- turned off here to show the queries can use the new indexes under row
-- level security, and that they still only return A's rows.
set local enable_seqscan = off;
set local enable_bitmapscan = off;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-0000000028a0","role":"authenticated"}';

select pg_temp.check(
  p like '%contractor_documents_contractor_idx%' and p like '%contractors_company_id_idx%',
  'documents by contractor uses both indexes: ' || p)
  from (select pg_temp.plan_of($q$
    select status from public.contractor_documents
     where contractor_id = '30000000-0000-4000-8000-0000000028a1' and archived_at is null$q$) as p) x;

select pg_temp.check((select count(*) from public.contractor_documents
   where contractor_id in ('30000000-0000-4000-8000-0000000028a1', '30000000-0000-4000-8000-0000000028b1')) = 1,
  'documents: own company only');
select pg_temp.check((select array_agg(id) from public.contractors) = array['30000000-0000-4000-8000-0000000028a1'::uuid],
  'contractors: own company only');

reset role;
select '0028 tests: all passed';
rollback;
