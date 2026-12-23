# Final application review and participant guide release

Goal — Cover all application changes since 4c5dbb0 with Claude Opus 5.6 and publish the verified runtime.

Contracts — Checked against the personal Railway service, one replica, persistent SQLite, optional relay, owner-only test administration, weekly draw priority and illustrated guide decisions. Preserve the domain, secrets, group membership, existing data and Telegram assets. No merge, chat messages, live test draws or changes to the profiles and pin.

Files — Review source snapshot from 68e3c35, tests, public assets and runtime export. Record any follow-up edits and checks below.

Acceptance — Verify the actual review model, assess findings, run the offline suite on clean files and check simulated flows. Verify CI, production service, volume, readiness, startup, asset parity and unsigned API rejection.

## Follow-up contracts

- Keep the existing confirmed weekly eligibility and the group read policy. Choose the relay invitation at delivery, including delayed status replies and retries. Old outbox payloads remain readable. Preserve one fallback after definitive media rejection and normal retries after unknown outcomes. No database or contact changes.
- In public/stray.js, direct non-main branches to pull request search and explain how to open one. In public/app.js keep conflict recovery and abort semantics when handling non-JSON failures. Add a short owner visibility note in public/index.html and style it in app.css. Update src/coffee.js, src/bot.js and regression tests.

## Review and verification

- Claude Opus 5.6 reviewed the current application, tests, guide, artwork sources and pilot documentation at 68e3c35 with the change list since 4c5dbb0. It found no pilot blockers. A second static review confirmed all five follow-ups and recommended shipping. Binary assets were outside the model input. The GIF probe identified 50 frames at 720 × 720 over five seconds. The compressed city catalog passed its integrity check.
- The 60 offline tests include the weekly cutoff, a persisted retry, status replies, fork branch links, guide disclosure and the separate GIF timeout. Local Chrome with simulated Telegram and HTTP 502 responses verified the readable error and retry after HTML and JSON failures during startup and signup. The selected format survived and a successful retry created one enrollment.
- Old queued notices remain in their original format. An ambiguous Telegram upload timeout can still lead to a duplicate retry. The native Telegram clients, actual message delivery and external pull requests were not exercised. No schema migration or new backup is needed for this change to the existing v7 deployment.
