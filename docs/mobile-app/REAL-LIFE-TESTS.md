# Real-life interruption tests — instructions for the Subbies mobile app agent

**Who this is for:** the agent (or developer) building the Subbies iOS / Android
app. Read this before you build any flow that takes input, money, files or
time, and run every test below on a real device before calling a screen done.

**The rule:** your user *will* be interrupted. They are a builder on a site, a
subcontractor in a ute, a site manager in a meeting. Mom calls on the Pay
button. A text banner covers the CTA. The phone dies at 1%. Design every flow
so that an interruption at **any** moment leaves them able to carry on, with
nothing lost, nothing done twice, and nothing claimed that didn't happen.

The website already handles the web side of each of these (column "Web status",
from the audit in the PR that added this file). Reuse its rules and server
behaviour; don't re-invent them, and don't weaken them for the app.

## Non-negotiables (same as web)

- **Never persist secrets locally in plain storage.** No passwords, session
  tokens, one-time codes, card/bank details or contractor document bytes in
  AsyncStorage / SharedPreferences / UserDefaults / plain SQLite. Session
  tokens go in the Keychain (iOS) / EncryptedSharedPreferences or Keystore
  (Android). Drafts follow `lib/drafts/draft-logic.ts`: plain field values
  only, sensitive names dropped, 7-day expiry, cleared on sign-out, scoped to
  the company id.
- **Never fake a server outcome.** Optimistic UI may show "Uploading…" or
  "Saving…", never "Approved", "Paid" or "Submitted" before the server says so.
  A payment is only active once Stripe + our webhook/reconcile say so.
- **Never relax security for convenience.** Session expiry, token rotation,
  RLS and server-side checks stay exactly as strict. "Remember me" means a
  refresh token in secure storage, not a longer-lived access token.
- **Every retry must be idempotent.** Assume the request went through and the
  response was lost. The server already treats a replayed document confirm as
  success (`isReplayOfRegisteredBatch`) and closes older open Stripe Checkout
  sessions before opening a new one.

---

## The 13 scenarios

Each has: what happens, what the app must do, how to test it, and what the
website does today.

### 1. Mom calls right when they hit Pay

**What happens.** An incoming call (or FaceTime, WhatsApp call) takes the
screen as the Pay / Start plan button is tapped. The app goes to the
background mid-request, or mid-Stripe sheet.

**Expected app behaviour.**
- The payment request is idempotent: send a Stripe idempotency key derived
  from the company + plan + attempt, and use our server's "one open checkout
  at a time" rule (`expireOpenCheckoutSessions` in
  `app/dashboard/settings/billing-actions.ts`).
- On return, never show a spinner from before the call. Re-read state from
  the server: active → success screen; not yet confirmed → "We're confirming
  your payment — don't pay again" with a **Check again** button (web does this
  with `?checkout=processing`); abandoned → "Nothing was charged".
- With Stripe's native PaymentSheet / Apple Pay / Google Pay, handle the
  sheet being dismissed by the system (`canceled` vs `failed` vs unknown) and
  re-check the server before offering Pay again.
- iOS: observe `UIApplication.willResignActiveNotification` /
  `didBecomeActiveNotification`; Android: `onPause`/`onResume` (or
  `Lifecycle.Event`). On resume from a call, refetch billing state.

**Test steps.**
1. Start a plan. While the button shows its spinner, call the device from
   another phone and answer. Talk 30s, hang up, return to the app.
2. Repeat with the Stripe sheet open, and again just after confirming payment.
3. Each time: exactly one subscription in Stripe, the screen tells the truth,
   and no button is stuck spinning.
4. Double-tap Pay fast; open the plan screen on two devices and pay on both:
   only one subscription can complete.

**Web status: fixed.** Double-start/second tab can't create two payable
checkouts (older open sessions are expired before a new one). Back from Stripe
resets stuck buttons (`pageshow`). A paid-but-unconfirmed return now says
"confirming, don't pay again" instead of "cancelled". A dropped connection
while starting checkout shows a message, not an endless spinner.

### 2. A text/notification pops up right over the Pay button

**What happens.** A banner notification slides over the top (iOS) or a
heads-up notification covers the top/bottom (Android) right where the CTA is;
the user taps the banner by accident and leaves the app.

**Expected app behaviour.**
- Primary CTAs live in a bottom action bar that respects the safe area
  (`safeAreaInsets` / `WindowInsets`) and sits above the keyboard
  (`keyboardLayoutGuide` on iOS 15+, `WindowInsetsCompat.Type.ime()` on
  Android, `adjustResize`).
- Leaving the app via a notification is just another interruption: state is
  restored on return (see 6 and 12). Nothing irreversible happens on a single
  stray tap: destructive or paying actions need a confirm step.
- Don't place the only CTA in the top 100pt where banners land.

**Test steps.**
1. Send yourself a message while the Pay/Submit screen is open; tap the
   banner; return. Screen, inputs and scroll position are intact.
2. With the keyboard open on every form, the primary button is visible and
   tappable without dismissing the keyboard.
3. Test on a notched iPhone, a Dynamic Island iPhone, an iPhone SE, and an
   Android phone with gesture nav and with 3-button nav.

**Web status: fixed (where it applies).** Bottom sheets now lift above the iOS
keyboard (`useKeyboardInset`) and pad for the home indicator
(`env(safe-area-inset-bottom)`); Android Chrome resizes the page for the
keyboard site-wide (`interactive-widget=resizes-content`). The site has no
sticky bottom bar covered by browser chrome. Notifications covering a CTA are
OS chrome the web can't control: **mobile-only** beyond that.

### 3. Face ID fails, no passcode fallback

**What happens.** Wet hands, gloves, sunglasses, a mask, a cracked sensor: the
biometric check fails and the user is locked out of their own account.

**Expected app behaviour.**
- Biometrics are a convenience unlock on top of a real session, never the
  only way in. iOS: `LAPolicy.deviceOwnerAuthentication` (falls back to the
  device passcode), not `...WithBiometrics` alone; set
  `localizedFallbackTitle`. Android: `BiometricPrompt` with
  `setAllowedAuthenticators(BIOMETRIC_STRONG or DEVICE_CREDENTIAL)`.
- After the OS fallback fails too, offer "Log in with email and password"
  (and Google, where enabled), which re-runs the normal Supabase sign-in.
- Handle `biometryLockout`, `biometryNotEnrolled`, `biometryNotAvailable`,
  user cancel, and the user changing enrolled faces/fingers (invalidate the
  Keychain item bound to biometrics; ask for the password again).
- Never store the password to "replay" it after biometrics. Store the refresh
  token in the Keychain with an access control; the server still decides.

**Test steps.**
1. Enable Face ID / fingerprint unlock. Cover the camera / use the wrong
   finger until it fails. The passcode fallback appears; entering it unlocks.
2. Lock out biometrics (5 failures). App still offers passcode, then password.
3. Remove all enrolled biometrics in Settings; reopen: app falls back to
   password login without crashing.
4. Add a new face/finger: the app asks for the password before re-enabling.

**Web status: mobile-only.** The website has no biometric unlock (it uses
email/password and Google). Password managers/passkeys are the browser's job.

### 4. Accidental swipe back mid sign-up

**What happens.** The left-edge back swipe (iOS) or back gesture (Android) fires
while the user is halfway through sign-up or "Add contractor".

**Expected app behaviour.**
- Multi-step forms keep their state in a view model / store that survives
  popping and re-pushing the screen, backed by a local draft (rule above).
- If leaving would lose work, intercept the gesture
  (`UIAdaptivePresentationControllerDelegate` /
  `isModalInPresentation`, `navigationController.interactivePopGestureRecognizer`
  guard; Android `OnBackPressedCallback` / predictive back) and confirm, or
  simply keep the draft and restore it on return with a "Draft restored ·
  Discard" notice.
- Step position is part of the draft (web stores `step`).
- Never save the password or the terms tick in the draft: they're re-entered.

**Test steps.**
1. Fill sign-up company + email + password; swipe back; go forward again:
   company + email are back, password is empty, a "Draft restored" notice
   shows with a Discard option.
2. In Add contractor, reach step 2, untick a document, swipe back to the list,
   reopen Add contractor: step 2 with the same ticks.
3. Submit successfully: reopening the form shows an empty form (draft cleared).

**Web status: fixed.** Sign-up (company name + email only), Add contractor
(details, ticked documents and step), Company settings and Contact autosave to
this device, restore after back/refresh/tab kill with a "Draft restored ·
Discard draft · Keep" notice, and warn before closing the tab with unsaved
work. Drafts never include passwords, codes, tokens or files, expire after 7
days and are cleared on sign-out.

### 5. Leave the app to copy a 2FA / verification code; it expires meanwhile

**What happens.** The user switches to Mail/Messages for the code, gets
distracted, comes back after the code has expired, or the app was killed in the
background and the code screen is gone.

**Expected app behaviour.**
- Code fields: one field, `textContentType = .oneTimeCode` (iOS) /
  `autofillHints = AUTOFILL_HINT_SMS_OTP` + SMS Retriever / User Consent API
  (Android), numeric keypad, accept paste of "Your code is 123 456" and strip
  to digits.
- Say the expiry up front ("expires in 10 minutes"), show a Resend with a
  cooldown, and on an expired code say "That code expired — we've sent a new
  one" or offer Resend, never a dead end.
- The code screen is restorable: if the OS kills the app, reopening returns to
  "enter the code we sent to …" (persist *that a code was requested*, never the
  code).
- Email links (confirm email, reset password, invites) must open the app via
  Universal Links / App Links to the right screen, and fall back to the web
  page if the app isn't installed. After the link signs them in, return them
  to where they started (deep-link return; see the web `redirectTo` rule in
  `lib/auth/redirect-path.ts`: same-origin paths only).

**Test steps.**
1. Request the account-deletion code. Background the app, open Mail, wait 11
   minutes, come back, enter the code: clear "expired" message + working Resend.
2. Paste a whole SMS/email sentence into the code field: it becomes 6 digits.
3. Request a code, force-quit the app, reopen: you're back on the code screen.
4. Tap a password-reset email link on a phone with the app installed: the app
   opens on the reset screen; without the app, the website opens.

**Web status: already fine.** The deletion code field already uses
`autocomplete="one-time-code"`, numeric input mode, strips pasted text to
digits, states "expires in 10 minutes", has Resend with a cooldown, and an
expired code says "That code has expired. Request a new one." No change needed.

### 6. Switch apps mid-upload; the OS kills the app in the background; draft gone

**What happens.** A subcontractor starts uploading three certificate photos,
switches to their camera app or answers a message, and iOS/Android suspends or
kills the app. The upload dies; when they return, everything they picked is gone.

**Expected app behaviour.**
- Use background-capable transfers: iOS `URLSession` with a
  `background` configuration (uploads continue after suspension and even
  termination; handle `application(_:handleEventsForBackgroundURLSession:)`);
  Android `WorkManager` with an expedited/long-running worker and a
  foreground notification for large batches.
- Upload to the signed Storage URL first, then one confirm call, exactly like
  web (`requestDocumentUpload` → upload → `submitStagedDocuments`). Track
  per-file "already uploaded" state so a retry only sends what's missing.
- Persist the staging queue (file *references* in the app sandbox + which
  have uploaded) so a cold start can resume or show "2 of 3 uploaded — tap to
  finish". Delete sandbox copies after confirm. Document images are sensitive:
  keep them in the app's private container, excluded from backups, and never
  in a shared photo library.
- The confirm is idempotent: if the response was lost, re-sending the same
  paths returns success (server already does this). No duplicate records.
- Progress is truthful: "Uploading 2 of 3", then "Saving…", then the server's
  real status. Never "Submitted" before the confirm returns ok.

**Test steps.**
1. Pick 3 large photos, tap Submit, immediately switch to another app for 2
   minutes. Return: either finished, or a clear "continue" with the remaining
   files, never a frozen spinner.
2. Same, but force-kill the app mid-upload, then reopen.
3. Turn on Airplane Mode after file 1 of 3 uploads; tap Submit again after
   turning it off: only files 2 and 3 are sent; one set of records exists.
4. Make the confirm's response fail (proxy/charles throttling): retry returns
   success, the company sees one submission, one notification email.

**Web status: fixed (as far as a browser allows).** A thrown/dropped call no
longer leaves "Uploading…" spinning: it says what happened and keeps the files
attached. A retry skips files already in Storage and the server treats a
replayed confirm as success (no duplicate records, no "already submitted"
error). Progress shows "Uploading n of m", then "Saving…". Closing the tab
mid-upload or with picked files asks first. Photo uploads on projects can't
spin forever on an aborted/timeout request. A browser can't continue an upload
after the tab is killed or keep `File` objects across a reload: that part is
**mobile-only** (background URLSession / WorkManager).

### 7. Screen Time locks the app out

**What happens.** A Screen Time / Digital Wellbeing / Family Link limit, or a
Downtime schedule, blocks the app mid-task. Some business phones are managed
(MDM) with similar limits.

**Expected app behaviour.**
- Assume the app can vanish at any second (it's treated like backgrounding):
  everything above (drafts, upload queue, idempotent confirms) must already
  cover it.
- On return (limit lifted, "One more minute", parent approval), the app comes
  back to the same screen with the same data, revalidated (see 12).
- Don't fight it: no tricks to evade Screen Time; it's the user's/owner's
  choice. If the app ships with the Screen Time API / Family Controls, only for
  features the user asked for.
- Time-critical tasks (e.g. "your certificate expires today") are also sent by
  email, so a locked app never hides a deadline.

**Test steps.**
1. Set a 1-minute app limit for Subbies. Start Add contractor, wait for the
   lock. Approve "One more minute" or lift the limit: the form is intact.
2. Same during an upload (expect background transfer to continue or resume).

**Web status: mobile-only.** Screen Time can also block Safari/websites; when it
does, the web's draft autosave and upload retry (scenarios 4 and 6) are what
protect the work. Nothing Screen Time-specific to change on the website.

### 8. AirPods die; video audio blasts out loud in class

**What happens.** Bluetooth audio disconnects and the audio route falls back to
the loudspeaker — in a meeting, on site, or in class.

**Expected app behaviour.**
- Any media (onboarding/how-it-works videos, voice notes) **pauses** when the
  route changes away from headphones. iOS: observe
  `AVAudioSession.routeChangeNotification`, pause on
  `.oldDeviceUnavailable`. Android: register for
  `AudioManager.ACTION_AUDIO_BECOMING_NOISY` and pause.
- Respect the silent switch: use the `.ambient` category (or `.playback`
  only for media the user explicitly started). Autoplaying video is muted.
- Handle audio interruptions (calls, Siri, other apps) with
  `AVAudioSession.interruptionNotification` / audio focus loss
  (`AUDIOFOCUS_LOSS*`): pause, and don't auto-resume loudly.

**Test steps.**
1. Play any in-app video with Bluetooth headphones; turn the headphones off:
   playback pauses, nothing plays from the speaker.
2. Same with wired headphones unplugged.
3. Toggle the silent switch / ringer mode: autoplay content stays silent.

**Web status: already fine.** The website has no audio: there are no `<video>`
or `<audio>` elements in the app (marketing visuals are images/CSS). Nothing
can blast out. Keep it that way, or mute + `playsinline` any future video.

### 9. Alarm goes off while recording

**What happens.** A clock alarm, timer, or call interrupts an active camera or
microphone capture (e.g. photographing a document or recording a site video).

**Expected app behaviour.**
- Camera/mic capture handles interruptions: iOS
  `AVCaptureSession.wasInterruptedNotification` /
  `interruptionEndedNotification` and `AVAudioSession` interruptions; Android
  CameraX lifecycle binding and audio focus.
- Save what was captured up to the interruption (finalise the file), show
  "Recording stopped by an interruption — keep it or retake", never discard
  silently.
- Document photos: after capture, hand off to the upload queue immediately
  (scenario 6) so a later interruption can't lose the shot.

**Test steps.**
1. Set an alarm for 30s; start capturing a document photo/video; let the alarm
   fire; dismiss it. The capture is saved or cleanly cancelled with a choice.
2. Same with an incoming call during capture.

**Web status: mobile-only.** The website doesn't record: "Add a file or take a
photo" hands off to the OS camera via a file input, and the OS owns that
interruption. The picked file then goes through scenario 6's protections.

### 10. Low Power Mode turns on

**What happens.** The battery hits 20% and Low Power Mode / Battery Saver kicks
in: background refresh stops, network may be deferred, animations and timers
are throttled, the CPU slows.

**Expected app behaviour.**
- Check `ProcessInfo.processInfo.isLowPowerModeEnabled` and
  `NSProcessInfoPowerStateDidChange` (iOS) / `PowerManager.isPowerSaveMode`
  (Android): pause non-essential polling and prefetching, drop heavy
  animations, keep user-started uploads and saves going.
- Honour Reduce Motion (`UIAccessibility.isReduceMotionEnabled`,
  `Settings.Global.ANIMATOR_DURATION_SCALE`) and data saver
  (`ConnectivityManager.restrictBackgroundStatus`): smaller image downloads.
- Thermal state (`ProcessInfo.thermalState` `.serious`/`.critical`,
  Android `PowerManager.getCurrentThermalStatus()`): stop non-essential work,
  pause video, keep uploads but at lower concurrency.
- Never let a throttled timer fake progress or time out a save that's still
  in flight: timeouts generous, progress driven by real bytes.

**Test steps.**
1. Turn on Low Power Mode, then do a full upload, an Add contractor, a plan
   change: all complete; no background polling while idle.
2. With Reduce Motion on, no large animations.
3. Run the app hot (charging + heavy use) and check behaviour at
   `.serious` thermal state.

**Web status: already fine (and fixed where cheap).** The site already wraps
its motion in `prefers-reduced-motion` media queries. It does no background
polling. New: an offline banner and offline-aware save/upload messages, so a
throttled or dropped connection doesn't look like a dead spinner. A browser
can't read Low Power Mode or thermal state: that's **mobile-only**.

### 11. Phone dies at 1% mid-save

**What happens.** The device powers off between "Save" and the server answer.
Did it save? When the phone boots, the user doesn't know.

**Expected app behaviour.**
- Write the intent locally first (outbox / offline queue in SQLite with a
  unique client mutation id), then send. On next launch, replay unsent
  mutations; the server de-duplicates by that id (or by natural idempotency,
  like the document confirm replay).
- On next launch, tell the truth: "Your last change to Company settings was
  saved" or "wasn't saved — here it is, save again". Never silently drop it.
- Drafts and the outbox survive a hard power-off: use transactions, fsync'd
  writes (SQLite WAL), not in-memory state.

**Test steps.**
1. Edit Company settings, tap Save, pull the network immediately, then
   force-power-off the device. Boot, open the app: either it reports the save
   completed, or the edited values are back with a "not saved yet" notice.
2. Same for Add contractor and for a document submit.

**Web status: fixed (as far as a browser allows).** Drafts are written as you
type (debounced) and flushed on `pagehide`/tab hide, so a dead battery
mid-save leaves the typed values on the device to restore. The draft is only
cleared after the server confirms the save; a failed save keeps it. A
guaranteed replay queue needs native storage + background execution:
**mobile-only**.

### 12. Come back three days later to the same screen

**What happens.** The app (or tab) sat in the background for days. The session
expired, the data changed (documents approved, a contractor archived), and the
app build may be older than the server.

**Expected app behaviour.**
- On resume after more than ~5 minutes (`RESUME_REVALIDATE_AFTER_MS`),
  revalidate: refresh the session (Supabase refresh token from secure
  storage), refetch the visible screen, keep any typed draft.
- If the session can't be refreshed, show "Your session expired — log in
  again", and after login return to the same screen with the draft intact.
  Don't dump the user on the home screen.
- If the record being edited changed on the server meanwhile, say so before
  saving ("This was changed somewhere else since — check before saving"; web
  stores a `base` with each draft for this) instead of silently overwriting.
- If the app is too old for the API (version gate), say "Update Subbies to
  continue — your draft is kept" instead of failing requests.
- State restoration after OS kill: iOS `NSUserActivity` /
  `stateRestorationActivity` (SwiftUI `@SceneStorage`), Android
  `SavedStateHandle` / `rememberSaveable` + the persisted draft.

**Test steps.**
1. Open Company settings, type a change, background the app for 3 days (or
   expire the session server-side / change the device clock past the refresh
   token lifetime). Resume: "session expired" → log in → back on Company
   settings with the typed change and a "Draft restored" notice.
2. Edit the company name on the web while the app has a draft: the app's
   notice says it changed elsewhere.
3. Approve a document on the web while the app is backgrounded; resume after
   5+ minutes: the status is fresh without pulling to refresh.

**Web status: fixed.** Returning to a dashboard tab after 5+ minutes away
re-checks the session with the auth server and refreshes the page's data in
place (typed values kept). An expired session shows "Your session expired …
Log in again" linking to login with the exact page (query included) to come
back to; the login page explains why they're there. A save that bounces
because the session expired says so (instead of a generic error) and raises
the same banner. A tab that outlived a deploy ("Failed to find Server
Action") says "Subbies was updated while this page was open … refresh" with
the work kept. A restored draft whose underlying record changed says so.

### 13. Summary: users will do one of these — design for interruption

**For every new screen, before it ships, answer yes to all of these:**

1. If the app is killed right now, does the user get their work back?
2. If this request's response is lost, is retrying safe (no double charge,
   no duplicate record)?
3. Does the screen tell the truth after any interruption (no stuck spinner,
   no fake success)?
4. If the session expired meanwhile, does the user land back here after
   logging in?
5. Is the primary action reachable with the keyboard open, on the smallest
   supported phone, in every safe-area layout?
6. Does it work, or fail clearly, offline?
7. Is anything secret being stored to make 1–6 work? (Must be **no**.)

Automate what you can: UI tests that background/terminate the app mid-flow
(`XCUIApplication().terminate()` then relaunch; Android
`ActivityScenario.recreate()` and "Don't keep activities"), network link
conditioner / `adb shell svc wifi disable`, and a server test that replays
every mutating request twice.

**Web status: applied.** Every scenario above was audited for the website; see
the per-scenario status lines and the PR that added this file.

---

## Where the web implementation lives (reuse, don't reinvent)

| Concern | Web code |
| --- | --- |
| Draft rules (what's stored, expiry, sanitising) | `lib/drafts/draft-logic.ts` (+ tests) |
| Draft hook, leave guard, online state | `app/components/use-form-draft.ts`, `app/components/draft-notice.tsx` |
| Thrown/offline/stale-deploy/expired-session action failures | `lib/network/action-failure.ts`, `app/components/guard-action.ts` |
| Resume revalidation + session-expired banner | `lib/network/resume-logic.ts`, `app/dashboard/_components/session-resume.tsx` |
| Expired session → login with return path | `lib/supabase/middleware.ts`, `app/login/page.tsx`, `lib/auth/redirect-path.ts` |
| Upload retry without duplicates | `lib/uploads/retry-logic.ts`, `app/onboard/[token]/_components/onboard-checklist.tsx`, `submitStagedDocuments` in `app/onboard/[token]/actions.ts` |
| One payable checkout at a time; paid-but-unconfirmed return | `app/dashboard/settings/billing-actions.ts`, `app/billing/return/page.tsx` |
| Keyboard-safe bottom sheets | `lib/keyboard-safe.ts`, `app/components/use-keyboard-inset.ts`, `app/components/dialog.tsx` |
| One-time code field | `app/dashboard/settings/_components/delete-account-section.tsx` |
