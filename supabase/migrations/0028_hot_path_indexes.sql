-- Subbies: two indexes for the document and contractor lookups (December 2026)
-- ===========================================================================
-- Every dashboard page, the upload page and each status update look up
-- documents by contractor, but contractor_documents only had partial indexes
-- (archived rows, replacements), so Postgres read the whole table each time.
-- Row level security adds a second lookup to most of those queries, "which
-- contractors belong to my company", which only had an index for live ones.
--
-- 1. contractor_documents (contractor_id): the document lookups, and the
--    cascade when a contractor is deleted.
-- 2. contractors (company_id, id): the row level security lookup. id is
--    included so it is answered from the index alone; with company_id only,
--    Postgres still read the whole documents table for some queries.
--
-- This is for growth. With a handful of contractors and documents the whole
-- table fits in a page or two and nothing gets faster yet.
--
-- Plain CREATE INDEX, not CONCURRENTLY: CONCURRENTLY can't run inside a
-- transaction (the SQL editor and migrations use one) and can leave an
-- invalid index behind if it fails. The plain form blocks writes to the table
-- while it builds, about 0.1 s even at 100,000 documents. lock_timeout makes
-- it give up, changing nothing, rather than queue behind a long transaction.
--
-- Changes no rows, policies, grants or functions. Needs nothing from 0027:
-- runs the same with or without it. Idempotent. One transaction.
-- Rollback: supabase/rollbacks/0028_hot_path_indexes_down.sql
-- ===========================================================================
begin;

set local lock_timeout = '5s';

create index if not exists contractor_documents_contractor_idx
  on public.contractor_documents (contractor_id);

create index if not exists contractors_company_id_idx
  on public.contractors (company_id, id);

commit;
