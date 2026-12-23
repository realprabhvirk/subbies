-- Rollback for 0026: removes the two CHECK constraints. Changes no rows.
begin;
alter table public.document_types drop constraint if exists document_types_duration_range;
alter table public.document_types drop constraint if exists document_types_reminder_days_range;
commit;
