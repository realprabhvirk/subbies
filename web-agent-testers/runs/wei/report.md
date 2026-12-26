# Persona report: wei

**Wei**, 39, site supervisor, Mandarin first language. Desktop Chrome (Chromium 159), 1280x720, locale zh-CN, http://localhost:3000 (local production build, auth backend deliberately dead). Tried: understand Subbies, find the price, find sign-up and log-in, make form mistakes, reset a password.

## Problems, most serious first

1. **Sign-up and log-in show the raw browser error "Failed to fetch"** (Medium; sure it is shown, cause here is the dead backend).
   - The backend failing is expected in this environment. The wording is the finding: if a real user's connection drops, they would presumably see the same text. It does not say what happened or what to do, and it is technical English.
   - Expected: a plain sentence, like the one forgot-password already shows ("Something went wrong. Try again in a moment.").
   - `/signup`: `web-agent-testers/runs/wei/035.png`. `/login`: `web-agent-testers/runs/wei/051.png`. Compare `/forgot-password`: `web-agent-testers/runs/wei/044.png`.
   - Recorded as a known bug in `wei-signup-errors` and `wei-login-and-reset`. Those checks only mean something while the backend is unreachable; with a working backend they will report "fixed" without the code having changed.

2. **Form errors are only the browser's own bubbles** (Low; design observation).
   - Empty field, `wei@`, 3-character password and unticked box each get a bubble that disappears and shows one error at a time. There is no lasting message on the page next to the field.
   - `/signup`: `023.png` (empty), `027.png` (`wei@`), `030.png` (short password), `032.png` (checkbox). `/login`: `040.png`. All in `web-agent-testers/runs/wei/`.
   - **Language: not verified.** In this test browser the bubbles were in English despite the zh-CN locale, because their language follows the browser's own UI language. I expect a real Chrome with a Chinese UI to show them in Chinese on the English page (which would help this persona more than hurt), but I did not observe it.
   - The bubbles cover the next label or text while open (the Password label in `027.png`, the Terms line in `032.png`).

3. **After an empty submit, the label of the field in error is scrolled off the top** (Low; sure at 1280x720).
   - The focused "Company name" box is at the very top edge and its label is out of view, so only "Please fill out this field." is left to read. `/signup`: `web-agent-testers/runs/wei/023.png`.

4. **Terms checkbox is 18x18 px** (Very low). Flagged by the screen list. The text beside it appears to be its label, which would make the real target bigger; I did not measure or click-test that. `web-agent-testers/runs/wei/022.png`.

Minor, judgement only: "Subbies", "workers comp" and "cleared for site" are Australian slang or idiom that a slow English reader may not know. The home page example dashboard and the "Invite your team" pill help less than the plain subtitle does.

## What worked well
- What it is: the home page subtitle and How it works (numbered steps, picture of the upload screen) are clear.
- Price: A$19 / A$39 / A$79 per month, "A$" on every card and in the table, a "What currency are prices in?" answer ("All prices are in Australian dollars, per month.") and "Prices in AUD." in the footer. Nothing was reformatted by the zh-CN locale. The example date 30/06/2027 is day/month but unambiguous. I saw no GST mention on the pricing page, and a search for "GST" in app, components and lib found nothing; the owner may want to say whether prices include it.
- Sign-up is one click from the header of each marketing page visited; all fields checked have visible labels as their names (no placeholder-only fields seen on sign-up, log-in or forgot password). "At least 8 characters." is shown before typing. The email field name check passed (`052.png`).

## Not tested
Continue with Google (leaves the site; only its button and disclosure text were seen), contact form, real account creation, reset email, anything signed in, the Chinese-language browser bubbles (see 2).

## Paths saved
| Name | What it does | Known bugs |
| --- | --- | --- |
| `understand-and-price` | Home, How it works, Pricing, currency and free-trial questions | none |
| `signup-errors` | Sign-up: empty, `wei@`, short password, unticked box, then submit | "Failed to fetch" shown |
| `login-and-reset` | Log in by email, `wei@`, forgot password, then log in again | "Failed to fetch" shown |

Tests: `web-agent-testers/tests/wei-*.spec.ts`. Traces: `web-agent-testers/traces/wei-*.trace.json`. The tests were compiled but not replayed by me.

Note: during one `wat` command the agent proxy reported a rejected connection to `subbies-hazel.vercel.app`. I did not navigate there and found no trace of it in my session log; the source of the request is unknown to me.
