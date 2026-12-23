# The format belongs in the introduction

Goal — Explain the exchange at the moment of pairing, without requiring a second tap.

Files — src/coffee.js, src/bot.js, src/telegram.js, src/mini-app.js, public assets and UI, rendering script, tests and README.

Contracts — Checked the new notice boundaries in STATE against the accepted decisions. Use one queued notice per paired participant with one contact action. Keep the existing plain text fallback, privacy handling and retry queue. Never send a second message after an ambiguous error. No live deliveries, deployment, merge, changes to data schema, matching rules, project access or test isolation.

Acceptance
- Matched weekly notices show the partner, agreed format, vertical GIF and three voluntary beats. Unmatched and old queued notices retain their behavior.
- Verify actual multipart serialization, profile privacy, definite rejection fallback, transient errors, restart and repeated draws using local simulations.
- Keep one static How it works view without a separate ideas action. Check both themes, small screens and form preservation.

## Verification

- All 57 tests passed on Node 24.24.0 with npm test, including a clean staged export after npm ci. The multipart test decodes a real Request and checks the exact file, caption, UTF-16 heading and single contact. Simulated responses cover 400, 413, 429, 503 and timeout handling, legacy messages and private contact fallback across a restart. Existing duplicate update, concurrent draw, unmatched and process restart checks passed.
- Rebuilt the same 58,526-byte GIF twice. Checked the first frame at 280 pixels. Frame comparison across all 50 frames of the five-second loop showed movement only on the illustration side. No renderer is required on Railway.
- Local Chrome checks covered light and dark guides, 390 by 780 and 320 by 568 layouts, Telegram BackButton and Escape, draft preservation and the direct contact after a match. Both guide sizes fit without scrolling. The accessibility scan reported no violations on the tested guide and match screens. Two simulated accounts verified contact parity. A separate three-account pilot simulation verified isolation.
- Unverified on live Telegram clients, including autoplay, compression and real privacy settings. The existing queue can still retry after a crash between Telegram acceptance and local acknowledgement. No live send, deployment or merge.
