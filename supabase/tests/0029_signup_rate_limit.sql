-- Subbies: tests for migration 0029 (signup rate limit)
-- ---------------------------------------------------------------------------
-- Run AFTER 0029, as postgres. One transaction, rolled back at the end.
-- Success: the last line reads "0029 tests: all passed".
-- ---------------------------------------------------------------------------
\set ON_ERROR_STOP on
begin;

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if;
end $$;

create function pg_temp.signup(ip text) returns jsonb language sql as $$
  select public.subbies_before_user_created(jsonb_build_object(
    'metadata', jsonb_build_object('name', 'before-user-created', 'ip_address', ip),
    'user', jsonb_build_object('email', 'someone@example.test')))
$$;

-- 10,000 signups from one address: 20 get through.
create temp table attack on commit drop as
  select pg_temp.signup('203.0.113.7') as r from generate_series(1, 10000);
select pg_temp.check((select count(*) from attack where r = '{}'::jsonb) = 20, 'exactly 20 of 10,000 allowed');
select pg_temp.check((select count(*) from attack where (r -> 'error' ->> 'http_code')::int = 429) = 9980, 'the rest get a 429');

select pg_temp.check(pg_temp.signup('203.0.113.8') = '{}'::jsonb, 'another address is not affected');

-- Hopping around inside one IPv6 network doesn't help.
select pg_temp.check((select count(*) from generate_series(1, 100) g
  where pg_temp.signup('2001:db8:1:2::' || to_hex(g)) = '{}'::jsonb) = 20, 'an IPv6 /64 counts as one network');
select pg_temp.check(pg_temp.signup('2001:db8:1:3::1') = '{}'::jsonb, 'the next IPv6 network is not affected');

-- It opens again after an hour.
update public.rate_limit_hits set created_at = now() - interval '61 minutes' where bucket = 'signup';
select pg_temp.check(pg_temp.signup('203.0.113.7') = '{}'::jsonb, 'allowed again after an hour');

-- Fails open on anything odd.
select pg_temp.check(public.subbies_before_user_created('{}'::jsonb) = '{}'::jsonb, 'no address: allowed');
select pg_temp.check(pg_temp.signup('not an address') = '{}'::jsonb, 'unreadable address: allowed');

select pg_temp.check(not exists (select 1 from public.rate_limit_hits where key like '%203.0.113%'), 'addresses are stored hashed');

select pg_temp.check(not has_function_privilege('anon', 'public.subbies_before_user_created(jsonb)', 'execute'), 'anon cannot call it');
select pg_temp.check(not has_function_privilege('authenticated', 'public.subbies_before_user_created(jsonb)', 'execute'), 'signed-in users cannot call it');
select pg_temp.check(not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin')
  or has_function_privilege('supabase_auth_admin', 'public.subbies_before_user_created(jsonb)', 'execute'), 'Supabase Auth can call it');

rollback;
select '0029 tests: all passed';
