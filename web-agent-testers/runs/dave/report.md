Dave (builder, 52), Desktop Chrome 159 (Chromium), 1280x720, en-AU, local production build at http://localhost:3000 with a deliberately dead auth backend. Tried: home, pricing comparison and FAQ, terms billing section, privacy, sign-up mistakes and back button.

## Problems, most serious first
All screenshot paths are under `web-agent-testers/runs/dave/`. Viewport for all: 1280x720 desktop.

1. **Privacy policy declares itself invalid** (/privacy). A red banner says "This privacy policy is not in use and is not valid. Subbies is currently in a testing phase... draft, has no legal effect". The sign-up checkbox still requires agreeing to it. Expected: a policy in force, or no sign-ups. I would not hand over my email or my subbies' insurance documents. Screenshot `055.png`; agreement checkbox in `024.png`. Sure it shows; the banner may be intentional for a pre-launch phase.
2. **Card requirement not shown where you decide** (/signup, /pricing top). Both say "7 days free on every plan". That a card is entered at signup and charged on day 7 showed only in a collapsed pricing FAQ and in terms section 7. The sign-up page has no mention of card, price or plan. Expected: one line beside the button. Screenshots `024.png`, `002.png`, `021.png`. Sure about the sign-up page; I did not read every line of the home page.
3. **Raw error "Failed to fetch" on sign-up** (/signup). The submit failing is expected here (backend unreachable in the test env, not a real bug). The wording is a real UX problem: anyone with a dropped connection would get developer jargon, with no hint to retry. Expected: a plain "Couldn't reach Subbies, check your connection and try again". Input and ticked box were kept. Screenshot `052.png`. Sure for a network failure; I did not see other server errors.
4. **No GST statement, no business identity** (/pricing, /terms). Prices are "Australian dollars, per month" with nothing about GST; terms name only "Subbies ... the operator", with no legal entity or ABN at the top. Expected: "inc. GST" or "plus GST", and who I am contracting with. Screenshots `002.png`, `021.png`, `018.png`. May be my mistake: I did not read all of the terms or the whole privacy policy.
5. **Sign-up input lost after going back** (/signup). After filling in, going Back to home and clicking "Start free trial" again, all fields were empty. Common browser behaviour, minor. The Terms link opens a new tab, so reading it loses nothing.
6. **Agreement checkbox is 18x18 px** (under 24x24), /signup. Screenshot `053.png` (ringed red). Minor: the label text beside it may also toggle it (not tested).

Backend note (not a real bug): request to 127.0.0.1:54321/auth/v1/signup refused (ERR_CONNECTION_REFUSED).

## What worked well
The home page says plainly what it does; three prices are visible with a clear side-by-side table and short FAQ. Empty fields, missing "@", short password and unticked box each got a clear browser message.

## Paths saved
- `compare-pricing` (`tests/dave-compare-pricing.spec.ts`): pricing, plans, FAQ on trial and currency. No bug checks.
- `read-terms-billing` (`tests/dave-read-terms-billing.spec.ts`): terms section 7. No bug checks.
- `signup-mistakes` (`tests/dave-signup-mistakes.spec.ts`): empty, bad email, short password, unticked box, Terms tab, back, submit. Bugs: "Failed to fetch" shown; checkbox 18x18. The first depends on the backend being unreachable.
- `privacy-draft-banner` (`tests/dave-privacy-draft-banner.spec.ts`): privacy page. Bug: invalid-policy banner.

Stopped before any account could be created. No contact form, payment or off-site navigation.
