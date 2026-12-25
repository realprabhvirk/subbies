<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Building the iOS / Android app? Read this first

Before building any mobile screen that takes input, files, money or time, read
[`docs/mobile-app/REAL-LIFE-TESTS.md`](docs/mobile-app/REAL-LIFE-TESTS.md). It
lists the 13 real-life interruptions (calls on Pay, OS killing the app
mid-upload, Face ID failing, expired sessions after days away, …) with the
required app behaviour, platform APIs, concrete device tests, and what the
website already does. Every mobile flow must pass those tests, and must keep the
same security rules: no secrets in local storage, no faked approvals or
payments, idempotent retries.
