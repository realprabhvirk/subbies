# Subbies: persona test report (public surface)

**Site:** local production build of `main` @ `55c465a` (`next build` + `next start`, http://localhost:3000) with a **deliberately dead auth backend** · **Date:** 2026-12-23 · **Tool:** [web-agent-testers](https://github.com/pierridotite/web-agent-testers) v0.2.0 (`test-site` flow, `wat` driver)

| Persona | Who | Device / viewport | Engine | Locale |
|---|---|---|---|---|
| dave | Construction company owner, first visit, evaluating pricing | Desktop Chrome 1280x720 | Chromium | en-AU |
| kerry | Office manager: login, Google/email, forgot password, 404 | Desktop Edge 1280x720 (*brief asked for Firefox, see "How this was run"*) | Chromium | en-AU |
| ron | Older user, 200% zoom / large text | Desktop Chrome 1280x720, zoom checks laid out at 640x360 | Chromium | en-AU |
| wei | Site supervisor, Chinese-locale browser | Desktop Chrome 1280x720 | Chromium | **zh-CN** |
| jake | Subbie on a small phone, in a hurry | iPhone SE 320x568 (*Chromium, not Safari*) | Chromium | en-AU |
| sana | Coordinator on Android, presses back a lot | Pixel 7 412x839 | Chromium | en-AU |

Desktop is the primary surface: 4 of 6 personas are on desktop.

**About the dead backend:** the build points Supabase at an unused localhost port, so nothing a tester did could create an account, send an email or write any data. Every login, signup or reset submit therefore fails with a network error. **That failure itself is not counted as a bug.** What counts is how the UI handles it (see finding 2).

---

## Findings, most serious first

Screenshots for each finding are in `evidence/` (committed). The per-persona reports in `runs/<persona>/report.md` mention more screenshots, which were kept local only (86 MB).

### 1. HIGH: Privacy Policy says it is "not in use and is not valid", but signup makes you agree to it
- **Where:** `/privacy` (red banner, full width). The required checkbox on `/signup` says "I agree to the Terms of Service and Privacy Policy".
- **Seen by:** dave (Desktop Chrome 1280x720), sana (Pixel 7 412x839).
- **What happens:** the banner reads *"This privacy policy is not in use and is not valid. Subbies is currently in a testing phase. This document is a draft, has no legal effect, and should not be relied on."* `/terms` has no such banner, so the two legal pages contradict each other. A careful buyer (dave) said he would not hand over his email or his subbies' insurance documents after seeing this.
- **Cause:** hard-coded `NotInForceBanner` in `app/(marketing)/privacy/page.tsx`. This is deliberate, not a rendering bug. It needs a product/legal decision: either signups are open and the policy is in force, or the banner stays and signups shouldn't be.
- **Evidence:** `evidence/01-privacy-not-valid-banner_dave_desktop-chrome-1280x720.png`, `evidence/01b-signup-requires-agreeing-to-privacy_dave_desktop-chrome-1280x720.png`
- **Confidence:** certain on this build. Production could not be checked from this environment (see "Could not test"), but the banner is in source on `main`.

### 2. HIGH: Login and signup show raw "Failed to fetch" (and any other raw auth error)
- **Where:** `/login` (email form) and `/signup`.
- **Seen by:** kerry (Desktop Edge 1280x720), dave (Desktop Chrome 1280x720), wei (Desktop Chrome 1280x720, zh-CN), jake (iPhone SE 320x568).
- **What happens:** when the auth request can't connect, the error box says just **"Failed to fetch"**: developer jargon, no hint to retry. A tradie on a building site with bad signal gets exactly this. Forgot password handles the same failure well ("Something went wrong. Try again in a moment."), and so does Google sign-in.
- **Cause (verified in code):** `app/login/page.tsx:209-215` maps only "Invalid login credentials" and "email not confirmed". Anything else goes to the user verbatim. `app/signup/page.tsx:104-106` does `setError(authError.message)` for anything except "User already registered". So this isn't only network errors: any other Supabase message (e.g. rate limits) would also show raw. That last part is an inference from the code, not observed.
- **Evidence:** `evidence/02-login-raw-failed-to-fetch_kerry_desktop-edge-1280x720.png`, `evidence/02b-signup-raw-failed-to-fetch_dave_desktop-chrome-1280x720.png`, `evidence/02c-signup-raw-failed-to-fetch_jake_iphone-se-320x568.png`
- **Confidence:** certain. What was typed is kept after the error, which is good.

### 3. MEDIUM: Pricing comparison table can't be used to compare on a phone
- **Where:** `/pricing`, "Side by side" table.
- **Seen by:** sana (Pixel 7 412x839). Likely worse at 320px (iPhone SE), not checked screen by screen.
- **What happens:** the table scrolls sideways about 371px. The feature-name column scrolls away with it, and plan names don't stick to the top. After one swipe you get rows of bare ticks with no row or column labels. Only one plan fits on screen at a time.
- **Evidence:** `evidence/03-pricing-table-start_sana_pixel7-412x839.png`, `evidence/03b-pricing-table-labels-gone-after-swipe_sana_pixel7-412x839.png`, `evidence/03c-pricing-table-bare-ticks_sana_pixel7-412x839.png`
- **Confidence:** certain (screenshots). Not asserted in a test: the visibility check counts clipped labels as visible.

### 4. MEDIUM: Home page product preview is broken on a small phone
- **Where:** `/`, example dashboard card and the "New: Invite your team…" pill.
- **Seen by:** jake (iPhone SE 320x568).
- **What happens:** "EXPIRING" runs into "EXPIRED", and "EXPIRED" is clipped at the card edge. Header reads "APEX BUILD GROUP …", and names are cut to "Apex …", "Scaffol…", "Plumber · …". This is the one picture meant to show what the product does. The pill is cut to "Invite your team on B…", which loses its point.
- **Evidence:** `evidence/04-home-preview-clipped-overlap_jake_iphone-se-320x568.png`, `evidence/04b-home-preview-names-truncated_jake_iphone-se-320x568.png`, `evidence/04c-home-pill-truncated_jake_iphone-se-320x568.png`
- **Confidence:** certain on the clipping. The pale look may be a deliberate effect.

### 5. MEDIUM: "Card at signup, charged on day 7" and GST aren't stated where people decide
- **Where:** `/signup` and the top of `/pricing` both say only "7 days free on every plan".
- **Seen by:** dave (Desktop Chrome 1280x720). wei also found no GST mention.
- **What happens:** the card requirement and the day-7 charge appear only in a collapsed pricing FAQ and in Terms section 7. Nothing on the public pages says whether A$19/39/79 includes GST (a grep of `app/` and `lib/` for "GST" finds nothing public). The Terms also name no legal entity or ABN at the top. Dave's reaction: *"one line beside the button"* would settle it.
- **Evidence:** `evidence/05-pricing-top-no-card-mention_dave_desktop-chrome-1280x720.png`, `evidence/01b-signup-requires-agreeing-to-privacy_dave_desktop-chrome-1280x720.png`
- **Confidence:** sure about the signup page and pricing top. Dave didn't read every line of the home page or the full Terms.

### 6. LOW-MEDIUM: Typed input is lost on back navigation
- **Where:** `/login`, `/forgot-password`, `/signup`.
- **Seen by:** kerry (Desktop Edge 1280x720), sana (Pixel 7 412x839), dave (Desktop Chrome 1280x720).
- **What happens:**
  - Login: type your email, click "Forgot password?", press browser Back. The email is gone and the "Continue with email" panel is collapsed again. The same happens via "Create one" then Back.
  - Forgot password doesn't carry over the email already typed on login.
  - Signup: fill company + email, press Back, tap "Start free trial" again. All fields are empty.
- **Evidence:** `evidence/06-login-email-typed-before-forgot_kerry_desktop-edge-1280x720.png`, `evidence/06b-login-email-lost-after-back_kerry_desktop-edge-1280x720.png`, `evidence/06c-signup-filled_sana_pixel7-412x839.png`, `evidence/06d-signup-empty-after-back-and-return_sana_pixel7-412x839.png`
- **Confidence:** sure. Browser *Forward* could not be tested (no Forward command in the tool).

### 7. LOW-MEDIUM: Login's consent line always says "By continuing with Google…"
- **Where:** `/login`, with the email form open.
- **Seen by:** kerry (Desktop Edge 1280x720). It is visible in jake's phone screenshots too.
- **What happens:** the 18+/Terms/Privacy line reads "By continuing with Google, you confirm…" even when the person is logging in with email, so it doesn't cover the email route.
- **Evidence:** `evidence/02-login-raw-failed-to-fetch_kerry_desktop-edge-1280x720.png` (bottom of the form)
- **Confidence:** sure about the wording. Whether email login needs the line is a product call.

### 8. LOW: Form errors are only the browser's native bubble
- **Where:** `/signup`, `/login`.
- **Seen by:** ron (Desktop Chrome 1280x720, 200% zoom persona), jake (iPhone SE 320x568), wei (Desktop Chrome 1280x720, zh-CN).
- **What happens:** you get one small bubble at a time that disappears, and no lasting error text sits next to the field:
  - After an empty submit, the "Company name" label is scrolled off the top, so only "Please fill out this field." is visible.
  - The password bubble covers the "At least 8 characters" hint.
  - The login bubble covers "Forgot password?".
  - Bubble language follows the browser's UI language, not the page: in a Chinese Chrome they would be in Chinese on an English page. This couldn't be observed here because the headless browser UI is English.
- **Evidence:** `evidence/07-signup-bubble-label-offscreen_ron_desktop-chrome-1280x720.png`, `evidence/07b-signup-bubble-covers-hint_ron_desktop-chrome-1280x720.png`
- **Confidence:** sure. It's a design choice more than a defect; the wording itself is clear.

### 9. LOW: Smaller issues
| # | Issue | Where | Persona / viewport | Evidence |
|---|---|---|---|---|
| 9a | Photo banner takes about 208 of 568px, so Password + "Log in" sit below the fold after "Continue with email" (worse with the on-screen keyboard, which wasn't simulated) | `/login` | jake, iPhone SE 320x568 | `evidence/08-login-fields-below-fold_jake_iphone-se-320x568.png` |
| 9b | "Forgot password?" from a scrolled login opens the reset page already scrolled down (logo off screen) | `/forgot-password` | jake, iPhone SE 320x568 | `evidence/09-forgot-password-opens-scrolled_jake_iphone-se-320x568.png` |
| 9c | Google sign-in error stays above the email form after switching to email and pushes "Log in" down | `/login` | kerry, Desktop Edge 1280x720 | `evidence/10-google-error-persists_kerry_desktop-edge-1280x720.png` |
| 9d | 404 tab title is just "Subbies". No "Log in" link; the only hint is for contractors with upload links. (Missing title is a known, deliberate trade-off per the comment in `app/not-found.tsx`.) | `/anything-missing` | kerry, Desktop Edge 1280x720 | `evidence/11-404-page_kerry_desktop-edge-1280x720.png` |
| 9e | Third-party services table clipped by about 30px, scrolls inside its box | `/privacy` | sana, Pixel 7 412x839 | `evidence/12-privacy-table-clipped_sana_pixel7-412x839.png` |
| 9f | Floating "uploaded" card overlaps the mock dashboard header (also at 100%, probably intentional layering) | `/` | ron, Desktop Chrome, 640x360 zoom layout | `evidence/13-home-floating-card-overlap-zoom_ron_desktop-chrome-640x360-zoom.png` |

### Checked and NOT a problem (tool false positives)
- **Signup consent checkbox 18x18px:** flagged by four personas. The input sits inside a padded `<label htmlFor="terms">` (`app/signup/page.tsx:251`), so the whole row is the tap target. Not a real issue. It is still recorded as a "known bug" annotation in 3 tests; drop it when convenient. Evidence: `evidence/14-checkbox-18px-false-positive_ron_desktop-chrome-1280x720.png`
- **Pricing FAQ "8 overlaps" at 200% zoom** (ron) and **privacy headings overlap at zoom** (sana): the check counted collapsed or hidden text, and the screenshots show no overlap.
- **Pricing zoom at 160px layout** (jake, 200% zoom on a 320px phone): below the 320px reflow requirement, so it doesn't count.
- **Contrast:** every measured grey text passed (lowest was 4.58:1 on the home "Example" / "just now" labels, which barely passes 4.5:1).

---

## What looked fine
- The home page and How it works explain the product clearly. Pricing is two taps away on mobile and one click on desktop. Prices are unmistakably AUD (A$ on every card, a currency FAQ, "Prices in AUD" in the footer), and the zh-CN locale didn't reformat anything.
- Signup and login **passed the 200% zoom check** (no sideways scroll, nothing cut off). Fields have real visible labels, with no placeholder-only fields.
- Empty fields, bad emails, short passwords and the unticked box are all caught before submit. Input is kept after a failed submit. Terms/Privacy links open a new tab, so the form survives.
- Google sign-in fails gracefully and points to email. Forgot password gives a plain error. The 404 page's "Go home" works. `/dashboard` redirects signed-out users to `/login`.

## Could not test
- **Logged-in dashboard:** out of scope for this run.
- **Real Firefox and real Safari/WebKit:** the browser downloads are blocked by this environment's network policy. Every persona ran on Chromium, and the "iPhone SE" persona is Chromium on an iPhone SE screen. Safari-only bugs (iOS form zoom, 100vh, date inputs) are untested.
- **Production (https://subbies-hazel.vercel.app):** the host isn't on this environment's network allowlist, so the production deploy wasn't compared to `main`.
- **Real auth outcomes:** wrong-password wording from a live backend, the "check your email" screens, reset email, the Google OAuth hand-off. The backend was dead on purpose.
- **Contact form:** not submitted, per the brief.
- **On-screen keyboard overlap and browser Forward:** not simulated.

## Fix first (my order)
1. **Privacy banner vs. required consent (#1)**: decide if signups are live. It's a one-line call either way, and it's what a careful buyer sees right before handing over data.
2. **Raw auth errors (#2)**: map network/unknown errors on login and signup to a plain message, like forgot-password already does. Small change, hits every user with bad signal.
3. **Mobile pricing table (#3)**: sticky feature column and plan headers, or stacked cards. Pricing is the page dave and sana came for.
4. **Card/day-7 + GST line on signup and pricing (#5)**: trust and ACL-style price clarity.
5. **Home preview at 320px (#4)**: first impression on small phones.

Everything below that is polish.

---

## Tests (21, compiled by the tool, replayed green with no model)

Replay: `npm run test:e2e` against a build running on :3000, or `BASE_URL=<url> npx playwright test web-agent-testers/tests --trace off`. The `known bug` annotations don't fail a test: they flip to `bug fixed` once the bug is gone.

**Run them against the same dead-backend local build**, not production. Some paths assert the network-error state, and none should ever be pointed at real auth:
```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy npm run build && NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy npm start
```

| Test | Path it guards | Known bugs it reports |
|---|---|---|
| dave-compare-pricing | home → pricing → plans, trial + currency FAQ | none |
| dave-read-terms-billing | terms §7 billing | none |
| dave-signup-mistakes | signup: empty, bad email, short pw, unticked box, Terms tab, back, submit | "Failed to fetch" (#2); checkbox size (false positive) |
| dave-privacy-draft-banner | /privacy | invalid-policy banner (#1) |
| kerry-login-mistakes-and-reset | login mistakes → forgot password → back | "Failed to fetch" (#2). Dead-backend only |
| kerry-google-signin-fallback | Google fails → email form | none. Dead-backend only |
| kerry-404-recovery | 404 → Go home | 404 tab title (#9d) |
| kerry-back-button-mid-form | login → Create one → back | none (lost input isn't checkable by text) |
| ron-pricing | home + pricing with zoom/contrast/size checks | home overlap at zoom (#9f) |
| ron-signup-empty-and-short | signup empty + short pw, zoom checks | checkbox size (false positive) |
| ron-login-empty | login empty submit, zoom + size checks | none |
| wei-understand-and-price | home → how it works → pricing (zh-CN) | none |
| wei-signup-errors | signup mistakes then submit (zh-CN) | "Failed to fetch" (#2) |
| wei-login-and-reset | login, bad email, forgot password (zh-CN) | "Failed to fetch" (#2) |
| jake-home-preview | scroll to home preview (320px) | none (#4 is screenshot only) |
| jake-signup-typos | menu → pricing → signup typos → submit | pricing zoom at 160px (not a real issue), checkbox size, no friendly network message (#2) |
| jake-login-typo | menu → login → bad email → forgot password | none |
| sana-compare-plans | menu → pricing → swipe table | none (#3 is screenshot only) |
| sana-signup-back | signup → back → return → Terms tab | company name lost (#6); checkbox size |
| sana-forgot-password | login → forgot pw, bad then valid-looking email | none. Dead-backend only |
| sana-privacy-page | /privacy | none (asserts the banner is visible) |

Traces for each test are in `traces/`. `wat compile --check` confirms all 21 tests match their traces.

---

## How this was run (read this before trusting the labels)
- **Plugin install worked:** `claude plugin marketplace add pierridotite/web-agent-testers` + `claude plugin install web-agent-testers@web-agent-testers` succeeded. The already-running session doesn't hot-load new plugins, so the `test-site` skill was **followed step by step from its own `SKILL.md`**. Each persona was a subagent told to follow the plugin's `agents/web-tester.md` brief verbatim, driving the plugin's own `wat` command. Traces, tests, run logs and the HTML report are the tool's real output, not a hand-written imitation.
- **Custom personas:** the six personas above were added to the plugin's `personas.json` (a local copy in the container). They're saved in `personas.custom.json` so the run can be repeated.
- **Chromium only:** `wat setup --check` showed WebKit and Firefox not installed, and downloading them is blocked by the environment's network policy. kerry was moved from Firefox to Desktop Edge (Chromium). jake uses `"browser": "chromium"` with the iPhone SE device profile. Both are flagged in the persona list.
- **Safety:** made-up data only (`*@example.com`), no real credentials, contact form never submitted, no payment step reached, production never touched, auth backend unreachable by design. One tester (ron) ran a read-only grep of the source against the brief's "only wat" rule. No files were changed.
- **Not in git:** `runs/*` screenshots and logs (86 MB), `run/`, `report/` (the HTML report, regenerate with `wat report`), `signin/`. The per-persona `runs/*/report.md` files are committed.
