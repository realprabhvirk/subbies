-- Subbies: tests for migration 0026 (document type number checks)
-- ---------------------------------------------------------------------------
-- Run AFTER 0026, as a role that can write document_types (e.g. postgres in
-- the SQL editor). One transaction, rolled back at the end.
-- Success: the last line reads "0026 tests: all passed".
-- ---------------------------------------------------------------------------
\set ON_ERROR_STOP on
begin;

create function pg_temp.must_fail(stmt text, what text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when check_violation then
    return;
  end;
  raise exception 'FAILED: % (statement succeeded)', what;
end $$;

-- Any existing row to try updates against (skipped quietly with none).
create temp table t_dt as select id from public.document_types limit 1;

do $$
declare dt uuid := (select id from t_dt);
begin
  if dt is null then raise notice 'no document_types rows: update checks skipped'; return; end if;
  perform pg_temp.must_fail(format('update public.document_types set default_duration_months = -5 where id = %L', dt), 'negative months');
  perform pg_temp.must_fail(format('update public.document_types set default_duration_months = 0 where id = %L', dt), 'zero months');
  perform pg_temp.must_fail(format('update public.document_types set default_duration_months = 121 where id = %L', dt), 'over 120 months');
  perform pg_temp.must_fail(format('update public.document_types set reminder_days = ''{30,-1}'' where id = %L', dt), 'negative reminder day');
  perform pg_temp.must_fail(format('update public.document_types set reminder_days = ''{0}'' where id = %L', dt), 'zero reminder day');
  perform pg_temp.must_fail(format('update public.document_types set reminder_days = ''{3651}'' where id = %L', dt), 'reminder day over 3650');
  perform pg_temp.must_fail(format('update public.document_types set reminder_days = ''{1,2,3,4,5,6,7,8,9,10,11}'' where id = %L', dt), 'more than 10 reminders');
  perform pg_temp.must_fail(format('update public.document_types set reminder_days = ''{30,NULL}'' where id = %L', dt), 'null reminder day');
  -- Normal path: valid values still save.
  execute format('update public.document_types set default_duration_months = 12, reminder_days = ''{30,14,7}'' where id = %L', dt);
  execute format('update public.document_types set reminder_days = ''{}'' where id = %L', dt);
end $$;

select '0026 tests: all passed';
rollback;
