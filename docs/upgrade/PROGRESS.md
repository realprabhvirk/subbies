# Subbies upgrade: progress

Start each session with: "Continue the Subbies upgrade from `docs/upgrade/PROGRESS.md`". Do the next unfinished phase fully, then stop and report.

## Status

| Phase | Branch | Status |
|---|---|---|
| 0 Audit | `feature/upgrade-p1-foundation` | Done. See `PLAN.md`. |
| 1 Foundation | `feature/upgrade-p1-foundation` | Done. Merged to `main` 2026-11-11 (0021 applied first). |
| 2 Project workspace | `feature/upgrade-p2-project-workspace` (branched from the Phase 1 branch, which isn't merged) | Done. Merged to `main` 2026-11-11 (0021 and 0022 applied and verified first). |
| 3 Location and photos | `feature/upgrade-p3-location-photos` (from `main`) | Done. Merged to `main` 2026-11-11 (0022 and 0023 applied to the live database first). Mapbox tokens still to be added in Vercel. |
| 4 PDF compliance report | `feature/upgrade-p4-pdf` (from `main`) | Done. Merged to `main`. No migration needed. |
| 5 Team members | `feature/upgrade-p5-team` (from `main`) | Done. Merged to `main` 2026-12-06 (0024 applied to the live database and verified first). |
| 6 onwards | | Not started |

## Before merging Phase 1

1. Apply `supabase/migrations/0021_plan_foundation_and_archiving.sql` in the Supabase SQL editor (see `MIGRATIONS.md`).
2. Run the verification query. Expect `1 | 3 | 1 | 1`.
3. Optional: run `supabase/tests/0021_plan_foundation_and_archiving.sql` on staging. It rolls itself back.
4. Merge the branch. Vercel deploys `main`.

The code reads `contractors.archived_at`. Without 0021, the dashboard and contractor lists would error. The public upload link falls back safely either way.

## Phase 1: what shipped

- **Plan config** (`lib/billing/plans.ts`, re-exported from `lib/plans.ts`):
  - `PLAN_CONFIG` holds price, price env name, limits, seats, photos, tag, `features` and `comingSoon`.
  - Helpers: `limitFor(plan, resource)`, `can(plan, feature)`, `checkLimit(...)`, `planToAdd(...)` and `featureError(...)`.
  - Typed `PlanError` (`PLAN_LIMIT` / `PLAN_FEATURE`). Feature gates live in `FEATURE_MIN_PLAN`, shipped features in `SHIPPED_FEATURES`.
  - Feature-list limit lines are generated from the limits, so no limit literal exists outside the config and migrations.
- **Limits:**
  - Starter projects go from 0 to 1. Business 25/15/10 and Pro unlimited are unchanged (verified).
  - Archived contractors and completed projects don't count (D8), in both TS (`countResource`) and SQL (`subbies_assert_can_add`).
  - Reopening a completed project re-checks the limit (trigger).
- **Contractor archiving:**
  - `archived_at` column, plus `archive_contractor`/`restore_contractor` RPCs. Restore re-checks the limit and returns a typed error with an upgrade prompt.
  - Archived contractors are excluded from:
    - the register (with a new "Archived" filter);
    - dashboard tiles;
    - project assigned/compliance counts (a project page notes how many are hidden);
    - the assign picker;
    - expiry reminders;
    - request emails.
  - The upload link shows "This link is no longer active" and refuses uploads.
  - The confirm dialog says exactly what happens. Nothing is deleted.
- **UpgradePrompt** (`app/components/upgrade-prompt.tsx`):
  - variants `inline`, `limit` and `dialog`;
  - navy-tinted lock disc;
  - title names the feature or limit, then one sentence on why it's unavailable, then 3 bullets;
  - plan and price from config, "Upgrade to X" linking to settings billing, and "Compare plans" linking to `/pricing`;
  - rendered only from `limitCheck.planError`, with one per page.
  - Used on contractors, add contractor, projects, document types and archived-contractor restore.
- **Copy:**
  - Pricing loses the "Document storage" row and the fair-use footnote.
  - The tag "Best for growing builders" and the CTA "Start your 7-day free trial" come from config.
  - Unshipped features are shown only as "Coming soon", on pricing, onboarding and billing plan cards.
  - Check marks and usage tiles move from green/amber to navy (colour rule). StatTile gains a `brand` tone. LimitBanner (lapsed access only) moves off amber.
- **Pricing mobile:** the table sits in `overflow-x-auto` with `min-w-0 max-w-full`. The rate card and marketing `Section` are hardened too. Measured 0px horizontal overflow at 390px and 1440px.

## Phase 2: what shipped

- **Compliance engine** (`lib/compliance/project.ts`):
  - A pure function with 15 table-driven tests.
  - Per requirement it returns valid, expiring, pending review, rejected, expired or missing, plus renewal-pending and `min_days_valid`.
  - Contractor status: cleared, expiring, pending review or not cleared.
  - Project percentage is null when nobody is assigned, never 0% or 100%.
  - Basic mode applies when there are no requirements, or the plan lacks them.
  - It reuses `EXPIRING_WINDOW_DAYS` and `complianceToday()`.
- **Loader** (`lib/projects/compliance-data.ts`): three queries whatever the contractor count.
  - Used by the workspace, the projects list, the dashboard's project count and the status sync.
  - Every compliance number comes from this one engine.
- **Activity:**
  - Recorded on all plans (D6) through one helper and the SQL functions.
  - Sources:
    - project created, updated and completed;
    - contractor assigned and removed;
    - requirement added and removed (sentences written in SQL);
    - document approved, replaced and rejected, fanned out to every project the contractor is on;
    - token uploads (service role, fanned out);
    - the daily job, for expiries in the last two days (idempotent, no backfill) and time-driven status changes. It runs inside the existing expiry cron, with no new cron entry.
- **Workspace** (`/dashboard/projects/[id]`): nested tabs Overview, Contractors, Requirements, Documents and Activity.
  - The layout awaits only the project row. The compliance figure streams in Suspense, every tab has its own `loading.tsx`, and loaders use `cache()`.
  - **Overview:** four stat tiles, then "Needs attention" (most urgent first, Request or Review), then recent activity.
  - **Contractors:** a per-project status pill and a requirement mini bar, plus assign and remove.
  - **Requirements (Business+):** mandatory/optional, minimum days valid, coverage, and add/remove with a confirm step.
  - **Documents register (Business+):** status chips with counts, `?status=` and `?page=` handled server-side, pages of 25, derived Missing rows with Request, a table on desktop and cards on mobile.
  - **Activity (Business+):** grouped by day, with cursor-based Load more.
  - Starter sees `UpgradePrompt` plus a plain description on the three gated tabs, and a lock icon on those tabs.
- **Request on a missing requirement** (`requestProjectDocument`):
  - Reuses the existing request flow (email, cooldown, daily cap).
  - Adds a `requested` row first if the contractor was never asked for that type.
  - Without a type (basic mode) it resends their onboarding request.
- Deleting a document type that projects require now says "Used by N projects".
- The Completed project pill is neutral, not green (lifecycle colour rule).
- `SHIPPED_FEATURES` now includes requirements, document register and activity, so they've left "Coming soon" on pricing.

## Phase 3: what shipped

- **Location:**
  - Optional map location per project.
  - The overview shows a static Mapbox image: no map JavaScript, cached by the browser, navy pin. It says "Map unavailable" (and still shows the address) without a token.
  - If a project has an address but no pin, "Find this address" prefills the search. Nothing is bulk-geocoded.
- **Location editor:** loaded with `next/dynamic` only inside its dialog.
  - Search is an ARIA combobox: 250 ms debounce, 3+ characters, 5 suggestions, Australia only, one Search Box session per search.
  - By hand: click to place, drag the pin, or "Pan to place" with a centre crosshair, which is easier on phones.
  - The suggested address after a pin move needs a click to apply.
  - Reset, Remove (with confirm) and Save. `location_changed` is recorded.
- **Terms:** a location chosen from search is re-fetched with permanent geocoding (server token) before it's stored. Hand-placed pins are stored as placed. See PLAN.md.
- **Photos:** three slots per project, on every plan.
  - Client downscale (1600px, JPEG 0.82) with upload progress.
  - Route handler checks session, company and project, rate limit (30 per 10 min per company), size (4 MB), and magic bytes. HEIC is refused with "Please choose a JPEG, PNG or WebP photo".
  - sharp re-encode: auto-orient, all EXIF and GPS stripped (tested with a GPS-tagged fixture, both unit and end-to-end through the route), 1600px plus 480px WebP.
  - Files are stored with the user's client under `{company}/{project}/` (Storage policies apply). The row goes through the RPC, and files are removed again if the row fails.
  - Replace, delete (row first, then files), move left/right, and a native `<dialog>` lightbox.
  - On mouse devices the tile controls show on hover or focus; on touch they're always visible. Every control is 44px.
- **Nightly sweep:** removes `project-photos` files with no row once they're over 1 hour old. It runs in the existing expiry cron and fails closed.
- **Overview layout:** compliance on the left, Location and Photos on the right. Phone order: tiles, needs attention, location, photos, activity.
- **CSP:** adds Mapbox origins (img-src, connect-src) and `worker-src 'self' blob:`. The headers test is updated.
- **New dependencies:**
  - `mapbox-gl` 3.33.0, the brief's choice for the editor. It's lazy-loaded in one dialog only. Pinned to a version four weeks old.
  - `sharp` 0.35.5, needed for server-side re-encoding. Next already installs this exact build as an optional dependency; it's now listed directly so it can't silently disappear. Pinned.

## Phase 4: what shipped

- **`GET /api/projects/[id]/report`:**
  - Node runtime, `maxDuration = 30`.
  - Checks session, company, plan (`pdfExport`, Business and up, refused with 403 on Starter) and rate limit (10 per minute per company).
  - Same loader and engine as the workspace; checked end to end, the PDF showed 22% matching the screen.
  - The response is streamed in 64 KB chunks with `Cache-Control: private, no-store` and a dated filename.
- **Layout (A4, 18 mm margins):**
  - navy header band with the white logo and "Compliance report";
  - a footer on every page with generated time, "Page x of y", "Subbies" and the disclaimer;
  - page 1: company, project, address and generated time, then the % figure and seven metric boxes, then map plus details, then photos (up to 3, contain fit, never split);
  - contractor blocks never split, and the section heading stays with the first block.
- **Statuses:** always printed as words; colour only reinforces. A missing optional document is neutral and doesn't count as "Missing".
- **Resilience:**
  - **Map (public token only):** "Download PDF" fetches the static map in the browser with `NEXT_PUBLIC_MAPBOX_TOKEN` (the browser sends the Referer a URL-restricted token needs) and POSTs it with the request as multipart field `map`.
    - The server accepts it only if it's a real JPEG, PNG or WebP under 1.5 MB (`lib/pdf/client-map.ts`), and the renderer re-encodes it with sharp. Anything else is ignored and the report builds without it. Requests over the cap get a 413.
    - The server fetches the map itself (4 s timeout) only when the browser sent none and `MAPBOX_SERVER_TOKEN`, or an unrestricted public token, exists.
    - "Map unavailable" or "Location not provided" is shown when there's no map.
    - The layout looks up the location only on plans with reports, through a per-request cached query shared with the overview.
    - `GET` still works (no browser map); the button uses `POST`.
  - Each photo is fetched independently, and anything undecodable is dropped.
  - Images are re-encoded for print (1000px, JPEG q70). Over 4 MB re-renders once at 700px q45.
- **Privacy:** the report model only carries names, trades, statuses, dates and notes. A test checks its keys and that no email, phone, ABN, policy or path data is present.
- **Fonts and logo:** Mona Sans (the app's actual font; the brief named Hanken/Space Grotesk) as local WOFF files with the OFL licence, plus a trimmed white logo, all in `lib/pdf/assets`. They're traced into the route via `outputFileTracingIncludes`.
- **UI:** a "Download PDF" button in the project header. It fetches, so refusals show as a message rather than downloading an error file. On Starter it shows a lock and opens the UpgradePrompt in a dialog. PDF reports have come off "Coming soon".
- **Tests (9):** 0 and 25 contractors, long names, map plus 3 photos, broken map/photo, heavy photos within budget, privacy, words and notes, optional-missing handling. Sample output: about 63 KB for 9 contractors with a map and 2 photos.
- **Fixed on the way (a live Phase 2 bug):** on Starter the locked tabs' screen-reader text escaped the tab strip's scroll clipping and made project pages 216px too wide at 390px. Each tab link is now `relative`. The shared `PageHeader` action row can now wrap (`min-w-0 max-w-full`).
- **New dependency:** `@react-pdf/renderer` 4.9.0 (the brief's choice, D2; React 19 compatible; pinned; already on Next's server-external list).

## Phase 5: what shipped

- **Seats:** Starter 1, Business 5, Pro 20. The owner and open invites count. No per-seat billing. Enforced in SQL (`subbies_assert_can_add('seats')` under the company's advisory lock; 20 parallel invites let exactly 4 through).
- **Roles (enforced in SQL, mirrored in the app):**
  - Owner: everything, including billing and deleting the company.
  - Manager: everything except billing, deleting the company and changing the owner. Can invite, remove and re-role members and managers, never the owner.
  - Member: view, review documents, upload photos, add contractors and send onboarding requests. Can't edit document types, settings, projects, requirements, contractor details or the team.
- **Migration 0024:** `company_members`, `company_invites` (sha256 of the token only, 7-day expiry), `company_activity`. Every RLS policy now resolves the company through membership. Ten existing RPCs gained a manager check (`SUBBIES_FORBIDDEN`). New RPCs: create/resend/revoke/accept invite, remove member, change role, list members.
- **App:**
  - Every write server action checks the role (`requireManager()` / `requireOwner()`), and SQL checks again.
  - Billing actions, `/onboarding` and `/billing/return` are owner-only. Settings tabs by role (member: Account only).
  - Members don't see Document types in the nav or on the dashboard home, or edit/delete controls anywhere.
  - Deleting a member's account removes only their login: no Stripe, no company wipe.
  - Activity by other people shows as "A team member".
- **Team page** `/dashboard/settings/team`: seats, invite form, members (role change, remove), pending invites (resend, cancel). Over the cap after a downgrade: everyone keeps access, no new invites, and the page says so. Starter sees the upgrade prompt.
- **Invite flow** `/invite/[token]`: email through the existing Resend path (per-company daily send cap plus 20 invites an hour). Signed out: create an account with the invited email, or log in. Signed in as someone else, or already in a company: refused with a clear message. Invitees never see plan selection or checkout. A stale invite cookie can't trap anyone (only an open invite redirects).
- **Pricing:** "Team members (up to 5/20)" on Business/Pro cards, a comparison row ("Owner only" on Starter) and an FAQ.
- **QA (2026-12-06):**
  - 478 unit tests, SQL tests 0020 to 0024 plus the 0024 race test, tsc, eslint (app and lib; the two `ads/` script errors predate this phase) and build all pass.
  - End to end in Chromium against the local Postgres replica with real RLS (a test-only Supabase stand-in), 31/31: invite email, sign up from the link, join, member sees only company A, member blocked from billing, team, onboarding and document types, member's direct invite RPC refused in SQL, 5 of 5 seats then the next invite refused in SQL, removal cuts access (0 rows from the API), company B isolated, the wrong signed-in account refused, 0 px overflow at 390px on the team and invite pages.
  - Found and fixed: the dashboard home showed members a Document types link that bounced them.

## Security sweep (December 2026)

Full pass after Phase 5: public pages, API routes, every server action, RLS, functions, storage, emails, webhooks, secrets and dependencies. `npm audit` (production): 0. No secrets in the repo. Supabase security advisor: no errors.

| # | Finding | Severity | Fix |
|---|---|---|---|
| S1 | Any team member could delete compliance documents and their files straight through the API (the app only offers Delete to owners and managers). | Medium | 0025: DELETE on `contractor_documents` and `contractor_document_files` is owners and managers only. Members' archive/resend clean-ups delete server-side (`lib/contractors/discard-created-requests.ts`). |
| S2 | Changing the password needed no current password, from Settings or by calling the reset-page action with any logged-in session. Someone with a few minutes on an unattended logged-in computer could lock the owner out. Other devices also stayed signed in after a change. | Medium | Settings asks for the current password (checked server-side, 5 tries per 15 minutes). The reset page only works for a session from a reset link in the last hour (`amr`). Both sign out every other session. |
| S3 | Any team member could rewrite notification text for the whole team. | Low | 0025: members can only update `read_at`. |
| S4 | Company names had no length limit in the database (signup inserts from the browser), and the name is sent in emails. | Low | 0025: 200-character cap for new writes. |
| S5 | The activity "Load more" cursor was spliced into a database filter with a loose check. RLS kept it inside the company, so there was no real exposure. | Low | Strict timestamp and UUID check. |

Also fixed: the team invite email escaped the company name twice ("K &amp;amp; J").

**Needs a decision or a setting:**
- 0025 applied to production on 2026-12-10 and verified (see `MIGRATIONS.md`).
- Supabase Auth: leaked password protection is off (advisor warning). It needs the Pro plan.
- Set Supabase Auth's minimum password length to 8, to match the app (changed from 10 on 2026-12-10).

## Phase 3 follow-up: public token only, map and photos live (2026-11-11)

- **Searched addresses save with only `NEXT_PUBLIC_MAPBOX_TOKEN`.** Before, they needed `MAPBOX_SERVER_TOKEN` for permanent geocoding, and without it a searched address couldn't be saved.
  - The browser now runs the one permanent lookup (`permanent=true`) with the public token when you press Save. The pin moves to the confirmed point and that point is stored.
  - If the browser can't confirm the address, the server tries with `MAPBOX_SERVER_TOKEN` when it's set. Otherwise the user is asked to place the pin by hand.
  - Pins placed by hand (click, drag, crosshair, including a searched pin that was then moved) are stored as placed, with no lookup.
- **Where the rules live:**
  - `lib/mapbox/geocode.ts` holds the request and response helpers, shared by the browser and the server.
  - `lib/projects/location-save.ts` holds the pure save decision. The action calls it.
  - Trusting the browser's confirmed point adds no new power, because a hand-placed pin can already be anywhere. It only records which Mapbox mode the point came from.
- **Map and photos are live on every plan.**
  - `map` and `photos` are now in `SHIPPED_FEATURES`.
  - The Starter card lists "Project map and location" and "3 jobsite photos per project".
  - The comparison table has both rows as included on every plan, and they're no longer "Coming soon".
  - The 3-photo cap is enforced in SQL (`SUBBIES_PHOTO_LIMIT`, 0023 PHOTO_SLOTS marker) for every plan.
- **No migration.** 0023 is unchanged and already applied.
- **Tests:**
  - `lib/mapbox/geocode.test.ts` (8).
  - `lib/projects/location-save.test.ts` (6).
  - One plans test for map and photos on every plan.
  - Totals: 456 unit tests pass, the 0021/0022/0023 SQL tests pass on the local replica, and the build is clean.
- **End to end against a mocked Mapbox and mock Supabase (real Chromium, real GL JS):**
  - Search, then Save: stores the permanent point (not the Search Box point) with `is_manual = false`. Every Mapbox call carried a Referer.
  - Mapbox refusing permanent geocoding (403): nothing stored, and the user is told to place the pin.
  - Click to place: stored as clicked with `is_manual = true`, and no permanent call.
- **Still unverified against real Mapbox:** whether the account has a card on file for permanent geocoding, and the token's URL restrictions for the production and preview domains.

## Decisions

- D1–D11 locked as per the brief.
- Archiving needs an active subscription in the server action (same gate as every dashboard write). The SQL RPC itself allows archiving without access, since it only reduces usage.
- Archived contractors keep their project assignments, which are hidden rather than removed, so restore brings them back.
- Approve and reject still work on an archived contractor's already-uploaded documents. That's reviewing records, not contacting them.
- Upgrade prompts for gated features list the feature plus real limit lines, never other gated features (which may not have shipped).

- (P2) Requirements count only on plans that include them. A downgraded company keeps its requirements (D7), sees basic mode, and they apply again on upgrade.
- (P2) "Reviewed" in the register is the last update of an approved or rejected document. There's no separate reviewed-at column.
- (P2) Optional requirements show in the register and on the bar, but a missing optional one isn't a "needs attention" item. An expiring one is.
- (P2) The client can write its own company's activity (single-owner company). System-only event types (`document_expired`, `compliance_status_changed`) are refused from the client.

- (P3) The upload route uses the signed-in user's Supabase client for Storage, so the company-folder policies are what enforce access. The orphan sweep uses the service role, as other cron jobs do.
- (P3) Without a session the upload route gets the shared auth helper's redirect to /login (303), not a JSON 401. Nothing is processed.

- (P5) Members can add contractors and send onboarding requests (the brief's "send onboarding requests"). Managers can invite and remove other managers.
- (P5) One company per user. Accepting needs a confirmed email that matches the invite.
- (P5) Expiry and escalation emails still go to the owner only.

## Deviations from the brief

- Plan config stays in `lib/billing/plans.ts` (already imported across the app). `lib/plans.ts` re-exports it.
- D8 says "archived/completed projects". Projects have no archive state, so only `completed` is excluded.
- The brief asked to fix a `/pricing` mobile overflow. It measured 0px before and after, so the change is hardening rather than a fix.
- `supabase/tests/0020_security_audit_fixes.sql` was adjusted so its Starter-projects checks pass both before and after 0021.

- (P2) The document type FK is NO ACTION, not RESTRICT. A direct delete is refused the same way, but deleting a whole company still cascades.
- (P2) Location and photos cards and the "Download PDF" button are left out of the overview until Phases 3 and 4, to avoid dead controls. The right rail currently holds recent activity.
- (P2) There's no project archive state, so `project_archived` is in the event list but never written.
- (P2) "Request" for a missing document reuses the existing email path through a small new action, because there was no flow for requesting a new document type from an existing contractor.

- (P3) Photo tile actions are two rows of two 44px buttons (top: replace, delete; bottom: move). Four in a row don't fit a ~90px tile.
- (P3) Location is its own query instead of part of the project row, so a deploy before 0023 doesn't break project pages.

## UNVERIFIED

- 0021 has been tested on a local Postgres 16 replica built from the repo migrations (both SQL test files pass, before and after), **not on the real Supabase project**. Run the verification query after applying.
- Screens were checked against a mock Supabase, not a live account: pricing, contractors (limit plus archived filter), archived contractor, archive dialog, projects, and the inactive upload link.
- The archive/restore round trip through a real browser and real Supabase is unverified. It's covered by unit tests against the fake and by SQL tests.
- The billing settings usage tiles in the new navy tone weren't screenshotted.
- (P2) 0022 was tested on the local replica only, not real Supabase.
- (P2) Workspace screens were checked against a mock: overview, contractors, requirements and documents at 1440px; overview and documents at 390px; the Starter locked state; 0 px overflow everywhere.
- (P3) The location editor (GL JS map, Search Box, reverse geocoding, permanent geocoding) wasn't run against real Mapbox: there's no token in the sandbox. The static map was checked with a stand-in image.
- (P3) HEIC from a real iPhone wasn't tested. With `accept="image/jpeg,image/png,image/webp"`, Safari should hand over JPEG; HEIC that arrives anyway gets a clear refusal.
- (P3) 0023 was tested on the local replica only; real Supabase Storage policies and `storage.foldername` weren't exercised.
- (P4) The PDF map was tested end to end in Chromium with Mapbox mocked in the browser and no server token: the map arrives in the PDF, and with Mapbox refusing (403) the report still downloads without it. A non-image "map" is ignored, a 2 MB upload gets a 413, Starter gets a 403, and no session redirects to /login. Real Mapbox (the CORS response on the static image) and font tracing on Vercel aren't verified until a deploy downloads a report.
- (P2) Not exercised end to end: Request, add/remove requirement, Load more, the cron project job, and token upload fan-out. The SQL functions are covered by SQL tests and the engine and register by unit tests.

- (P5) The e2e run used a stand-in for Supabase Auth and REST over the real schema. Not checked live: the real email-confirmation link returning to `/invite/<token>` (the redirect URL must be allowed in Supabase Auth settings), a real Resend delivery, and a real-browser sign-in on production.

- (Sweep) The reset-password check relies on Supabase putting `recovery` (or `otp`/`magiclink`) in the session's `amr` claim after a reset link. That's how Supabase Auth labels these sessions, but it couldn't be exercised here without real email. Test one password reset after deploying.

## Env vars

No new env vars in Phase 1 or Phase 2. Phase 3 (add in Vercel, Production and Preview):

| Name | What | Where it's used |
|---|---|---|
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Mapbox **public** token (`pk.`), URL-restricted in Mapbox to the site's domains | Browser: static map image, location editor, address search |
| `MAPBOX_SERVER_TOKEN` | **Optional.** Mapbox token for server use, **no** `NEXT_PUBLIC_` prefix | Server: fallback permanent geocoding on save. Not needed for the PDF map (the browser sends it) |

Only the public token is needed: the browser runs the permanent lookup with it (Phase 3 follow-up). Without the public token the map shows "Map unavailable" and the editor can't load. Photos need neither.

## New dependencies

None.

## Migrations

See `MIGRATIONS.md`.

- 2026-11-11: 0021 confirmed applied on the live database. 0022 turned out NOT to be applied there (a status check showed no project_activity table), although its verification was reported as matching, most likely run in another project. 0022 and 0023 were then applied to the live database and checked (all expected values returned). Phase 2 code was built to degrade without 0022 (no requirements, no activity) and did not break.

- 2026-12-06: Claude applied 0023 (it was missing) and 0024 to the live database through the Supabase connector, each after a yes for that migration, and verified both. See `MIGRATIONS.md`.

## Founder decisions to confirm

- D8: only completed projects are excluded from the project limit (there's no project archive). Confirm, or ask for a project archive in a later phase.
- D9: Pro seat cap is 20 (confirmed 2026-12-06), enforced in SQL.
- D10: priority support is listed as "Coming soon" on Pro until the `[Priority]` route ships.
- D11: Managers and members see all projects. Per-project access would be a later phase.
- Owner transfer isn't built. Until it is, changing the owner needs a support request.
- Starter now includes 1 project. Existing Starter customers gain it on deploy.
