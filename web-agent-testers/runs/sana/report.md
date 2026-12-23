sana: Pixel 7 (412x839, Chromium 159, en-AU). Tried: compare plans, start sign-up and press back mid-form, forgot password, read privacy and terms. Local production build at http://localhost:3000 (auth backend dead on purpose).

## Problems, most serious first

1. **The plan comparison table can't be compared on a phone.** (sure)
   - The "Side by side" table is 372px wide and scrolls sideways 371px more.
   - The feature-name column scrolls away with it. After one swipe, only numbers and ticks remain, with no row labels.
   - The plan names (Starter/Business/Pro) do not stay at the top. Further down you see rows of bare ticks under no heading (011).
   - Only one full plan fits at a time.
   - Expected: feature names stay fixed on the left and plan names stay at the top, or the table stacks.
   - Page: /pricing. Screenshots: `web-agent-testers/runs/sana/008.png` (start), `010.png` (labels gone), `011.png` (no labels, no plan names).
   - The wat visibility check counts clipped row labels as visible, so this bug is not asserted in the test.

2. **The Privacy Policy says it is "not in use and is not valid", yet sign-up asks you to agree to it.** (sure that it shows on this build; whether it is intended during testing is for the owner)
   - A red banner reads: "This document is a draft, has no legal effect, and should not be relied on."
   - The sign-up checkbox requires "I agree to the Terms of Service and Privacy Policy".
   - The top of the Terms page had no such banner.
   - Page: /privacy. Screenshot: `runs/sana/048.png`.

3. **Sign-up loses everything typed when you press back and return.** (sure for returning by link; browser Forward not tested)
   - I filled company name and email, pressed back (went to the home page), then tapped "Start 7-day free trial". Both fields were empty.
   - Expected: at least company name and email kept.
   - wat has no Forward command, and Alt+Right did nothing in the headless browser. So pressing Forward to come back is **not tested**.
   - Page: /signup. Screenshots: `017.png` (filled), `020.png` (empty after return).

4. **The sign-up consent checkbox is 18 x 18 px** (under 24 x 24). (measured; may be overstated)
   - The label text next to it may also toggle it. I could not confirm that, because wat could not click the text.
   - Page: /signup. Screenshot: `runs/sana/015.png` (ringed red).

5. **The third-party services table on Privacy is clipped by about 30px** and scrolls sideways inside its box ("authentication, and" runs to the edge). (minor, sure)
   - Screenshots: `runs/sana/055.png`, `056.png`.

## Expected because of the dead test backend (not bugs)
- Forgot password with `sana@nope` or `sana.test@example.com` showed "Something went wrong. Try again in a moment." (request to 127.0.0.1:54321 refused). The message is readable and the email stays filled.
- Small note: `sana@nope` (no dot) passes the browser's format check and is sent to the server. I could not see what a live backend does with it.

## Unconfirmed, not counted
- The 200% zoom check on /privacy reported headings "drawn over" the intro paragraph (11 problems). The screenshot `057.png` shows no overlap, so it looks like a measuring artefact. I did not save it in a test.
- The same zoom check on /terms passed.

## What worked well
- Plan cards stack cleanly, with clear A$ prices and "7 days free". There is no monthly/annual toggle (monthly only).
- Terms and Privacy links in sign-up open a new tab, so typed data survives. Terms reads well and has a working "On this page" menu.
- Short-password and bad-email errors (`sana@@nope`) are caught with browser messages. Back from forgot password returns to /login.

## Not covered
- Form submission with a live backend, the contact form, any payment, and the browser Forward button.
- The empty-field sign-up submit was not tried.

## Paths saved (tests in `web-agent-testers/tests/`, traces in `web-agent-testers/traces/`)
| Name | What it does | Known bugs in test |
|---|---|---|
| sana-compare-plans | Menu, Pricing, scroll cards and swipe the comparison table | none asserted (finding 1 is screenshot only) |
| sana-signup-back | Sign-up, fill, back, return, Terms in new tab, short password | checkbox target size; company name gone after return |
| sana-forgot-password | Login, Continue with email, Forgot password, bad then valid-looking email, back | none (asserts the dead-backend error, so it will differ with a live backend) |
| sana-privacy-page | Open /privacy | none asserted (checks the draft banner is visible) |
