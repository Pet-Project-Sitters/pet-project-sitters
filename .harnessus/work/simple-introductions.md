# Simple introductions

Pair developers and let them decide how to connect. The updated decision supersedes the earlier starting roles. The database, contact, guide and consent boundaries in STATE were checked against DECISIONS.

- Remove role generation, persistence and API fields in src/. Verify symmetric contacts, meeting constraints, restart, duplicate draws, older data and /status in tests/.
- Simplify Telegram copy, public/ and assets/telegram/profile.json. Keep a single greeting action, an optional editable draft and a fallback for missing usernames. Keep the animated guide as a set of ideas. Update README.md.
- Run Node 24 tests, two simulated accounts, browser checks and PR checks. No change to public Telegram settings, deployment, merge or messages to real participants.

## Fresh review

Check the welcome and greeting for implied obligations. Verify that a stale cancellation clearly explains that the earlier round has already closed. Reproduce the mixed-format three-person case and distinguish meeting eligibility from any change in priority.

## Evidence

- The service pass and initial UI pass each passed 40 Node 24 tests. New results contain no assignment. The signed API, /status, duplicate draws, reopening SQLite and both sides of a match were checked. New installations use v5. Old v6 draft data remains intact. Already queued payloads remain as originally saved.
- The independent Claude Opus 5.6 review identified no data-integrity blocker. It called out copy implying mandatory work, the message after a late withdrawal, privacy-restricted contacts and the mixed-format case. Fixed the copy and late withdrawal explanation. Per owner decision, keep priority for in-person-only attendees and revisit repeated sit-outs after the pilot.
- Replayed two simulated accounts in Chrome across the cutoff, a late withdrawal, an incompatible draw, retry and a compatible draw. Verified the same greeting and reciprocal contact targets in Telegram payloads and the app. Narrow and enlarged layouts passed. Five axe scans reported no violations.
- All 41 tests passed in a clean Node 24 export with npm ci, including the four-round local priority case. No native Telegram tests, real messages, profile publication, deployment or merge. Verify direct contact for people without usernames on real clients after release.
