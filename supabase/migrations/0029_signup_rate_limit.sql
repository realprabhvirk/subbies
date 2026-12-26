-- Subbies: limit how many accounts one network can create (December 2026)
-- ===========================================================================
-- Signups go from the browser straight to Supabase Auth, so nothing in the app
-- can limit them. Supabase allows about 30 signups per 5 minutes per IP
-- address, over 8,000 a day. This function is called by Supabase Auth before
-- each account is created and refuses more than 20 an hour from one network.
--
-- DOES NOTHING until it's switched on, after running this file:
--   Supabase dashboard > Authentication > Hooks > Before User Created >
--   Postgres function > public.subbies_before_user_created
-- Switch it OFF there BEFORE running the rollback, or every signup fails.
--
-- - One IPv6 customer usually has a whole /64 of addresses, so those count as
--   one network. IPv4 counts per address.
-- - The address is stored hashed, like every other key in rate_limit_hits, and
--   the daily job already clears rows older than a day.
-- - Fails open: if anything here goes wrong, the signup is allowed. A broken
--   limiter must never stop real customers signing up.
-- - Existing accounts, logins and password resets never pass through here.
--
-- Needs only 0020. Runs the same with or without 0027 and 0028. The app
-- doesn't call it. Changes no rows, tables or policies. Idempotent.
-- Rollback: supabase/rollbacks/0029_signup_rate_limit_down.sql
-- ===========================================================================
begin;

create or replace function public.subbies_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ip inet;
  network text;
begin
  ip := nullif(event -> 'metadata' ->> 'ip_address', '')::inet;
  if ip is null then
    return '{}'::jsonb;
  end if;
  network := case when family(ip) = 6 then host(network(set_masklen(ip, 64))) else host(ip) end;

  if public.check_rate_limit(
       'signup',
       encode(sha256(convert_to('signup:' || network, 'UTF8')), 'hex'),
       20,
       3600
     ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 429,
    'message', 'Too many new accounts from this network. Please wait an hour and try again.'
  ));
exception when others then
  raise warning 'subbies_before_user_created: allowing signup, limiter failed: %', sqlerrm;
  return '{}'::jsonb;
end;
$$;

revoke all on function public.subbies_before_user_created(jsonb) from public, anon, authenticated;

-- Supabase Auth's own database role. Always there on Supabase; a bare local
-- Postgres may not have it.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema public to supabase_auth_admin;
    grant execute on function public.subbies_before_user_created(jsonb) to supabase_auth_admin;
  end if;
end $$;

commit;
