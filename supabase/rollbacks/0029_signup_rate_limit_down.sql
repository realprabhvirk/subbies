-- Rollback for 0029. FIRST switch the hook off in the Supabase dashboard
-- (Authentication > Hooks > Before User Created), or every signup will fail
-- because the function it calls is gone.
begin;
drop function if exists public.subbies_before_user_created(jsonb);
commit;
