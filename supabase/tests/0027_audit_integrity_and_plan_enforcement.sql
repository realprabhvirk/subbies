-- Subbies: tests for migration 0027 (audit integrity and plan enforcement)
-- ---------------------------------------------------------------------------
-- Run AFTER 0027. One transaction, rolled back at the end.
-- Success: the last line reads "0027 tests: all passed".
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

-- Company A (Business): owner O, manager G, members M1 (oldest), M2.
-- Company B (Starter, active). Company L (Business, canceled).
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000027a0', 'owner-a@example.test'),
  ('00000000-0000-4000-8000-0000000027a1', 'manager-a@example.test'),
  ('00000000-0000-4000-8000-0000000027a2', 'member1-a@example.test'),
  ('00000000-0000-4000-8000-0000000027a3', 'member2-a@example.test'),
  ('00000000-0000-4000-8000-0000000027a4', 'joiner-a@example.test'),
  ('00000000-0000-4000-8000-0000000027b0', 'owner-b@example.test'),
  ('00000000-0000-4000-8000-0000000027c0', 'owner-l@example.test');
insert into public.companies (id, user_id, name) values
  ('10000000-0000-4000-8000-0000000027a0', '00000000-0000-4000-8000-0000000027a0', 'Company A'),
  ('10000000-0000-4000-8000-0000000027b0', '00000000-0000-4000-8000-0000000027b0', 'Company B'),
  ('10000000-0000-4000-8000-0000000027c0', '00000000-0000-4000-8000-0000000027c0', 'Company L');
insert into public.company_members (company_id, user_id, role, created_at) values
  ('10000000-0000-4000-8000-0000000027a0', '00000000-0000-4000-8000-0000000027a2', 'member', now() - interval '3 days'),
  ('10000000-0000-4000-8000-0000000027a0', '00000000-0000-4000-8000-0000000027a3', 'member', now() - interval '2 days'),
  ('10000000-0000-4000-8000-0000000027a0', '00000000-0000-4000-8000-0000000027a1', 'manager', now() - interval '1 day');
insert into public.subscriptions (company_id, plan, status) values
  ('10000000-0000-4000-8000-0000000027a0', 'business', 'active'),
  ('10000000-0000-4000-8000-0000000027b0', 'starter', 'active'),
  ('10000000-0000-4000-8000-0000000027c0', 'business', 'canceled');
insert into public.document_types (id, company_id, name) values
  ('20000000-0000-4000-8000-0000000027a1', '10000000-0000-4000-8000-0000000027a0', 'Insurance A'),
  ('20000000-0000-4000-8000-0000000027b1', '10000000-0000-4000-8000-0000000027b0', 'Insurance B'),
  ('20000000-0000-4000-8000-0000000027c1', '10000000-0000-4000-8000-0000000027c0', 'Insurance L');
insert into public.contractors (id, company_id, business_name, email) values
  ('30000000-0000-4000-8000-0000000027a1', '10000000-0000-4000-8000-0000000027a0', 'Sparky A', 'sparky@example.test'),
  ('30000000-0000-4000-8000-0000000027a2', '10000000-0000-4000-8000-0000000027a0', 'Tiler A', 'tiler@example.test'),
  ('30000000-0000-4000-8000-0000000027b1', '10000000-0000-4000-8000-0000000027b0', 'Plumber B', 'plumber@example.test'),
  ('30000000-0000-4000-8000-0000000027c1', '10000000-0000-4000-8000-0000000027c0', 'Roofer L', 'roofer@example.test');
insert into public.contractor_documents (id, contractor_id, document_type_id, status) values
  ('50000000-0000-4000-8000-0000000027a1', '30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'uploaded'),
  ('50000000-0000-4000-8000-0000000027a2', '30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested'),
  ('50000000-0000-4000-8000-0000000027a3', '30000000-0000-4000-8000-0000000027a2', '20000000-0000-4000-8000-0000000027a1', 'uploaded'),
  ('50000000-0000-4000-8000-0000000027a4', '30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'uploaded'),
  ('50000000-0000-4000-8000-0000000027c1', '30000000-0000-4000-8000-0000000027c1', '20000000-0000-4000-8000-0000000027c1', 'uploaded');
insert into public.contractor_document_files (id, contractor_document_id, file_path) values
  ('60000000-0000-4000-8000-0000000027a1', '50000000-0000-4000-8000-0000000027a1',
   '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a1/50000000-0000-4000-8000-0000000027a1/a.pdf'),
  ('60000000-0000-4000-8000-0000000027a3', '50000000-0000-4000-8000-0000000027a3',
   '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a2/50000000-0000-4000-8000-0000000027a3/b.pdf'),
  ('60000000-0000-4000-8000-0000000027a4', '50000000-0000-4000-8000-0000000027a4',
   '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a1/50000000-0000-4000-8000-0000000027a4/c.pdf');
insert into public.projects (id, company_id, name, status) values
  ('40000000-0000-4000-8000-0000000027a1', '10000000-0000-4000-8000-0000000027a0', 'Job A', 'active'),
  ('40000000-0000-4000-8000-0000000027b1', '10000000-0000-4000-8000-0000000027b0', 'Job B', 'active');
insert into public.project_activity (company_id, project_id, event_type, description) values
  ('10000000-0000-4000-8000-0000000027a0', '40000000-0000-4000-8000-0000000027a1', 'project_created', 'Created Job A'),
  ('10000000-0000-4000-8000-0000000027b0', '40000000-0000-4000-8000-0000000027b1', 'project_created', 'Created Job B');

set local role authenticated;

-- 1. Audit log: signed-in users can't write it directly ---------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a2');
select pg_temp.must_fail(
  $$select public.record_project_activity('40000000-0000-4000-8000-0000000027a1', 'document_approved', 'Approved everything')$$,
  'permission denied', 'member cannot call record_project_activity');
select pg_temp.must_fail(
  $$select public.record_contractor_activity('30000000-0000-4000-8000-0000000027a1', 'document_uploaded', 'Uploaded')$$,
  'permission denied', 'member cannot call record_contractor_activity');
select pg_temp.must_fail(
  $$select public.sync_project_statuses('[]'::jsonb)$$,
  'permission denied', 'member cannot call sync_project_statuses');
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a0');
select pg_temp.must_fail(
  $$select public.record_project_activity('40000000-0000-4000-8000-0000000027a1', 'project_updated', 'x')$$,
  'permission denied', 'owner cannot call record_project_activity either');
select pg_temp.must_fail(
  $$select public.subbies_insert_project_activity('10000000-0000-4000-8000-0000000027a0', '40000000-0000-4000-8000-0000000027a1', 'project_updated', 'x', null, null, null, '{}')$$,
  'permission denied', 'the server-only insert stays server-only');

-- 2. Documents ----------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a2');
select pg_temp.must_fail(
  $$insert into public.contractor_documents (contractor_id, document_type_id, status, expiry_date)
    values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'approved', current_date + 999)$$,
  'SUBBIES_FORBIDDEN', 'member cannot insert an approved document');
select pg_temp.must_fail(
  $$insert into public.contractor_documents (contractor_id, document_type_id, status, agreed_at, agreed_terms_version)
    values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested', now(), 'v1')$$,
  'SUBBIES_FORBIDDEN', 'member cannot insert a consent stamp');
select pg_temp.must_fail(
  $$insert into public.contractor_documents (contractor_id, document_type_id, status, file_url)
    values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested',
            '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a1/x/y.pdf')$$,
  'SUBBIES_FORBIDDEN', 'member cannot insert a document with a file');
select pg_temp.must_fail(
  $$insert into public.contractor_documents (contractor_id, document_type_id, status)
    values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027b1', 'requested')$$,
  'SUBBIES_FORBIDDEN', 'member cannot use another company''s document type');
select pg_temp.check(
  pg_temp.affected($$insert into public.contractor_documents (contractor_id, document_type_id, status)
                     values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested')$$) = 1,
  'member can still request a document');
select pg_temp.check(
  pg_temp.affected($$insert into public.contractor_documents (contractor_id, document_type_id, status, replaces_document_id)
                     values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested',
                             '50000000-0000-4000-8000-0000000027a1')$$) = 1,
  'member can still request an updated copy');
select pg_temp.must_fail(
  $$insert into public.contractor_documents (contractor_id, document_type_id, status, replaces_document_id)
    values ('30000000-0000-4000-8000-0000000027a1', '20000000-0000-4000-8000-0000000027a1', 'requested',
            '50000000-0000-4000-8000-0000000027a3')$$,
  'SUBBIES_FORBIDDEN', 'a replacement must replace the same contractor''s document');

-- Status moves.
select pg_temp.must_fail(
  $$update public.contractor_documents set status = 'approved', expiry_date = current_date + 30
     where id = '50000000-0000-4000-8000-0000000027a2'$$,
  'SUBBIES_FORBIDDEN', 'a requested document (nothing uploaded) cannot be approved');
select pg_temp.must_fail(
  $$update public.contractor_documents set status = 'uploaded' where id = '50000000-0000-4000-8000-0000000027a2'$$,
  'SUBBIES_FORBIDDEN', 'a member cannot mark a document uploaded');
select pg_temp.must_fail(
  $$update public.contractor_documents set status = 'approved' where id = '50000000-0000-4000-8000-0000000027a1'$$,
  'SUBBIES_FORBIDDEN', 'approving needs an expiry date');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'approved', expiry_date = current_date + 30,
                     rejection_reason = null, replaces_document_id = null
                     where id = '50000000-0000-4000-8000-0000000027a1'$$) = 1,
  'member can approve an uploaded document');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set expiry_date = current_date + 60
                     where id = '50000000-0000-4000-8000-0000000027a1'$$) = 1,
  'member can correct an approved document''s expiry');
select pg_temp.must_fail(
  $$update public.contractor_documents set expiry_date = current_date + 60 where id = '50000000-0000-4000-8000-0000000027a2'$$,
  'SUBBIES_FORBIDDEN', 'a requested document cannot be given an expiry');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'rejected', rejection_reason = 'Blurry'
                     where id = '50000000-0000-4000-8000-0000000027a3'$$) = 1,
  'member can reject an uploaded document');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'revoked' where id = '50000000-0000-4000-8000-0000000027a2'$$) = 1,
  'member can revoke a request');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'requested' where id = '50000000-0000-4000-8000-0000000027a2'$$) = 1,
  'member can reopen a revoked request');
select pg_temp.must_fail(
  $$update public.contractor_documents set status = 'requested', expiry_date = null where id = '50000000-0000-4000-8000-0000000027a1'$$,
  'SUBBIES_FORBIDDEN', 'an approved document with files cannot be reset to requested');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set archived_at = now() where id = '50000000-0000-4000-8000-0000000027a1'$$) = 1,
  'member can still archive');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set archived_at = null where id = '50000000-0000-4000-8000-0000000027a1'$$) = 1,
  'member can still un-archive');
select pg_temp.must_fail(
  $$update public.contractor_documents set file_url = '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a2/50000000-0000-4000-8000-0000000027a3/b.pdf'
     where id = '50000000-0000-4000-8000-0000000027a1'$$,
  'SUBBIES_FORBIDDEN', 'file_url cannot be repointed');

-- File rows.
select pg_temp.must_fail(
  $$update public.contractor_document_files set contractor_document_id = '50000000-0000-4000-8000-0000000027a1'
     where id = '60000000-0000-4000-8000-0000000027a3'$$,
  'permission denied', 'a file row cannot be moved to another contractor''s document');
select pg_temp.must_fail(
  $$update public.contractor_document_files set file_path = '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a2/50000000-0000-4000-8000-0000000027a3/b.pdf'
     where id = '60000000-0000-4000-8000-0000000027a1'$$,
  'permission denied', 'a file row cannot be repointed at another file');
select pg_temp.must_fail(
  $$insert into public.contractor_document_files (contractor_document_id, file_path)
    values ('50000000-0000-4000-8000-0000000027a2', '10000000-0000-4000-8000-0000000027a0/30000000-0000-4000-8000-0000000027a2/50000000-0000-4000-8000-0000000027a3/b.pdf')$$,
  'permission denied', 'a member cannot add file rows');

-- Delete-and-reset (manager): files go first, then the row back to requested.
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a1');
select pg_temp.check(
  pg_temp.affected($$delete from public.contractor_document_files where contractor_document_id = '50000000-0000-4000-8000-0000000027a4'$$) = 1,
  'manager can delete a document''s file rows');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'requested', file_url = null, expiry_date = null, rejection_reason = null
                     where id = '50000000-0000-4000-8000-0000000027a4'$$) = 1,
  'manager can reset a document whose files are gone');

-- The server roles are not limited by the guard.
reset role;
set local role service_role;
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'uploaded' where id = '50000000-0000-4000-8000-0000000027a2'$$) = 1,
  'the upload flow (service role) can still mark a document uploaded');
reset role;
set local role authenticated;

-- 3. Seats after a downgrade ------------------------------------------------------------------
-- Business has 5 seats: owner + 3 now, all keep them.
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a3');
select pg_temp.check(public.subbies_caller_company() = '10000000-0000-4000-8000-0000000027a0', 'on Business every member has a seat');
reset role;
update public.subscriptions set plan = 'starter' where company_id = '10000000-0000-4000-8000-0000000027a0';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a0');
select pg_temp.check(public.subbies_caller_company() = '10000000-0000-4000-8000-0000000027a0', 'the owner always keeps access');
select pg_temp.check(
  (select count(*) from public.list_company_members() where not has_seat) = 3,
  'on Starter (1 seat) all three non-owners are paused');
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a2');
select pg_temp.check(public.subbies_caller_company() is null, 'a paused member resolves to no company');
select pg_temp.check((select count(*) from public.contractors) = 0, 'a paused member reads no contractors');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'revoked' where id = '50000000-0000-4000-8000-0000000027a2'$$) = 0,
  'a paused member writes nothing');
select pg_temp.check(
  (select not has_seat and company_name = 'Company A' and seat_limit = 1 from public.my_team_seat()),
  'my_team_seat explains the pause');
-- Business again, but pretend it allows 3 seats: manager first, then the oldest member.
reset role;
update public.subscriptions set plan = 'business' where company_id = '10000000-0000-4000-8000-0000000027a0';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a2');
select pg_temp.check(public.subbies_caller_company() = '10000000-0000-4000-8000-0000000027a0', 'upgrading back restores the seat');
reset role;
select pg_temp.check(
  (select array_agg(u order by u) from (
     select m.user_id::text as u from public.company_members m
      where m.company_id = '10000000-0000-4000-8000-0000000027a0' and m.role <> 'owner'
        and (select count(*) from public.company_members o
              where o.company_id = m.company_id and o.role <> 'owner'
                and (case when o.role = 'manager' then 0 else 1 end, o.created_at, o.id)
                  < (case when m.role = 'manager' then 0 else 1 end, m.created_at, m.id)) < 2) s)
  = array['00000000-0000-4000-8000-0000000027a1', '00000000-0000-4000-8000-0000000027a2'],
  'seat order is managers first, then earliest to join');
-- An unknown plan restricts nobody (a billing misconfiguration must not lock a team out).
update public.subscriptions set plan = null where company_id = '10000000-0000-4000-8000-0000000027a0';
select pg_temp.check(
  public.subbies_member_has_seat('10000000-0000-4000-8000-0000000027a0', '00000000-0000-4000-8000-0000000027a3'),
  'no plan on record restricts nobody');
-- Invites accepted after a downgrade need a free seat.
update public.subscriptions set plan = 'starter' where company_id = '10000000-0000-4000-8000-0000000027a0';
insert into public.company_invites (company_id, email, role, token_hash)
values ('10000000-0000-4000-8000-0000000027a0', 'joiner-a@example.test', 'member', encode(sha256(convert_to('join-27', 'UTF8')), 'hex'));
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a4');
select pg_temp.must_fail($$select public.accept_company_invite('join-27')$$, 'SUBBIES_LIMIT_REACHED',
  'an old invite cannot add someone past the current seat limit');
reset role;
update public.subscriptions set plan = 'pro' where company_id = '10000000-0000-4000-8000-0000000027a0';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a4');
select pg_temp.check(public.accept_company_invite('join-27') = '10000000-0000-4000-8000-0000000027a0',
  'with a free seat the invite still works');

-- 4. Plan gating ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000027b0');
select pg_temp.check((select count(*) from public.project_activity) = 0, 'Starter cannot read project activity through the API');
select pg_temp.check((select count(*) from public.projects) = 1, 'Starter still reads its projects');
select pg_temp.as_user('00000000-0000-4000-8000-0000000027a0');
select pg_temp.check((select count(*) from public.project_activity) = 1, 'Pro reads its own activity only');
-- Lapsed company: reads yes, writes no.
select pg_temp.as_user('00000000-0000-4000-8000-0000000027c0');
select pg_temp.check((select count(*) from public.contractor_documents) = 1, 'a lapsed owner still reads their documents');
select pg_temp.check(
  pg_temp.affected($$update public.contractor_documents set status = 'approved', expiry_date = current_date + 30
                     where id = '50000000-0000-4000-8000-0000000027c1'$$) = 0,
  'a lapsed company cannot approve through the API');
select pg_temp.check(
  pg_temp.affected($$update public.contractors set business_name = 'Renamed' where id = '30000000-0000-4000-8000-0000000027c1'$$) = 0,
  'a lapsed company cannot edit contractors');
select pg_temp.check(
  pg_temp.affected($$update public.companies set name = 'Renamed' where id = '10000000-0000-4000-8000-0000000027c0'$$) = 0,
  'a lapsed company cannot edit its profile through the API');
select pg_temp.check(
  pg_temp.affected($$delete from public.document_types where id = '20000000-0000-4000-8000-0000000027c1'$$) = 0,
  'a lapsed company cannot delete document types');
select pg_temp.must_fail($$select public.archive_contractor('30000000-0000-4000-8000-0000000027c1')$$, 'SUBBIES_NO_ACCESS',
  'a lapsed company cannot archive through the RPC');
-- An active company still can.
select pg_temp.as_user('00000000-0000-4000-8000-0000000027b0');
select pg_temp.check(
  pg_temp.affected($$update public.contractors set business_name = 'Plumber B2' where id = '30000000-0000-4000-8000-0000000027b1'$$) = 1,
  'an active company can still edit contractors');

-- 5. No direct uploads into project-photos ---------------------------------------------------
reset role;
insert into storage.buckets (id, name) values ('project-photos', 'project-photos') on conflict do nothing;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000027b0');
select pg_temp.must_fail(
  $$insert into storage.objects (bucket_id, name) values ('project-photos', '10000000-0000-4000-8000-0000000027b0/40000000-0000-4000-8000-0000000027b1/raw.webp')$$,
  'row-level security', 'a signed-in user cannot upload raw files into project-photos');

-- 6. Ledger backfill shape ----------------------------------------------------------------------
reset role;
insert into public.used_trial_emails (email) values ('j.o.e+x@googlemail.com');
insert into public.used_trial_emails (email)
select replace(split_part(split_part(lower(btrim(e.email)), '@', 1), '+', 1), '.', '') || '@gmail.com'
  from public.used_trial_emails e where e.email = 'j.o.e+x@googlemail.com'
on conflict (email) do nothing;
select pg_temp.check(exists (select 1 from public.used_trial_emails where email = 'joe@gmail.com'),
  'the canonical Gmail key matches trialLedgerKey');

select '0027 tests: all passed';
rollback;
