-- Subbies: document type numbers are checked in the database (December 2026)
-- ===========================================================================
-- Owners and managers can UPDATE document_types.default_duration_months and
-- reminder_days straight through the API (column grant, 0020), which skips
-- the app's checks (1-120 months; at most 10 reminders, each 1-3650 days)
-- and the same checks in create_document_type. Through the API a manager
-- could save -5 months (every new expiry already in the past) or a reminder
-- schedule of thousands of negative days. Only their own company is
-- affected, and the reminder job already ignores days that aren't positive,
-- but the database now refuses those values outright.
--
-- NOT VALID: existing rows are not re-checked (nothing is rewritten and the
-- migration can't fail on old data); every new insert and update is.
-- Idempotent. One transaction. Rollback: supabase/rollbacks/0026_document_type_number_checks_down.sql
-- ===========================================================================
begin;

alter table public.document_types drop constraint if exists document_types_duration_range;
alter table public.document_types
  add constraint document_types_duration_range
  check (default_duration_months between 1 and 120) not valid;

alter table public.document_types drop constraint if exists document_types_reminder_days_range;
alter table public.document_types
  add constraint document_types_reminder_days_range
  check (
    reminder_days is null
    or (
      cardinality(reminder_days) <= 10
      and array_position(reminder_days, null) is null
      and 1 <= all (reminder_days)
      and 3650 >= all (reminder_days)
    )
  ) not valid;

commit;
