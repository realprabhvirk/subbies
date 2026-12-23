# Ron: older user, 200% zoom, desktop

Persona `ron` (retired builder, 71), Desktop Chrome (Chromium 159), en-AU, 1280x720; zoom checks lay the page out at 640x360. Tried: home, pricing, signup (empty and 3-character password), login (email option, empty submit). Site: http://localhost:3000, local production build with a dead auth backend. No filled, valid form was submitted, so no backend errors came up.

No blocker found. All screenshot paths below are under `web-agent-testers/runs/ron/`.

## Problems, most serious first

1. **Form errors are only the browser's own small pop-up (minor to moderate).** `/signup` and `/login`, 1280x720.
   - What happened: one small bubble, for one field at a time; no error text is added to the page. On signup the page scrolls so the "Company name" label is off screen while its bubble shows (`037.png`). The password bubble covers the "At least 8 characters" hint (`042.png`). On login the bubble covers part of "Forgot password?" (`049.png`).
   - Expected: larger error text that stays next to each wrong field.
   - Certainty: seen in headless Chromium. Bubble size and timing differ between browsers. The wording itself is readable.
2. **Signup consent checkbox is 18x18 px (minor).** `/signup`. Measured 18 x 18 px, needs 24 x 24. Ringed: `032.png`. Recorded as a known bug.
   - Certainty: the size is measured. Its practical effect is probably small, because the checkbox takes its name from the sentence beside it, so the words are likely clickable. I could not confirm that by clicking them.
3. **Home: the floating "uploaded" card sits on the example dashboard's header (cosmetic).** `/`.
   - The zoom check reports "just now" and "Example" drawn over "Apex Build Group / Dashboard" (`003.png`). Recorded as a known bug in the pricing path.
   - The same covering shows at 100% (`001.png`), so it looks like a deliberate layered mock-up in the decorative example. The ringed 640x360 shot shows only the top of the page, so I did not see the zoomed overlap myself.

## Checker result that is probably a false alarm (not recorded as a bug)

`/pricing` zoom check: 8 "texts drawn over each other" (`010.png`), all between FAQ questions and answers. The FAQ is collapsed on screen and reads cleanly at 100% (`021.png`), so the check is most likely counting hidden answers. I did not look at the FAQ at 640x360 or open an answer, so confirm by hand.

## What worked well

- Signup and login passed the zoom check: no sideways scrolling, cut-off or overlap (`031.png`, `043.png`, `046.png`, `050.png`).
- Prices are large and clear (A$19, A$39, A$79 a month). "Log in" and "Start free trial" are easy to find at 100%.

## Checks that held

| Item | Measured | Screenshot |
|---|---|---|
| Home "Example" label, 14 px | 4.58:1 (needs 4.5, barely passes) | `006.png` |
| Home "just now", 14 px | 4.58:1 (barely passes) | `008.png` |
| Home contractor line, 16 px | 7.38:1 | `007.png` |
| Pricing descriptions and "/ month" | 7.38:1 | `012.png`, `013.png` |
| Pricing dark Business card text | 6.63:1 | `016.png` |
| Pricing "Coming soon", 14 px | 7.38:1 | `017.png` |
| Footer grey text | 7.00:1 | `024.png` to `026.png` |
| Footer "Privacy", "Terms" | 67x44 and 55x44 px | `027.png`, `028.png` |
| Login small "Privacy" link | 55x24 px (just meets) | `047.png` |
| "Forgot password?" | 138x24 px, 10.60:1 | `051.png`, `052.png` |

## Not covered

- Paths were clicked at 1280x720. Zoom was measured separately, so I did not use the collapsed menu that appears at 640x360 to find Log in or sign up.
- The OS or browser "large text" setting was not simulated.
- Grey text over background images or photos (home "No contractor sign-up" and "Works on any phone", signup side panel) cannot be measured by colour. The ones I looked at were readable.
- Not visited: the forgot-password page, legal pages, and most of the home page below the fold. "Continue with Google" was not clicked.

## Paths saved (`web-agent-testers/tests/`)

| Path | What it does | Known bugs |
|---|---|---|
| `ron-pricing.spec.ts` | Home, zoom check, pricing, contrast and size checks to the footer | Home overlap at zoom |
| `ron-signup-empty-and-short.spec.ts` | Start free trial, empty submit, 3-character password, zoom checks | 18x18 checkbox |
| `ron-login-empty.spec.ts` | Log in, Continue with email, empty submit, zoom and size checks | none |
