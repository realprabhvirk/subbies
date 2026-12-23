-- Subbies: tests for migration 0024 (team members)
-- ---------------------------------------------------------------------------
-- Run AFTER 0024. One transaction, rolled back at the end.
-- Success: the last line reads "0024 tests: all passed".
-- The parallel-invite race lives in 0024_team_members_race.sh (it needs
-- separate connections).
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

create function pg_temp.h(tok text) returns text language sql immutable as $$
  select encode(sha256(convert_to(tok, 'UTF8')), 'hex')
$$;

-- Users: A owns company A (Business), B owns company B (Starter), M and G are
-- invited into A, X has no company, U has an unconfirmed email.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000024a0', 'owner-a@example.test'),
  ('00000000-0000-4000-8000-0000000024b0', 'owner-b@example.test'),
  ('00000000-0000-4000-8000-0000000024c1', 'member@example.test'),
  ('00000000-0000-4000-8000-0000000024c2', 'manager@example.test'),
  ('00000000-0000-4000-8000-0000000024c3', 'outsider@example.test');
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000024c4', 'unconfirmed@example.test', null);
insert into public.companies (id, user_id, name) values
  ('10000000-0000-4000-8000-0000000024a0', '00000000-0000-4000-8000-0000000024a0', 'Company A'),
  ('10000000-0000-4000-8000-0000000024b0', '00000000-0000-4000-8000-0000000024b0', 'Company B');
insert into public.subscriptions (company_id, plan, status) values
  ('10000000-0000-4000-8000-0000000024a0', 'business', 'active'),
  ('10000000-0000-4000-8000-0000000024b0', 'starter', 'active');
insert into public.document_types (id, company_id, name) values
  ('20000000-0000-4000-8000-0000000024a1', '10000000-0000-4000-8000-0000000024a0', 'Insurance A'),
  ('20000000-0000-4000-8000-0000000024b1', '10000000-0000-4000-8000-0000000024b0', 'Insurance B');
insert into public.contractors (id, company_id, business_name, email) values
  ('30000000-0000-4000-8000-0000000024a1', '10000000-0000-4000-8000-0000000024a0', 'Sparky A', 'sparky@example.test'),
  ('30000000-0000-4000-8000-0000000024b1', '10000000-0000-4000-8000-0000000024b0', 'Plumber B', 'plumber@example.test');
insert into public.contractor_documents (id, contractor_id, document_type_id, status) values
  ('50000000-0000-4000-8000-0000000024a1', '30000000-0000-4000-8000-0000000024a1', '20000000-0000-4000-8000-0000000024a1', 'uploaded');
insert into public.projects (id, company_id, name, status) values
  ('40000000-0000-4000-8000-0000000024a1', '10000000-0000-4000-8000-0000000024a0', 'Job A', 'active'),
  ('40000000-0000-4000-8000-0000000024b1', '10000000-0000-4000-8000-0000000024b0', 'Job B', 'active');

-- Owner rows ---------------------------------------------------------------------------
select pg_temp.check(
  (select count(*) from public.company_members where role = 'owner'
     and company_id in ('10000000-0000-4000-8000-0000000024a0', '10000000-0000-4000-8000-0000000024b0')) = 2,
  'new companies get an owner row (trigger)');
select pg_temp.check(
  (select count(*) from public.companies c
    where not exists (select 1 from public.company_members m where m.company_id = c.id and m.role = 'owner')) = 0,
  'every company has an owner row (backfill)');

set local role authenticated;

-- Owner invites ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000024a0');
select pg_temp.check(public.subbies_caller_role() = 'owner', 'owner role resolves');
select public.create_company_invite('  Member@Example.test ', 'member', pg_temp.h('tok-member'));
select public.create_company_invite('manager@example.test', 'manager', pg_temp.h('tok-manager'));
select pg_temp.check(
  (select count(*) from public.company_invites where email in ('member@example.test', 'manager@example.test')) = 2,
  'owner sees both invites, email normalised');
select pg_temp.must_fail(
  $q$select public.create_company_invite('member@example.test', 'member', encode(sha256('x'::bytea), 'hex'))$q$,
  'SUBBIES_INVITE_EXISTS', 'one open invite per email');
select pg_temp.must_fail(
  $q$select public.create_company_invite('owner-a@example.test', 'member', encode(sha256('y'::bytea), 'hex'))$q$,
  'SUBBIES_ALREADY_MEMBER', 'cannot invite an existing member');
select pg_temp.must_fail(
  $q$select public.create_company_invite('new@example.test', 'owner', encode(sha256('z'::bytea), 'hex'))$q$,
  'SUBBIES_INVALID_INPUT', 'cannot invite an owner');
select pg_temp.must_fail(
  $q$select public.create_company_invite('not-an-email', 'member', encode(sha256('z'::bytea), 'hex'))$q$,
  'SUBBIES_INVALID_INPUT', 'bad email refused');
select pg_temp.must_fail(
  $q$insert into public.company_invites (company_id, email, role, token_hash)
     values ('10000000-0000-4000-8000-0000000024a0', 'sneak@example.test', 'member', encode(sha256('s'::bytea), 'hex'))$q$,
  'permission denied', 'no direct insert into invites');
select pg_temp.must_fail(
  $q$insert into public.company_members (company_id, user_id, role)
     values ('10000000-0000-4000-8000-0000000024a0', '00000000-0000-4000-8000-0000000024c3', 'manager')$q$,
  'permission denied', 'no direct insert into members');

-- Accepting ---------------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c3');
select pg_temp.must_fail($q$select public.accept_company_invite('tok-member')$q$,
  'SUBBIES_INVITE_EMAIL_MISMATCH', 'someone else cannot use the invite');
select pg_temp.must_fail($q$select public.accept_company_invite('no-such-token')$q$,
  'SUBBIES_INVITE_INVALID', 'unknown token refused');

select pg_temp.as_user('00000000-0000-4000-8000-0000000024c1');
select pg_temp.check(public.accept_company_invite('tok-member') = '10000000-0000-4000-8000-0000000024a0', 'member accepts');
select pg_temp.check(public.accept_company_invite('tok-member') = '10000000-0000-4000-8000-0000000024a0', 're-opening the link is a no-op');
select pg_temp.check(public.subbies_caller_role() = 'member', 'member role resolves');

select pg_temp.as_user('00000000-0000-4000-8000-0000000024c2');
select pg_temp.must_fail($q$select public.accept_company_invite('tok-member')$q$,
  'SUBBIES_INVITE_USED', 'an accepted invite is single use');
select pg_temp.check(public.accept_company_invite('tok-manager') = '10000000-0000-4000-8000-0000000024a0', 'manager accepts');

-- Member permissions -----------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c1');
select pg_temp.check((select count(*) from public.companies) = 1, 'member sees their company only');
select pg_temp.check((select count(*) from public.contractors) = 1, 'member sees the company''s contractors only');
select pg_temp.check((select count(*) from public.contractor_documents) = 1, 'member sees documents');
select pg_temp.check((select count(*) from public.projects) = 1, 'member sees projects');
select pg_temp.check((select count(*) from public.document_types) = 1, 'member sees document types');
select pg_temp.check((select count(*) from public.subscriptions) = 1, 'member can read the plan');
select pg_temp.check((select count(*) from public.company_members) = 3, 'member sees the team');
select pg_temp.check((select count(*) from public.company_invites) = 0, 'member cannot see invites');
select pg_temp.check((select count(*) from public.company_activity) = 0, 'member cannot see the team log');

select pg_temp.check(
  pg_temp.affected($q$update public.contractor_documents set status = 'approved', expiry_date = current_date + 365
                      where id = '50000000-0000-4000-8000-0000000024a1'$q$) = 1,
  'member can review a document');
select pg_temp.check(
  pg_temp.affected($q$update public.contractors set status = 'approved' where id = '30000000-0000-4000-8000-0000000024a1'$q$) = 1,
  'member can change a contractor''s status');
select pg_temp.must_fail(
  $q$update public.contractors set business_name = 'Renamed' where id = '30000000-0000-4000-8000-0000000024a1'$q$,
  'SUBBIES_FORBIDDEN', 'member cannot edit contractor details');
select pg_temp.check(
  pg_temp.affected($q$delete from public.contractors where id = '30000000-0000-4000-8000-0000000024a1'$q$) = 0,
  'member cannot delete a contractor');
select pg_temp.check(
  pg_temp.affected($q$update public.document_types set name = 'x' where id = '20000000-0000-4000-8000-0000000024a1'$q$) = 0,
  'member cannot change document types');
select pg_temp.check(
  pg_temp.affected($q$update public.companies set name = 'x' where id = '10000000-0000-4000-8000-0000000024a0'$q$) = 0,
  'member cannot change company settings');
select pg_temp.check(
  pg_temp.affected($q$update public.projects set name = 'x' where id = '40000000-0000-4000-8000-0000000024a1'$q$) = 0,
  'member cannot edit a project');
select pg_temp.must_fail($q$select public.create_document_type('New type', 12, '{30}')$q$, 'SUBBIES_FORBIDDEN', 'member cannot create a document type');
select pg_temp.must_fail($q$select public.create_project('New job', null, 'active', null, null)$q$, 'SUBBIES_FORBIDDEN', 'member cannot create a project');
select pg_temp.must_fail($q$select public.archive_contractor('30000000-0000-4000-8000-0000000024a1')$q$, 'SUBBIES_FORBIDDEN', 'member cannot archive');
select pg_temp.must_fail($q$select public.set_project_location('40000000-0000-4000-8000-0000000024a1', 'x', -27, 153, null, true)$q$, 'SUBBIES_FORBIDDEN', 'member cannot set the location');
select pg_temp.must_fail(
  $q$select public.create_company_invite('another@example.test', 'member', encode(sha256('m'::bytea), 'hex'))$q$,
  'SUBBIES_FORBIDDEN', 'member cannot invite');
select pg_temp.must_fail($q$select * from public.list_company_members()$q$, 'SUBBIES_FORBIDDEN', 'member cannot list the team with emails');
select pg_temp.must_fail(
  $q$select public.remove_company_member((select id from public.company_members where role = 'manager'))$q$,
  'SUBBIES_FORBIDDEN', 'member cannot remove anyone');

-- What a member can do.
select public.create_contractor('Member Added', null, 'added@example.test', null, null, array['20000000-0000-4000-8000-0000000024a1']::uuid[]);
select * from public.add_project_photo('40000000-0000-4000-8000-0000000024a1',
  '10000000-0000-4000-8000-0000000024a0/40000000-0000-4000-8000-0000000024a1/m.webp',
  '10000000-0000-4000-8000-0000000024a0/40000000-0000-4000-8000-0000000024a1/m-thumb.webp', 'm.jpg', 1000);
-- (0027: the server stores photo files after re-encoding; signed-in users
-- can't upload into the bucket directly.)
reset role;
insert into storage.objects (bucket_id, name) values ('project-photos', '10000000-0000-4000-8000-0000000024a0/40000000-0000-4000-8000-0000000024a1/m.webp');
set local role authenticated;
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'project-photos') = 1, 'member can read the company photo folder');
select pg_temp.must_fail(
  $q$insert into storage.objects (bucket_id, name) values ('project-photos', '10000000-0000-4000-8000-0000000024b0/40000000-0000-4000-8000-0000000024b1/x.webp')$q$,
  'row-level security', 'member cannot write to another company''s folder');
insert into public.contractor_notes (company_id, contractor_id, author_id, body)
values ('10000000-0000-4000-8000-0000000024a0', '30000000-0000-4000-8000-0000000024a1', '00000000-0000-4000-8000-0000000024c1', 'Called them');
select pg_temp.check(
  pg_temp.affected($q$delete from public.contractor_notes where body = 'Called them'$q$) = 1,
  'member can delete their own note');
select pg_temp.must_fail(
  $q$insert into public.companies (user_id, name) values ('00000000-0000-4000-8000-0000000024c1', 'My own company')$q$,
  'SUBBIES_ALREADY_MEMBER', 'a member cannot start a second company');

-- Cross-company isolation ------------------------------------------------------------------
select pg_temp.check(
  (select count(*) from public.contractors where company_id = '10000000-0000-4000-8000-0000000024b0') = 0,
  'member cannot see company B');
select pg_temp.as_user('00000000-0000-4000-8000-0000000024b0');
select pg_temp.check((select count(*) from public.company_members) = 1, 'B sees only its own team');
select pg_temp.check((select count(*) from public.company_invites) = 0, 'B cannot see A''s invites');
select pg_temp.check((select count(*) from public.contractors) = 1 and (select count(*) from public.contractor_documents) = 0, 'B sees only its own records');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'project-photos') = 0, 'B cannot see A''s photo files');
select pg_temp.must_fail(
  $q$select public.remove_company_member((select id from public.company_members limit 1 offset 0))$q$,
  'SUBBIES_CANNOT_CHANGE_OWNER', 'B can only touch its own team (and never its owner)');
-- Starter is 1 seat: the owner fills it.
select pg_temp.must_fail(
  $q$select public.create_company_invite('helper@example.test', 'member', encode(sha256('b'::bytea), 'hex'))$q$,
  'SUBBIES_LIMIT_REACHED', 'Starter has no free seat');

-- Manager permissions -----------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c2');
select pg_temp.check(public.subbies_caller_role() = 'manager', 'manager role resolves');
select public.create_document_type('Licence', 12, '{30}');
select pg_temp.check(
  pg_temp.affected($q$update public.companies set phone = '0400000000' where id = '10000000-0000-4000-8000-0000000024a0'$q$) = 1,
  'manager can change company settings');
select pg_temp.check((select count(*) from public.list_company_members()) = 3, 'manager can list the team');
select pg_temp.must_fail(
  $q$select public.remove_company_member((select id from public.company_members where role = 'owner'))$q$,
  'SUBBIES_CANNOT_CHANGE_OWNER', 'manager cannot remove the owner');
select pg_temp.must_fail(
  $q$select public.change_member_role((select id from public.company_members where role = 'owner'), 'member')$q$,
  'SUBBIES_CANNOT_CHANGE_OWNER', 'manager cannot change the owner');
select public.change_member_role((select id from public.company_members where user_id = '00000000-0000-4000-8000-0000000024c1'), 'manager');
select public.change_member_role((select id from public.company_members where user_id = '00000000-0000-4000-8000-0000000024c1'), 'member');
select pg_temp.must_fail(
  $q$update public.companies set user_id = '00000000-0000-4000-8000-0000000024c2' where id = '10000000-0000-4000-8000-0000000024a0'$q$,
  'permission denied', 'the owner column cannot be changed');

-- Removing a member cuts access at once ----------------------------------------------------
select public.remove_company_member((select id from public.company_members where user_id = '00000000-0000-4000-8000-0000000024c1'));
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c1');
select pg_temp.check(public.subbies_caller_company() is null, 'removed member has no company');
select pg_temp.check((select count(*) from public.contractors) = 0, 'removed member sees no contractors');
select pg_temp.check((select count(*) from public.contractor_documents) = 0, 'removed member sees no documents');
select pg_temp.check((select count(*) from public.companies) = 0, 'removed member sees no company');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'project-photos') = 0, 'removed member sees no photo files');
select pg_temp.check(
  pg_temp.affected($q$update public.contractor_documents set status = 'rejected' where id = '50000000-0000-4000-8000-0000000024a1'$q$) = 0,
  'removed member cannot review');
select pg_temp.must_fail(
  $q$select public.create_contractor('Late', null, 'late@example.test', null, null, '{}'::uuid[])$q$,
  'SUBBIES_NO_COMPANY', 'removed member cannot add contractors');

-- Seats: Business is 5. Owner + manager = 2, so three invites fill it. ----------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000024a0');
select public.create_company_invite('one@example.test', 'member', pg_temp.h('tok-1'));
select public.create_company_invite('two@example.test', 'member', pg_temp.h('tok-2'));
select public.create_company_invite('three@example.test', 'member', pg_temp.h('tok-3'));
select pg_temp.must_fail(
  $q$select public.create_company_invite('six@example.test', 'member', encode(sha256('6'::bytea), 'hex'))$q$,
  'SUBBIES_LIMIT_REACHED', 'the 6th seat on Business is refused');
select public.revoke_company_invite((select id from public.company_invites where email = 'three@example.test'));
select public.create_company_invite('six@example.test', 'member', pg_temp.h('tok-6'));
select pg_temp.check(true, 'revoking an invite frees its seat');

-- Revoked and expired invites cannot be used.
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c3');
reset role;
update auth.users set email = 'three@example.test' where id = '00000000-0000-4000-8000-0000000024c3';
set local role authenticated;
select pg_temp.must_fail($q$select public.accept_company_invite('tok-3')$q$, 'SUBBIES_INVITE_REVOKED', 'revoked invite refused');
reset role;
update public.company_invites set expires_at = now() - interval '1 minute' where email = 'two@example.test';
update auth.users set email = 'two@example.test' where id = '00000000-0000-4000-8000-0000000024c3';
set local role authenticated;
select pg_temp.must_fail($q$select public.accept_company_invite('tok-2')$q$, 'SUBBIES_INVITE_EXPIRED', 'expired invite refused');

-- An expired invite no longer holds a seat; resending re-checks seats.
select pg_temp.as_user('00000000-0000-4000-8000-0000000024a0');
select public.create_company_invite('seven@example.test', 'member', pg_temp.h('tok-7'));
select pg_temp.must_fail(
  $q$select * from public.resend_company_invite((select id from public.company_invites where email = 'two@example.test'), encode(sha256('r'::bytea), 'hex'))$q$,
  'SUBBIES_LIMIT_REACHED', 'resending an expired invite needs a free seat');
select public.revoke_company_invite((select id from public.company_invites where email = 'seven@example.test'));
select pg_temp.check(
  (select email from public.resend_company_invite((select id from public.company_invites where email = 'two@example.test'), pg_temp.h('tok-2b'))) = 'two@example.test',
  'resend gives a new token and 7 days');
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c3');
select pg_temp.must_fail($q$select public.accept_company_invite('tok-2')$q$, 'SUBBIES_INVITE_INVALID', 'the old token stops working after a resend');
select pg_temp.check(public.accept_company_invite('tok-2b') = '10000000-0000-4000-8000-0000000024a0', 'the new token works');

-- Unconfirmed email, and an owner of another company.
reset role;
insert into public.company_invites (company_id, email, role, token_hash)
values ('10000000-0000-4000-8000-0000000024a0', 'unconfirmed@example.test', 'member', encode(sha256(convert_to('tok-u', 'UTF8')), 'hex')),
       ('10000000-0000-4000-8000-0000000024a0', 'owner-b@example.test', 'member', encode(sha256(convert_to('tok-b', 'UTF8')), 'hex'));
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c4');
select pg_temp.must_fail($q$select public.accept_company_invite('tok-u')$q$, 'SUBBIES_EMAIL_UNCONFIRMED', 'unconfirmed email refused');
select pg_temp.as_user('00000000-0000-4000-8000-0000000024b0');
select pg_temp.must_fail($q$select public.accept_company_invite('tok-b')$q$, 'SUBBIES_ALREADY_MEMBER', 'an owner of another company is refused');

-- Downgrade. 0027 changed this: members over the new seat limit are paused
-- (no company) until a seat frees up or the plan goes back up; the owner
-- keeps access. No new invites either way. ---------------------------------------------
reset role;
update public.subscriptions set plan = 'starter' where company_id = '10000000-0000-4000-8000-0000000024a0';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000024c2');
select pg_temp.check((select count(*) from public.contractors) = 0, 'members over the seat limit are paused after a downgrade');
select pg_temp.as_user('00000000-0000-4000-8000-0000000024a0');
select pg_temp.check((select count(*) from public.contractors) >= 1, 'the owner keeps access after a downgrade');
select pg_temp.must_fail(
  $q$select public.create_company_invite('eight@example.test', 'member', encode(sha256('8'::bytea), 'hex'))$q$,
  'SUBBIES_LIMIT_REACHED', 'no new invites while over the cap');

-- The old owner-only path still works. --------------------------------------------------------
reset role;
update public.subscriptions set plan = 'business' where company_id = '10000000-0000-4000-8000-0000000024a0';
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000024a0');
select public.create_project('Owner job', null, 'active', null, null);
select pg_temp.check(
  pg_temp.affected($q$update public.contractors set business_name = 'Sparky A Pty Ltd' where id = '30000000-0000-4000-8000-0000000024a1'$q$) = 1,
  'owner can edit contractor details');
select pg_temp.check(
  pg_temp.affected($q$delete from public.projects where name = 'Owner job'$q$) = 1,
  'owner can delete a project');

-- Team log ---------------------------------------------------------------------------------
select pg_temp.check(
  (select count(distinct event_type) from public.company_activity
    where event_type in ('member_invited', 'member_joined', 'member_removed', 'role_changed', 'invite_revoked')) = 5,
  'every team event is recorded');
select pg_temp.check(
  (select bool_and(actor_user_id is not null) from public.company_activity),
  'team events record who did them');

reset role;
select ' 0024 tests: all passed' as result;
rollback;
