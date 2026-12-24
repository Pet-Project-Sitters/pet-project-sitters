# Use the group infographic in private match introductions

Goal — Send the approved PNG as a photo on weekly matches and status replays.

Contracts — Checked against the group image, illustrated match, single contact, safe retries and personal Railway decisions. Only the media format changes. Preserve existing message captions, formatting, contact drafts, queued text notices, rejection fallback and retry rules. Keep the same service, volume, domain, credentials and database. No merge, group edits, manual draw or live test messages.

Files — src/bot.js, src/data, assets/telegram, scripts/render-exchange.mjs, tests, README.md and release evidence.

Acceptance — Verify the uploaded bytes against the group image, both contacts and /status, text fallback, retry and restart in offline simulations. Verify the clean export, CI, existing Railway target, deployment health and public file parity.

## Verification

- The bundled PNG and a clean Chromium render each matched the pinned source from 997f848 byte for byte. The runtime keeps a single copy. The multipart test checks sendPhoto, the 1280 × 1280 PNG, the formatted caption and the contact draft.
- All 60 Node 24 tests passed locally and in a clean export, including /status, privacy restrictions, definitive rejection, rate limiting, retry, duplicate updates and process restart. Two simulated weekly participants reached reciprocal contact drafts. A separate three-person pilot completed without a Telegram notification or weekly signup.
- No real Telegram match messages or group edits. Production verification belongs in the session state after rollout.
