# Pilot readiness

Review the complete working tree, fix confirmed pilot risks in multiple passes, and check the release from a clean Git export. The proposed boundaries in STATE were checked against DECISIONS before implementation.

- Check group membership, stale requests and draw persistence in src/bot.js, database.js, mini-app.js and tests. Exclude confirmed departures and retry uncertain checks without losing or duplicating a result.
- Review pairing and delivery in src/coffee.js, bot.js, telegram.js and tests. Preserve consent, private matching, retry behavior and completed results across restarts.
- Check user-facing labels, deployment inputs and documentation in public/, src/, README.md and CI. Verify a clean Node 24 installation with the city catalog and simulated Telegram calls.
- Run npm test per pass and record the findings, evidence and remaining release risks. Use the existing personal Railway service for read-only observations only. Do not merge, deploy, publish without permission, send live messages, or implement project exchange.

## Acceptance evidence

- Pass 1, 19 tests. Simulated pre-cutoff commands across multiple batches, duplicate updates and a delayed restart. The intended round was drawn once. Unknown membership left the draw retryable and confirmed departures were excluded.
- Pass 2, 21 tests. A rejected direct contact button followed by a rate limit recovered after SQLite reopened. Local attendees rotated whenever the remaining required members could still be matched. Bot copy now uses Pet Project Sitters.
- Pass 3, 23 tests. During startup, account requests returned 503 until Telegram caught up. A stale membership check could not erase a future signup. Invalid participant IDs did not block the rest of the group.
- Pass 4, 25 tests. Two actual Node processes started sequentially with the same temporary volume, replayed the same updates, persisted one draw and drained the outbox. Separate tests exercised concurrent processes, current usernames, private blocks and missing profile links. A clean archive passed npm ci and npm test with the bundled catalog. The Linux PR check passed.
- Unverified live scenarios include a real draw and message delivery, the new readiness endpoint on Railway, and recovery from a volume backup. No live changes were made.
