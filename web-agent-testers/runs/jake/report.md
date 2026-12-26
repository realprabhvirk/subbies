jake · iPhone SE screen 320x568, Chromium engine (not WebKit/Safari) · en-AU · looked for what Subbies does, its price, sign-up with typos, login, forgot password.

Test setup: local production build with a deliberately dead auth backend. The failed auth request (127.0.0.1:54321, ERR_CONNECTION_REFUSED) is expected and is not a bug. All data was made up. The contact form was not used and no payment step was reached.

## Problems, most serious first

All at viewport 320x568. Screenshot paths are relative to the repo root (/home/user/subbies).

1. **Home page example dashboard is broken on a small screen.** "EXPIRING" runs into "EXPIRED" and "EXPIRED" is clipped at the card edge. The header reads "APEX BUILD GROUP ...". Contractor names and roles are cut to "Apex ...", "Scaffol...", "Plumber · ...". The preview also looked pale and washed out, still so after a 4 s wait. This is the picture that should show what the product does. Expected: readable labels and names. Page: / . Screenshots: web-agent-testers/runs/jake/039.png, 044.png. Sure about the clipping and overlap. The paleness may be a deliberate effect or a fade-in; contrast could not be measured (background image).
2. **A network failure on sign-up shows the raw text "Failed to fetch".** The failure itself comes from the dead backend, but on a building site with poor signal a real user could see the same words. Expected: something like "Couldn't connect. Check your signal and try again." Page: /signup. Screenshot: web-agent-testers/runs/jake/024.png. Sure about the text; real backend error messages were not testable. The message appears above the terms box, so it was visible here without hunting.
3. **Announcement pill on the home page is cut off:** "Invite your team on B...". The point of the message is lost. Page: / . Screenshot: web-agent-testers/runs/jake/001.png. Sure.
4. **"Forgot password?" opens the reset page already scrolled down (66 of 66 px),** so the logo and top of the page are off screen. Expected: the page starts at the top. Page: /forgot-password, coming from a scrolled /login. Screenshot: web-agent-testers/runs/jake/035.png. Sure it happened; small effect.
5. **Login: the photo banner takes about the top third (~208 of 568 px).** After tapping "Continue with email", the Password field and "Log in" button are below the screen and need a scroll. With the keyboard open there would be even less room (keyboard not simulated: this is an estimate). Page: /login. Screenshots: web-agent-testers/runs/jake/029.png, 032.png.
6. **Form errors are the browser's own pop-up bubbles only,** one at a time. They are clear, but they cover the next field or the terms text. When sign-up is sent empty, the bubble points at "Company name" and that field's label has scrolled off the top. The wording and look differ by browser, and they disappear after a moment. Pages: /signup, /login. Screenshots: web-agent-testers/runs/jake/010.png, 014.png, 017.png, 019.png, 031.png. Sure; this is a design choice more than a defect.
7. **Terms checkbox is 18x18 px** (needs 24x24). Ringed: web-agent-testers/runs/jake/009.png. Page: /signup. The box is measured correctly, but it appears to be inside a label whose text is also tappable, which would make the real target much larger. I could not tap the label text with the tool to confirm, so this is probably minor or not a problem.
8. **Zoom check on /pricing:** at 200% on this phone (160 px layout) there were 34 problems (sideways scroll, clipped plan text, overlapping FAQ text). Ringed: web-agent-testers/runs/jake/006.png. This is narrower than the 320 px reflow requirement, so treat it as low priority. It is recorded in the signup-typos test as a bug and may be worth removing from that test.

Smaller note: in the open mobile menu, the hero shows below the menu panel rather than being covered (web-agent-testers/runs/jake/002.png). Not a problem for use.

Not flagged: controls with no name, placeholder-only fields, sideways scrolling at normal size. The tool marked keyboard focus on the Email and Password fields as "barely shown" (Jake taps, so not pursued). Login footer link "Terms" is 47.5x22 px; the tool treats it as a link in a sentence, exempt from the 24 px rule.

## What worked well
The menu is simple with big buttons, and pricing is two taps away (A$19/month Starter, "No per-contractor fees", "7 days free"). What Subbies does is clear from the first screen. Fields have proper labels, the main buttons are large, and the typed values were kept after each error.

## Not tested
Pricing plans beyond Starter were not read screen by screen. Google sign-in, a real account, a real keyboard overlay and real Safari/WebKit were not tested.

## Paths saved (web-agent-testers/tests/)
- jake-signup-typos.spec.ts: menu, pricing, start trial, sign-up with empty, bad email, short password, unticked terms, then submit. Checks A$19 and /signup. Known bugs: zoom on pricing, checkbox size, no "Check your connection" message.
- jake-login-typo.spec.ts: menu, log in, continue with email, email without "@", forgot password, empty submit. Checks /login and the reset heading. No bugs recorded.
- jake-home-preview.spec.ts: scrolls the home page to the example dashboard. It holds no checks: the overlap and clipping (problem 1) are reported from screenshots only.
