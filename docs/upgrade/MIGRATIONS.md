# Subbies upgrade: migrations

From 0024, Claude applies a migration to production with the Supabase MCP `apply_migration`, only after Mr Virk replies yes to that specific migration, then runs its verification query and reports the result. Production data is never changed by hand. 0021–0023 were applied in the SQL editor; 0023 was re-applied with the MCP on 2026-12-06, after it was found missing from the live project.

| # | File | Phase | Apply before |
|---|---|---|---|
| 0021 | `supabase/migrations/0021_plan_foundation_and_archiving.sql` | 1 | Merging Phase 1 |
| 0022 | `supabase/migrations/0022_project_workspace.sql` | 2 | Merging Phase 2 (after 0021) |
| 0023 | `supabase/migrations/0023_project_location_and_photos.sql` | 3 | Merging Phase 3 (after 0022) |
| 0024 | `supabase/migrations/0024_team_members.sql` | 5 | Merging Phase 5 (after 0023) |
| 0025 | `supabase/migrations/0025_security_sweep.sql` | Security sweep | After the sweep's app code is live (after 0024). Applied 2026-12-10 |
| 0026 | `supabase/migrations/0026_document_type_number_checks.sql` | Security audit (PR #16) | Any time after 0025. Check it's applied before 0027 |
| 0027 | `supabase/migrations/0027_audit_integrity_and_plan_enforcement.sql` | Deep audit fixes | AFTER the matching app code is live (after 0026) |

## 0021: plan foundation and contractor archiving

**What it does**

1. Adds `contractors.archived_at timestamptz null`, plus a partial index on live contractors.
2. `subbies_plan_limit`: Starter projects go from 0 to 1. Business and Pro are unchanged.
3. `subbies_assert_can_add`: counts only live contractors (`archived_at is null`) and open projects (`status <> 'completed'`), per D8.
4. New RPCs `archive_contractor(uuid)` and `restore_contractor(uuid)`. They're `security definer`, find the caller's company themselves, are granted to `authenticated` only, and restore re-checks the plan limit under the same lock as a create. `archived_at` is not in the column grant, so these RPCs are the only way to change it.
5. `assign_project_contractor` rejects archived contractors.
6. Trigger `projects_reopen_guard`: moving a project out of `completed` re-checks the project limit, so completing and reopening can't bypass it.

**Apply order:** after 0020 (Parts A and B). **Apply before merging Phase 1 to `main`**, because the Phase 1 code reads `archived_at`. It's safe to apply before the code ships: the deployed code never touches `archived_at`, and every limit change only loosens. One edge case: a Starter company that was downgraded and has completed projects can't reopen one past the new limit of 1. That's intended.

**Idempotent:** yes (`if not exists`, `create or replace`, `drop trigger if exists`). Tested twice in a row on a local Postgres 16 replica with 20 behaviour checks (limits, archive/restore, cross-company, anon, lapsed access, reopen guard).

**Verification query** (expect `1 | 3 | 1 | 1`):

```sql
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'contractors' and column_name = 'archived_at') as archived_col,
  (select count(*) from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('archive_contractor', 'restore_contractor', 'subbies_projects_reopen_guard')) as functions,
  (select count(*) from pg_trigger where tgname = 'projects_reopen_guard') as trigger,
  public.subbies_plan_limit('starter', 'projects') as starter_projects;
```

**Rollback** (only if needed; it puts back the 0020 behaviour and keeps the column so no data is lost):

```sql
drop trigger if exists projects_reopen_guard on public.projects;
drop function if exists public.subbies_projects_reopen_guard();
drop function if exists public.archive_contractor(uuid);
drop function if exists public.restore_contractor(uuid);
-- Then re-run the subbies_plan_limit, subbies_assert_can_add and
-- assign_project_contractor definitions from 0020 Part A.
-- Leave contractors.archived_at in place (dropping it would lose archive state).
```

## 0022: project workspace

**What it does**

1. Adds unique indexes on `(id, company_id)` for projects, document types and contractors. These are needed for the composite foreign keys.
2. `project_requirements`: which document types a project needs, whether each is mandatory, and an optional minimum number of days it must stay valid.
   - Composite FKs stop a row mixing companies.
   - A document type that's in use can't be deleted. The FK is NO ACTION, so deleting a whole company still cascades.
   - RLS allows company SELECT only.
3. `project_activity`: the append-only audit log.
   - Company SELECT only. No UPDATE or DELETE for anyone, including the service role.
   - Event types are checked.
   - A unique index makes `document_expired` once per project and document, so the daily job can re-run safely.
4. `project_contractor_status`: the last known status per project and contractor. It's server-only, with no client access at all.
5. `subbies_plan_has_feature` / `subbies_company_has_feature`. These hold the plan feature gates in SQL, between `PLAN_FEATURES_BEGIN/END` markers. A test checks them against `FEATURE_MIN_PLAN` in TypeScript.
6. Functions:
   - **Activity:** `record_project_activity` and `record_contractor_activity` for signed-in users. These refuse system-only event types. The `subbies_*` versions are service role only.
   - **Requirements:** `add_project_requirement` and `update_project_requirement` require Business or above. `remove_project_requirement` works on any plan, since removing only relaxes compliance.
   - **Status:** `sync_project_statuses`, plus `subbies_sync_project_statuses` for the service role. It records `compliance_status_changed` only on a real change. The first time a pair is seen it's stored silently, so no history is invented.

**Apply order:** after 0021. **Apply before merging Phase 2.**
- It's safe to apply before the code ships: it only adds things, and the deployed code never reads the new tables.
- If the Phase 2 code ships before 0022, it degrades rather than breaks. Activity and status writes become silent no-ops, and requirements read as empty (basic mode).

**Idempotent:** yes (`if not exists`, `create or replace`, `drop policy if exists`). Applied twice in a row on a local Postgres 16 replica. `supabase/tests/0022_project_workspace.sql` passes 40-plus checks, and the 0020 and 0021 tests still pass afterwards.

**Verification query** (expect `3 | 3 | 9 | true | false`):

```sql
select
  (select count(*) from information_schema.tables
    where table_schema = 'public'
      and table_name in ('project_requirements', 'project_activity', 'project_contractor_status')) as tables,
  (select count(*) from pg_indexes
    where schemaname = 'public'
      and indexname in ('projects_id_company_uniq', 'document_types_id_company_uniq', 'contractors_id_company_uniq')) as uniq_indexes,
  (select count(*) from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('subbies_plan_has_feature', 'subbies_company_has_feature', 'subbies_insert_project_activity',
                      'record_project_activity', 'subbies_record_contractor_activity', 'record_contractor_activity',
                      'add_project_requirement', 'update_project_requirement', 'remove_project_requirement')) as functions,
  public.subbies_plan_has_feature('business', 'requirements') as business_has_requirements,
  public.subbies_plan_has_feature('starter', 'requirements') as starter_has_requirements;
```

**Rollback** (drops Phase 2 data: requirements, activity and the status ledger; only if really needed):

```sql
drop function if exists public.sync_project_statuses(jsonb);
drop function if exists public.subbies_sync_project_statuses(uuid, jsonb, uuid);
drop function if exists public.subbies_status_label(text);
drop function if exists public.remove_project_requirement(uuid);
drop function if exists public.update_project_requirement(uuid, boolean, integer);
drop function if exists public.add_project_requirement(uuid, uuid, boolean, integer);
drop function if exists public.record_contractor_activity(uuid, text, text, uuid, jsonb);
drop function if exists public.subbies_record_contractor_activity(uuid, uuid, text, text, uuid, uuid, jsonb);
drop function if exists public.record_project_activity(uuid, text, text, uuid, uuid, jsonb);
drop function if exists public.subbies_insert_project_activity(uuid, uuid, text, text, uuid, uuid, uuid, jsonb);
drop function if exists public.subbies_company_has_feature(uuid, text);
drop function if exists public.subbies_plan_has_feature(text, text);
drop table if exists public.project_contractor_status;
drop table if exists public.project_activity;
drop table if exists public.project_requirements;
-- The three (id, company_id) unique indexes are harmless to keep.
```

## 0023: project location and jobsite photos

**What it does**

1. `projects` gets optional `location_address`, `latitude`, `longitude` (numeric 9,6), `location_place_id` and `location_is_manual`. Range checks, a both-or-neither check, and length checks are added via guarded `DO` blocks.
2. `set_project_location` / `clear_project_location`: the only way to write the location (the column grant is unchanged). Both record `location_changed`.
3. `project_photos`:
   - `unique (project_id, position)` (deferrable) with `position between 1 and 3`, so a 4th photo is refused by the database even when uploads race;
   - paths must sit under `{company_id}/{project_id}/`;
   - WebP only, 5 MB max;
   - RLS allows company SELECT only.
4. `add_project_photo` (lowest free slot, retries on a race), `replace_project_photo`, `delete_project_photo` (these two return the old paths) and `move_project_photo` (swaps in one statement). Each records its photo event.
5. A private `project-photos` bucket (5 MB, `image/webp`). Storage policies limit authenticated read, insert and delete to objects whose first folder is the caller's company id.

**Apply order:** after 0022. **Apply before merging Phase 3.**
- It's safe to apply before the code ships: everything is additive and the deployed code doesn't use any of it.
- If the Phase 3 code ships first, location and photos simply don't appear (separate queries that fail soft), and the sweep skips.

**Tests:**
- Applied twice in a row on the local Postgres 16 replica.
- `supabase/tests/0023_project_location_and_photos.sql` passes. It covers location validation, the 3-slot cap, move/replace/delete, cross-company access and the Storage policies.
- A real-parallel race (20 simultaneous uploads into an empty project) produced exactly slots 1, 2 and 3, and 17 refusals.

**Verification query** (expect `5 | 1 | 6 | false | 3`):

```sql
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'projects'
      and column_name in ('location_address', 'latitude', 'longitude', 'location_place_id', 'location_is_manual')) as location_cols,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'project_photos') as photos_table,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('set_project_location', 'clear_project_location', 'add_project_photo',
                    'replace_project_photo', 'delete_project_photo', 'move_project_photo')) as functions,
  (select public from storage.buckets where id = 'project-photos') as bucket_public,
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
    and policyname like 'project photos own company%') as storage_policies;
```

**Rollback** (drops photos rows; delete the bucket's files in the dashboard first if you want them gone):

```sql
drop policy if exists "project photos own company read" on storage.objects;
drop policy if exists "project photos own company insert" on storage.objects;
drop policy if exists "project photos own company delete" on storage.objects;
drop function if exists public.move_project_photo(uuid, integer);
drop function if exists public.delete_project_photo(uuid);
drop function if exists public.replace_project_photo(uuid, text, text, text, integer);
drop function if exists public.add_project_photo(uuid, text, text, text, integer);
drop function if exists public.clear_project_location(uuid);
drop function if exists public.set_project_location(uuid, text, numeric, numeric, text, boolean);
drop table if exists public.project_photos;
-- The location columns are nullable and harmless to keep.
```


## 0024: team members

**What it does**

1. **`company_members`** holds `owner`, `manager` or `member`.
   - Unique on `(company_id, user_id)` and on `user_id`: one company per user.
   - One owner per company.
   - Backfills an owner row for every company. A trigger adds one for each new company, and refuses a user who already belongs to a company.
2. **`company_invites`** stores only the sha256 hex of the token.
   - Invites last 7 days, are single use and can be revoked.
   - Only one open invite per company per email.
3. **`company_activity`** logs member_invited, member_joined, member_removed, role_changed and invite_revoked, with the acting user.
4. **Membership helpers:**
   - `subbies_caller_company()` resolves through membership. It falls back to `companies.user_id` only if an owner's row is somehow missing.
   - `subbies_caller_role()` and `subbies_caller_is_manager()` are new.
   - All three are executable by `authenticated`, because policies call them.
5. **Policies:** all 30 RLS and Storage policies use membership instead of `companies.user_id = auth.uid()`.
   - **Owner or manager only:** company update, contractor delete, document types, projects, project contractors.
   - **Members:** review documents, change a contractor's status, notes (delete your own), photos.
   - A trigger stops members editing a contractor's details.
   - The owner column on `companies` is no longer updatable from the API.
6. **Role checks:** the ten setup RPCs check for owner or manager (`SUBBIES_FORBIDDEN`): document types, projects, assignments, requirements, location, archive and restore.
7. **Seats:**
   - `subbies_plan_limit` has seats: starter 1, business 5, pro 20.
   - `subbies_assert_can_add('seats')` counts members plus open, unexpired invites, under the existing per-company lock.
   - `team` moves to Business in `subbies_plan_has_feature`.
8. **RPCs:**
   - `create_company_invite`, `resend_company_invite`, `revoke_company_invite`, `accept_company_invite`, `remove_company_member`, `change_member_role` and `list_company_members`.
   - `accept_company_invite` checks: valid hash, unexpired, unrevoked, single use, email matches, email confirmed, user not already in a company, company has access.

**Backward compatible:** the code deployed before Phase 5 keeps working after this is applied.
- Owners have membership rows and pass every role check.
- `companies.user_id` is unchanged.
- The 0020–0023 SQL tests pass with 0024 applied.

**Apply order:** after 0023. Apply before merging Phase 5 to `main`; the Phase 5 code needs these tables and RPCs.

**Idempotent:** yes. Tested twice in a row on a local Postgres 16 replica. Its policy, function and column hashes matched the live project before 0024.

**Tests:**
- `supabase/tests/0024_team_members.sql`: about 90 checks covering roles, refusals, isolation, removal, seats, expiry, revoke, single use, downgrade, storage and the owner-only path.
- `supabase/tests/0024_team_members_race.sh`: 20 parallel invites against 5 seats. Exactly 4 succeed.

**Verification query** (expect `t | t | t | 3 | 33 | 0 | t | 5 | 20 | business_team=t`):

```sql
select
  to_regclass('public.company_members') is not null as members_table,
  to_regclass('public.company_invites') is not null as invites_table,
  to_regclass('public.company_activity') is not null as activity_table,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
    and proname in ('subbies_caller_company', 'subbies_caller_role', 'subbies_caller_is_manager')) as caller_helpers,
  (select count(*) from pg_policies where schemaname in ('public', 'storage')) as policies,
  (select count(*) from public.companies c
    where not exists (select 1 from public.company_members m where m.company_id = c.id and m.role = 'owner')) as companies_without_owner_row,
  (select count(*) from pg_policies where schemaname in ('public', 'storage')
    and coalesce(qual, '') || coalesce(with_check, '') ~* 'user_id') = 1 as only_insert_policy_uses_user_id,
  public.subbies_plan_limit('business', 'seats') as business_seats,
  public.subbies_plan_limit('pro', 'seats') as pro_seats,
  'business_team=' || public.subbies_plan_has_feature('business', 'team') as team_on_business;
```

**Applied to production:** 2026-12-06, with the Supabase MCP after Mr Virk's yes. The verification query returned every expected value: 2 companies, 2 owner rows, 0 without one; 33 policies; seats 1, 5 and 20; `team` on Business but not Starter; both triggers present; anon can't accept invites; the owner column isn't updatable. Afterwards the live schema's column, function, policy and policy-expression hashes matched the tested local replica exactly.

**Rollback:** `supabase/rollbacks/0024_team_members_down.sql`.
- One transaction. It drops the team tables (members, invites, team log) and puts back the exact pre-0024 policies, function bodies and grants.
- Tested: after 0024 and then the rollback, the schema hashes match the pre-0024 database, and the 0020–0023 SQL tests pass.
- Only owners keep access afterwards. No company data is touched.

## 0025: security sweep

**What it does**

1. **Only owners and managers can delete compliance documents** (`contractor_documents` and `contractor_document_files`). The old "ALL" policies let any team member delete them through the API. Select, insert and update are unchanged, so members still request, review, approve and reject.
2. **Notifications:** team members can only change `read_at`. Before, any member could rewrite an alert's text for the whole team.
3. **`companies.name` is capped at 200 characters** (`NOT VALID`: existing rows aren't re-checked). Signup inserts the company from the browser, so the app's 120-character limit could be skipped, and the name goes out in emails.

**Before you apply:** the matching app code must be live. Members' archive and resend clean-ups now delete server-side (`lib/contractors/discard-created-requests.ts`). Applying 0025 before that code only affects a failed archive or resend by a member, which would leave one extra "requested" row.

**Tests:** `supabase/tests/0025_security_sweep.sql` (fails on the 0024 schema, passes on 0025). Rollback: `supabase/rollbacks/0025_security_sweep_down.sql`, verified to restore the 0024 policies and grants exactly.

**Verify (read-only):**

```sql
select
  (select count(*) from pg_policies where tablename = 'contractor_documents' and cmd = 'DELETE' and qual like '%subbies_caller_is_manager%') as documents_delete_managers_only,
  (select count(*) from pg_policies where tablename = 'contractor_document_files' and cmd = 'DELETE' and qual like '%subbies_caller_is_manager%') as files_delete_managers_only,
  (select count(*) from pg_policies where tablename in ('contractor_documents', 'contractor_document_files') and cmd = 'ALL') as old_all_policies,
  has_column_privilege('authenticated', 'public.notifications', 'message', 'UPDATE') as members_can_edit_message,
  has_column_privilege('authenticated', 'public.notifications', 'read_at', 'UPDATE') as members_can_mark_read,
  (select count(*) from pg_constraint where conname = 'companies_name_length') as name_cap;
-- Expect: 1 | 1 | 0 | false | true | 1
```

**Applied to production: 2026-12-10**, by Claude through the Supabase connector after your yes, right after the app code was merged to `main`.
- Before: both old ALL policies present, members could edit notification text, no name cap, longest company name 17 characters.
- After: `1 | 1 | 0 | false | true | 1`, 8 document policies, data unchanged (4 documents, 2 companies).
- The live policy fingerprint matches the tested local copy exactly (`a9eea9b1…`).



## 0027: audit-trail integrity, document integrity, plan enforcement

**What it does**

1. **Audit log can't be forged.** `authenticated` loses EXECUTE on `record_project_activity`, `record_contractor_activity` and `sync_project_statuses`. The app records activity server-side (service role) with the real actor (`lib/projects/activity-server.ts`, `lib/projects/after-change.ts`).
2. **Document records can't be faked.** Trigger `contractor_documents_api_guard` (SECURITY INVOKER, only checks `current_user = 'authenticated'`):
   - INSERT must be a plain `requested` row: no file, expiry, review, consent stamp, or another company's document type.
   - UPDATE must be a real review step: `uploaded -> approved/rejected` (approve needs an expiry), `requested <-> revoked`, or back to `requested` once the files are gone. `file_url` and `replaces_document_id` can only be cleared.
   - `contractor_document_files`: INSERT and UPDATE revoked from `authenticated`. Only the contractor upload flow (service role) writes them. Managers can still delete them.
3. **Seats after a downgrade.** `subbies_caller_company()` only resolves for a member who holds a seat. The owner always does. Others rank managers first, then earliest to join. An unknown or missing plan restricts nobody. `my_team_seat()` lets the dashboard explain the pause. `list_company_members()` gains `has_seat`. `accept_company_invite` checks free seats.
4. **Plan gating in SQL.**
   - `project_activity` is readable only with `activityView` (Business and up).
   - Every write policy on company data needs live access (trialing, active, past_due), via the new `subbies_caller_has_access()`.
   - `archive_contractor`, `clear_project_location`, `delete_project_photo` and `move_project_photo` check access too.
   - Reads are unchanged.
5. **No raw jobsite photos.** The Storage insert policy on `project-photos` is dropped. The server uploads after re-encoding. Deletes need live access.
6. **Trial ledger.** Canonical Gmail keys are added beside existing `used_trial_emails` rows. Nothing is removed.

**Apply order:** 0026 first, if it isn't on production yet. Then merge and deploy the app code. Then 0027. Merging does not run migrations.
- The old code calls the revoked functions: activity stops being recorded, silently, never an error.
- The old code also uploads photos through the dropped policy: jobsite photo uploads fail until the new code is live.

**Idempotent:** yes. Each migration applied twice in a row on a local Postgres 16 stand-in (`supabase/tests/local/run.sh`).

**Tests:**
- `supabase/tests/0027_audit_integrity_and_plan_enforcement.sql`: fails on the 0026 schema (first failure: "member cannot call record_project_activity"), passes on 0027.
- The 0020, 0022, 0023, 0024 and 0025 test files were updated only where 0027 deliberately changes behaviour. Each edit is commented in the file.
- Rollback `supabase/rollbacks/0027_audit_integrity_and_plan_enforcement_down.sql`: verified locally (main's own 0024/0025 tests pass again after it, and 0027 re-applies cleanly).

**Verify (read-only):**

```sql
select
  has_function_privilege('authenticated', 'public.record_project_activity(uuid, text, text, uuid, uuid, jsonb)', 'execute') as can_forge_activity,
  (select count(*) from pg_trigger where tgname = 'contractor_documents_api_guard') as doc_guard,
  has_table_privilege('authenticated', 'public.contractor_document_files', 'insert') as files_insert,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('subbies_member_has_seat', 'my_team_seat', 'subbies_caller_has_access', 'subbies_caller_has_feature')) as functions,
  (select count(*) from pg_policies where schemaname = 'storage' and policyname = 'project photos own company insert') as raw_photo_uploads;
-- Expect: false | 1 | false | 4 | 0
```
