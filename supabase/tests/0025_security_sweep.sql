-- Subbies: tests for migration 0025 (security sweep)
-- ---------------------------------------------------------------------------
-- Run AFTER 0025. One transaction, rolled back at the end.
-- Success: the last line reads "0025 tests: all passed".
-- ---------------------------------------------------------------------------
\set ON_ERROR_STOP on
begin;

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
end $$;

create function pg_temp.must_fail(stmt text, expected text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if position(expected in sqlerrm) = 0 then
      raise exception 'FAILED: % (wrong error: %)', what, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FAILED: % (statement succeeded)', what;
end $$;

-- Rows a statement touched, as the current role (so RLS applies).
create function pg_temp.affected(stmt text) returns integer language plpgsql as $$
declare n integer;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

create function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
end $$;

-- Company A: owner O, manager G, member M. Company B: owner X.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000025a0', 'owner-a@example.test'),
  ('00000000-0000-4000-8000-0000000025a1', 'manager-a@example.test'),
  ('00000000-0000-4000-8000-0000000025a2', 'member-a@example.test'),
  ('00000000-0000-4000-8000-0000000025b0', 'owner-b@example.test');
insert into public.companies (id, user_id, name) values
  ('10000000-0000-4000-8000-0000000025a0', '00000000-0000-4000-8000-0000000025a0', 'Company A'),
  ('10000000-0000-4000-8000-0000000025b0', '00000000-0000-4000-8000-0000000025b0', 'Company B');
insert into public.company_members (company_id, user_id, role) values
  ('10000000-0000-4000-8000-0000000025a0', '00000000-0000-4000-8000-0000000025a1', 'manager'),
  ('10000000-0000-4000-8000-0000000025a0', '00000000-0000-4000-8000-0000000025a2', 'member');
insert into public.subscriptions (company_id, plan, status) values
  ('10000000-0000-4000-8000-0000000025a0', 'business', 'active'),
  ('10000000-0000-4000-8000-0000000025b0', 'starter', 'active');
insert into public.document_types (id, company_id, name) values
  ('20000000-0000-4000-8000-0000000025a1', '10000000-0000-4000-8000-0000000025a0', 'Insurance A'),
  ('20000000-0000-4000-8000-0000000025b1', '10000000-0000-4000-8000-0000000025b0', 'Insurance B');
insert into public.contractors (id, company_id, business_name, email) values
  ('30000000-0000-4000-8000-0000000025a1', '10000000-0000-4000-8000-0000000025a0', 'Sparky A', 'sparky@example.test'),
  ('30000000-0000-4000-8000-0000000025b1', '10000000-0000-4000-8000-0000000025b0', 'Plumber B', 'plumber@example.test');
insert into public.contractor_documents (id, contractor_id, document_type_id, status, file_url) values
  ('50000000-0000-4000-8000-0000000025a1', '30000000-0000-4000-8000-0000000025a1', '20000000-0000-4000-8000-0000000025a1', 'approved',
   '10000000-0000-4000-8000-0000000025a0/30000000-0000-4000-8000-0000000025a1/50000000-0000-4000-8000-0000000025a1/a.pdf'),
  ('50000000-0000-4000-8000-0000000025a2', '30000000-0000-4000-8000-0000000025a1', '20000000-0000-4000-8000-0000000025a1', 'uploaded', null),
  ('50000000-0000-4000-8000-0000000025a3', '30000000-0000-4000-8000-0000000025a1', '20000000-0000-4000-8000-0000000025a1', 'uploaded', null),
  ('50000000-0000-4000-8000-0000000025b1', '30000000-0000-4000-8000-0000000025b1', '20000000-0000-4000-8000-0000000025b1', 'approved', null);
insert into public.contractor_document_files (id, contractor_document_id, file_path) values
  ('60000000-0000-4000-8000-0000000025a1', '50000000-0000-4000-8000-0000000025a1',
   '10000000-0000-4000-8000-0000000025a0/30000000-0000-4000-8000-0000000025a1/50000000-0000-4000-8000-0000000025a1/a.pdf');
insert into public.notifications (id, company_id, contractor_id, type, message) values
  ('70000000-0000-4000-8000-0000000025a1', '10000000-0000-4000-8000-0000000025a0', '30000000-0000-4000-8000-0000000025a1', 'document_uploaded', 'Sparky A uploaded a document');

set local role authenticated;

-- 1. A member can't delete documents or their files ------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000025a2');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_documents where id = '50000000-0000-4000-8000-0000000025a1'$$) = 0,
  'member cannot delete an approved document');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_document_files where id = '60000000-0000-4000-8000-0000000025a1'$$) = 0,
  'member cannot delete a document file row');
-- Flipping the status first doesn't help either.
select pg_temp.check(
  -- (0027: only real review moves, so this rejects rather than resets.)
  pg_temp.affected($$update public.contractor_documents set status = 'rejected', rejection_reason = 'Blurry' where id = '50000000-0000-4000-8000-0000000025a2'$$) = 1,
  'member can still update a document (review)');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_documents where id = '50000000-0000-4000-8000-0000000025a2'$$) = 0,
  'member cannot delete a document even after reopening it');
-- What members do keep: read, request (insert), review (update).
select pg_temp.check(
  (select count(*) from public.contractor_documents) = 3,
  'member reads their company''s documents only');
select pg_temp.check(
  (select count(*) from public.contractor_document_files) = 1,
  'member reads their company''s files');
select pg_temp.check(
  pg_temp.affected($$insert into public.contractor_documents (contractor_id, document_type_id, status)
                     values ('30000000-0000-4000-8000-0000000025a1', '20000000-0000-4000-8000-0000000025a1', 'requested')$$) = 1,
  'member can still request a document');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'approved', expiry_date = current_date + 30
                     where id = '50000000-0000-4000-8000-0000000025a3'$$) = 1,
  'member can still approve a document');

-- 2. A member can mark notifications read, nothing else --------------------------------
select pg_temp.check(
  pg_temp.affected($$update public.notifications set read_at = now() where id = '70000000-0000-4000-8000-0000000025a1'$$) = 1,
  'member can mark a notification read');
select pg_temp.must_fail(
  $$update public.notifications set message = 'Log in again at evil.example' where id = '70000000-0000-4000-8000-0000000025a1'$$,
  'permission denied', 'member cannot rewrite a notification');

-- 3. Managers and owners can still delete ----------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000025a1');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_document_files where id = '60000000-0000-4000-8000-0000000025a1'$$) = 1,
  'manager can delete a document file row');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_documents where id = '50000000-0000-4000-8000-0000000025a2'$$) = 1,
  'manager can delete a document');
select pg_temp.as_user('00000000-0000-4000-8000-0000000025a0');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_documents where id = '50000000-0000-4000-8000-0000000025a1'$$) = 1,
  'owner can delete a document');

-- 4. Still no reach into another company -----------------------------------------------
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_documents where id = '50000000-0000-4000-8000-0000000025b1'$$) = 0,
  'owner A cannot delete company B''s document');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'revoked' where id = '50000000-0000-4000-8000-0000000025b1'$$) = 0,
  'owner A cannot update company B''s document');

-- 5. Company names are capped -----------------------------------------------------------
select pg_temp.must_fail(
  $$update public.companies set name = repeat('x', 201) where id = '10000000-0000-4000-8000-0000000025a0'$$,
  'companies_name_length', 'a 201-character company name is refused');
select pg_temp.check(
  pg_temp.affected($$update public.companies set name = repeat('x', 200) where id = '10000000-0000-4000-8000-0000000025a0'$$) = 1,
  'a 200-character company name is fine');

reset role;
select '0025 tests: all passed';
rollback;
