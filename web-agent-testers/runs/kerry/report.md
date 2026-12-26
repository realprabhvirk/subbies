kerry: Desktop Edge profile (Chromium 159, 1280x720), en-AU. Tried: login with typing mistakes, forgot password, Continue with Google / email, back button mid-form, 404.

Test environment note: the auth backend is deliberately unreachable (127.0.0.1:54321 refused). Failed submits are expected. Only how the screen handles them is reported below.

## Problems, most serious first

1. **Login shows the raw text "Failed to fetch"** (sure). Submitted kerry.test@example.com with password "ab1". Expected a plain sentence such as "We couldn't reach Subbies. Check your connection and try again." Forgot password and Google on the same site do give plain messages. The unreachable backend is the test env; showing the raw browser error is a UI problem that a dropped connection would also trigger.
   Page: /login. Screenshot: web-agent-testers/runs/kerry/009.png (1280x720). Recorded as a known bug in kerry-login-mistakes-and-reset.

2. **The typed email is lost and the email panel is closed again after leaving login and coming back** (sure, minor to medium). Seen after: Forgot password then browser Back (015.png, 016.png); and Create one then browser Back (035.png, 036.png). She has to reopen "Continue with email" and retype. The forgot-password field also did not carry over the email already typed on login (010.png). Collapsing and reopening the panel on the same page does keep it (023.png).
   Pages: /login, /forgot-password. Screenshots in web-agent-testers/runs/kerry/.

3. **404 page tab title is just "Subbies"** (sure, minor). Expected something like "Page not found · Subbies", as other pages have their own titles.
   Page: /this-page-does-not-exist. Screenshot: web-agent-testers/runs/kerry/026.png. Recorded as a known bug in kerry-404-recovery.

4. **404 offers Go home and Contact us but no Log in** (opinion, minor). The only hint, "Followed an upload link? Use the most recent email you received.", is aimed at contractors, not office staff. Go home does work. Screenshot: 026.png.

5. **The Google error stays on screen after moving to the email form** (minor, may be intended). It sits above the email fields and pushes Log in down. Screenshot: web-agent-testers/runs/kerry/024.png.

6. **Sign-up consent checkbox is 18x18 px** (flagged by the screen list, not measured with `wat bug size`; its text label may enlarge the target, which I did not test). Page: /signup. Screenshot: web-agent-testers/runs/kerry/032.png.

Not tested / cannot judge here: whether a real wrong password gives a clear message, the reset-link success screen, and the Google hand-off (backend unreachable). A too-short password is not checked on login before sending; that is normal for a login form. On login the age/terms sentence mentions only Google, also when the email form is open.

## What worked well
- Empty and badly formed emails and an empty password are stopped with the browser's own clear messages (004, 006, 012, 024.png). What was typed stays after a failed submit.
- Forgot password fails with "Something went wrong. Try again in a moment." (014.png). Google failure names the problem and offers email instead (019.png). "Back to log in", Show password and the 404 "Go home" are all easy to find.

## Paths saved (web-agent-testers/tests/kerry-*.spec.ts)
- login-mistakes-and-reset: empty, bad email, short password, forgot password, browser back. Known bug: "Failed to fetch" shown. Its replay expects the dead-backend errors, so it only holds against this kind of test env.
- google-signin-fallback: Google fails, then email form, collapse/reopen, empty password. Same env caveat.
- 404-recovery: 404, then Go home. Known bug: tab title.
- back-button-mid-form: login, Create one, type, browser Back, reopen email. No bug check in the test (a lost field value cannot be checked by visible text); see problem 2.
