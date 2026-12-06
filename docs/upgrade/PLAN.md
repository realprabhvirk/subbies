# Subbies upgrade: Phase 0 audit

Read-only audit of `main` at `0b452e3` (2026-11-11), done before any Phase 1 code. Where the brief and the repo differ, the repo wins and the difference is listed under "Conflicts and resolutions".

## Stack

- Next.js 16.4.6 (App Router, `proxy.ts` instead of middleware), React 19.2.8, Tailwind v4 (single `@theme` in `app/globals.css`).
- `app/` and `lib/` at the repo root. No `src/`.
- Runtime deps: `@supabase/ssr`, `@supabase/supabase-js`, `lucide-react`, `next`, `react`, `react-dom`, `resend`, `stripe`. No zod, no sharp, no CSV parser, no chart, map or PDF library yet.
- Tests: `node --test` over `lib/**/*.test.ts` (368 passing at audit time). Server-module stubs in `lib/test-support/server-module-stubs.ts`, in-memory Supabase fake in `lib/test-support/fake-supabase.ts`.
- Crons (`vercel.json`): `/api/cron/trial-reminders` 09:00 UTC, `/api/cron/expiry-reminders` 21:00 UTC. `/api/cron/orphan-uploads` exists as a route.

## Premium UI

Merged to `main`. Use its primitives for all new UI: `PageHeader`, `SectionCard`, `StatTile`, `ListRow`/`RowList`, `ActionTile`, `IconDisc`, `DonutChart`, `StatusBadge`, `EmptyState`, `Skeleton`, `IconButton`, `Dialog`/`ConfirmDialog`, `Alert`, `Button`/`ButtonLink`, `Chip`. Tokens: `tile-*` colours, `text-card-title`/`page-title`/`hero`/`stat`, `rounded-card` (20px), `--page-padding`.

## Schema

Migrations live in `supabase/migrations/NNNN_snake_case.sql`, 0001 to 0020. **Next number: 0021.**

| Table | Notes |
|---|---|
| `companies` | One per user (`user_id`). No membership table yet (D5 adds `company_members`). |
| `subscriptions` | One per company. `plan` (`starter`/`business`/`pro`), `status` (`none`, `trialing`, `active`, `past_due`, `canceled`, `unpaid`, ...), Stripe ids, `trial_end`, `onboarding_completed_at`. |
| `contractors` | `status` (`pending`, `awaiting_review`, `approved`, `attention_required`, ...), `abn`. **No `archived_at` yet.** |
| `contractor_tokens` | Upload link token per contractor, `expires_at`. Fully revoked from `anon`/`authenticated`. |
| `contractor_documents` | `status` (`requested`, `uploaded`, `approved`, `rejected`, `revoked`), `expiry_date`, `archived_at` (history), `replaces_document_id` (pending replacement). |
| `contractor_document_files` | Multiple files per document (0011). Path ownership trigger (0016). |
| `contractor_notes` | Notes per contractor (0015). |
| `document_types` | Per company, `default_duration_months`, `reminder_days`. |
| `projects` | `name`, `address text` (free text, no lat/lng), `status` (`active`/`on_hold`/`completed`), `start_date`, `end_date`. |
| `project_contractors` | Assignment, soft remove via `removed_at`. Unique active pair. |
| `expiry_reminder_log`, `email_send_log`, `contractor_request_cooldowns`, `rate_limit_hits`, `trial_card_fingerprints` | Server-only bookkeeping. |

Storage: one private bucket `contractor-documents` (15 MB, PDF/JPEG/PNG/HEIC). Access is by short-lived signed URL only.

## RLS and write path

- Read policies: `company_id in (select id from public.companies where user_id = auth.uid())`, and child tables join through `contractors`/`projects`.
- Since 0020 Part B, signed-in users **cannot insert** into `contractors`, `document_types`, `projects`, `project_contractors`. Creates go through `SECURITY DEFINER` RPCs (`create_contractor`, `create_document_type`, `create_project`, `assign_project_contractor`) that resolve the caller's company themselves.
- Updates are column-limited: contractors `(business_name, contact_name, email, phone, trade, abn, status)`, projects `(name, address, status, start_date, end_date)`, document_types `(name, default_duration_months, reminder_days)`, project_contractors `(role_on_project, removed_at)`.
- Helper functions (all `security definer`, `search_path = ''`, revoked from client roles): `subbies_company_has_access` (`ACCESS_STATUSES` marker), `subbies_plan_limit` (`PLAN_LIMITS_BEGIN/END` markers), `subbies_caller_company`, `subbies_assert_can_add` (advisory lock per company, so parallel creates can't both take the last slot).
- `lib/billing/plan-limits-sql.test.ts` fails if the SQL limits drift from TypeScript.

## Billing and entitlements

- Plan config: `lib/billing/plans.ts` (`PLANS`, `PLAN_IDS`, `TRIAL_DAYS = 7`, `priceIdForPlan`, `planForPriceId`). Prices A$19/39/79. Price ids come from `STRIPE_PRICE_STARTER/BUSINESS/PRO`.
- Current limits: Starter 5 contractors / 7 doc types / **0 projects**; Business 25/15/10; Pro unlimited.
- Entitlement: `lib/billing/entitlements.ts` (`getEntitlement`, `checkResourceLimit`, `canAddContractor/DocumentType/Project`, `limitMessage`, `getUsageCounts`). `countResource` counts **every** row for the company.
- Access: trialing, active and past_due have access (`lib/billing/access-statuses.ts`). Lapsed accounts are soft-locked, not deleted.
- Enforcement points: TS pre-check in each create action (friendly message), then the SQL RPC (authoritative, race-safe). Pages call `canAdd*` to swap the "Add" button.
- Webhook: `app/api/webhooks/stripe/route.ts` handles `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `trial_will_end`, `invoice.payment_failed`, synced through `lib/billing/sync.ts`. One trial per card (`lib/billing/trial-card.ts`).
- Copy that renders plans: `/pricing`, landing page (`app/(marketing)/page.tsx`), `/onboarding` plan selection, settings billing panel (`PlanCards`), trial and webhook emails. All read `PLANS`. No hardcoded price or limit literals found outside `plans.ts` and migration 0020.
- Unmeasured claims: `/pricing` has a "Document storage" row ("Unlimited" on Pro, "Fair use" otherwise) and a fair-use footnote. `storageMarketing` exists in config but nothing measures storage.

## Contractors, reminders and token routes

- No archive. Only hard delete (with files) from the detail page `ConfirmDialog`.
- Lists: `app/dashboard/contractors/page.tsx` (filter chips via `lib/contractor-filter.ts`, buckets via `lib/dashboard-buckets.ts`), dashboard tiles (`app/dashboard/page.tsx`), project detail assigned list, contractor picker in `app/dashboard/projects/actions.ts`.
- Expiry reminders: `app/api/cron/expiry-reminders/route.ts` loads companies with access, then **all** their contractors, then approved documents nearing expiry.
- Token routes: `/onboard/[token]`. `lib/onboarding.ts` (`lookupToken`, `resolveOnboardingToken`, `getOnboardingContext`) validates the UUID and expiry, then uses the service-role client because there is no signed-in user. Unknown or expired tokens render `not-found.tsx`. There's an existing missing-column fallback pattern for deploys that land before a migration.

## Projects

- Pages: `/dashboard/projects`, `/dashboard/projects/[id]`, create and edit via actions. Status values `active`, `on_hold`, `completed`. Address is a single text field (no geocode), relevant for the Mapbox phase.
- Compliance per project: `lib/projects.ts` (`hasComplianceIssue`, `projectIssueCount`) over assigned contractors' status.

## Notes for later phases

- **Map (D1 Mapbox):** needs geocoding of `projects.address` into new nullable `lat`/`lng` columns, geocoded server-side on save, with the token server-only for geocoding and a URL-restricted public token for tiles. Mapbox bills per map load and geocode request, so geocode once on save, never per page view.
- **Photos (D3):** new private bucket, server-side processing with `sharp` (new dependency, to be justified then). Cap originals and strip EXIF location unless the feature needs it. Storage grows per photo, so the max of 3 per item keeps it bounded.
- **PDF (D2):** `@react-pdf/renderer` is a new dependency for that phase. Render server-side only.
- **Team (D5):** `company_members` changes every RLS policy that uses `companies.user_id = auth.uid()`. That's the riskiest migration in the programme and needs its own phase with a compatibility period.

## Conflicts and resolutions

| Brief says | Repo has | Resolution |
|---|---|---|
| `lib/plans.ts` holds `PLAN_CONFIG` | `lib/billing/plans.ts` holds `PLANS`, imported in ~15 places | Extend `lib/billing/plans.ts` (adds `PLAN_CONFIG`, `limitFor`, `can`, typed errors). `lib/plans.ts` re-exports it so both paths work. |
| Archived/completed projects don't count (D8) | Projects have no archive state | Only `completed` projects are excluded. A trigger stops a completed project being reopened past the limit. |
| Starter: 1 project | Starter: 0 projects (TS and SQL) | Changed to 1 in both, via migration 0021. |
| Next migration is 0021 | Confirmed | Phase 1 adds `0021_plan_foundation_and_archiving.sql`. |
| Fix `/pricing` mobile overflow | The premium UI sweep measured 0px overflow at 390px | Re-measured in Phase 1, and the hardening is applied anyway (see PROGRESS.md). |

## Phase 3: Mapbox terms, cost and photo storage (checked 2026-11-11)

Source: mapbox.com/pricing, the Search Box and Static Images API docs, and mapbox.com/legal/tos (last updated 31 March 2024). Figures marked (summary) came from a summarised read of the pricing page and should be re-checked on the live page. The Product Terms PDF (dated 20 October 2026) wasn't read.

| Product | Free each month | Beyond (USD) | Used for |
|---|---|---|---|
| Static Images API | 50,000 requests | $1.00 per 1,000 up to 500k | Overview map (and the Phase 4 PDF map) |
| GL JS map loads (web) | 50,000 loads | $5.00 per 1,000 up to 100k | Location editor dialog only |
| Search Box sessions (summary) | 500 sessions ("introductory preview pricing") | $3.00 per 1,000 | Address search in the editor |
| Search Box reverse (summary) | 50,000 requests | $1.00 per 1,000 | "Suggested address" after a pin move |
| Permanent geocoding (summary) | none | $5.00 per 1,000 | One lookup per saved location chosen from search |

**Terms finding: storing search results.** The Search Box docs say returned data is "only available for temporary use", and storing position data needs a different arrangement. So:
- Coordinates chosen from search are looked up once on save with the Geocoding API's permanent mode (`permanent=true`), and that result is what's stored. Since the Phase 3 follow-up the browser does this lookup with the public token (browser requests carry the Referer, so a URL-restricted `pk.` token works). `MAPBOX_SERVER_TOKEN` is optional: if it's set, the server retries the lookup when the browser couldn't confirm. A URL-restricted public token can't be used server-side, because server requests carry no Referer and get a 403.
- Mapbox requires a credit card on file (or an enterprise contract) for permanent geocoding. Without one, Mapbox refuses the lookup and the editor asks the user to place the pin by hand.
- Pins placed by hand are the user's own coordinates and are stored as placed (`location_is_manual = true`).
- The address text is whatever the user typed or confirmed.

Founder to confirm with Mapbox whether storing an address text the user accepted from a reverse-geocode suggestion is covered. It's shown only as a suggestion, with a confirm click.

**Static images** are loaded straight from Mapbox by the browser (cached up to 12 hours by Mapbox's headers). Subbies never stores or proxies them. Attribution stays on the image (the default).

**Cost estimates**:
- **Per 1,000 saved project locations:** about $5 of permanent geocoding if all come from search. Hand-placed pins cost nothing to save. Search sessions are about $3 above the 500 free; reverse lookups sit inside the free tier.
- **Per 1,000 overview views:** free up to 50k a month, then about $1.
- **Per 1,000 PDF reports (Phase 4):** one static image each, so about $1 beyond the free 50k.
- **Map loads:** only when someone opens the location editor, comfortably inside the free 50k.

**Photo storage budget:** 3 photos per project. Each is a WebP at most 1600px (typically 150–400 KB) plus a 480px thumbnail (about 30 KB), so roughly 1.3 MB per project at most and well under 1 MB in practice. 1,000 projects with full photo slots is about 1 GB in Supabase Storage.

## Phase 5 audit: every single-owner assumption (2026-12-06)

Read from the live database (Supabase MCP, read-only) and the repo at `1c4de2f`. Live: 0021, 0022 and 0023 applied; 0024 not.

### RLS policies (31, all keyed on the owner)
Every policy below uses `companies.user_id = auth.uid()`, directly or through a join. All are rewritten in 0024 to use membership. A role is added where a write needs one.

| Table | Policies | Phase 5 rule |
|---|---|---|
| `companies` | select, insert, update (own row) | Select: members. Update: owner and manager. Insert: unchanged (a user creating their own company), but refused if they're already a member somewhere |
| `subscriptions` | select | Members can read (plan gating needs it). Billing UI and actions are owner only |
| `contractors` | select, update, delete | Select and update: members (resending requests updates contractor fields). Delete: owner and manager |
| `contractor_documents` | all | Members (reviewing is a member right) |
| `contractor_document_files` | all | Members |
| `contractor_tokens` | select | Members |
| `contractor_notes` | read, insert, delete | Members. Delete: the author, or owner and manager |
| `document_types` | select, update, delete | Select: members. Update and delete: owner and manager |
| `notifications` | read, update | Members (company-wide feed, as now) |
| `projects` | select, update, delete | Select: members. Update and delete: owner and manager |
| `project_contractors` | select, update, delete | Select: members. Update and delete: owner and manager |
| `project_requirements`, `project_activity`, `project_photos` | select | Members |
| `storage.objects` (`project-photos`) | read, insert, delete | Folder = a company the caller is a member of |

There are no Storage policies on `contractor-documents`: those files are only reached through signed URLs made by the server (service role) after a company check. Fixing the company lookup covers them.

### Database functions
- **`subbies_caller_company()`** (`companies.user_id = auth.uid()`): used by 20 RPCs. It changes to resolve through `company_members`, which carries every RPC over at once. **`subbies_caller_role()`** is new.
- **RPCs that need a role check** (owner or manager): `create_document_type`, `create_project`, `assign_project_contractor`, `add/update/remove_project_requirement`, `set/clear_project_location`, `archive_contractor`, `restore_contractor`.
- **RPCs open to members:** `create_contractor` (sending onboarding requests), photo add/replace/delete/move, `record_*_activity`, `sync_project_statuses`.
- **`subbies_plan_limit`:** gains `seats` rows. **`subbies_assert_can_add`:** gains `seats` (members plus open, unexpired invites).
- **Service-role only (unchanged):** `claim_*`, `check_rate_limit`, `consume_deletion_code_attempt`, `subbies_insert_project_activity`, `subbies_sync_project_statuses`, path-owner triggers.

### App
- **`lib/supabase/dal.ts`:**
  - `getCompanyContext()` and `loadCompanyContextSeparately()` filter `companies.user_id = user.id`. Change them to the caller's membership (RLS already limits a user to their one company), and add `role`.
  - `getCompany()` and `requireActiveCompany()` inherit the fix. Add `requireRole()` for actions that need owner or manager.
- **Billing** (`settings/billing-actions.ts`, settings Billing tab, `/onboarding` plan selection, `/billing/return`): owner only, on the server and in the UI.
- **Account deletion** (`settings/deletion-actions.ts`): **unsafe for members today.** It cancels the company's Stripe subscription and wipes every company document for whoever is signed in. It must branch:
  - Owner: current behaviour, with a warning that the team is removed.
  - Member: delete only their auth user, which cascades their membership. No Stripe call, no file wipe, no trial-ledger row.
- **Company creation:**
  - `signup/page.tsx` inserts a company right after sign-up.
  - `dashboard-gate` shows `AccountSetupForm` when a user has no company. With membership, members resolve to their company and never see it.
  - Invitees sign up on `/invite/[token]`, not `/signup`, so no company is created. Email confirmation returns through `/auth/callback?next=/invite/[token]`, which already supports a safe `next`.
- **Server actions that need a role** (owner or manager; members are refused on the server):
  - document types (`document-types/actions.ts`);
  - company settings (`settings/actions.ts`);
  - project create, edit, delete and assign (`projects/actions.ts`), requirements and location;
  - contractor delete, archive and restore, and editing contractor details (`contractors/[id]/manage-actions.ts`).
- **Server actions open to members:** document review (`contractors/[id]/actions.ts`, `document-lifecycle-actions.ts`), notes, photos, new contractor and resend requests, PDF report (still plan-gated).
- **Crons and emails:**
  - `getCompanyOwnerEmail()` (`lib/onboarding.ts`) reads `companies.user_id`. It stays the owner, so expiry escalations, trial reminders and the onboarding-email reply-to keep going to the owner.
  - Sending escalations to managers too is a later option, not in this phase.
- **Activity:** `project_activity.actor_user_id` already exists and is shown as "you" or the system. With several users it needs a name: use the member's email from `company_members` (via an RPC), falling back to "A team member".

### Later items (not in Phase 5)
- Owner transfer.
- Escalation emails to managers.
- A user belonging to more than one company. `user_id` is unique in `company_members` for now.
