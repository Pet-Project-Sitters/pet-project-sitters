# Prelaunch handoff

Address the pilot journey findings in src/{bot,coffee,database,index,mini-app}.js, public/, tests and README.md. Checked the boundaries in STATE against DECISIONS before implementation.

- An unmatched member can return to the form without joining online. Check incompatible formats, an odd count, duplicate commands, old buttons, persisted draws and fresh choices. Preserve command-only fallback.
- Both partners get a concrete next step. Check group and private copy, meeting details, a generic editable draft, the no-username fallback, and a private project alternative. Never send the draft.
- Replay two signed users across rounds with temporary SQLite and mocked Telegram. Run Node 24 tests per pass, obtain an Opus 5.6 review and recheck findings.
- Verify backup status for the linked personal volume and record live verification limits. No merge, deployment, paid action or live outreach without authorization.

## Review amendments

- SQLite v5 adds an enrollment confirmation time to protect newer signups from delayed events. Verify v3 and v4 migration, restart, earlier and equal timestamps, cancellation and membership behavior.
- Recheck drafts at the cutoff, fresh choices after leaving, status after rejoining and delayed Mini App prompts. Use two simulated Telegram accounts only.

- Third review: test slow membership checks in both orders with cancellation, overlapping app writes, private block timestamps and delayed draw notices.

## Verification

- Pass 1 passed 29 Node 24 tests after correcting the restart fixture expectation. Covered command-only signup, duplicate prompts, mismatched and odd pools, new-round enrollment and replay.
- Pass 2 passed 30 tests. Verified both public profile buttons, the Mini App draft target, privacy fallback, invitations and private project alternatives. Both links use generic text. The bot does not send anything on behalf of the match.
- Opus 5.6 static review ran four times on source snapshots. Rollover, leave, status and delayed command corrections passed 34 tests. The last fixes for delayed private blocks, competing writes and a delayed draw passed 37 tests including clean npm ci on Node 24. Final review reported no blocking regressions in the changes. v3/v4 migration, service restart, same-second withdrawal, duplicate updates and overlapping draws passed.
- Local Chrome used two separate simulated Telegram sessions on one temporary SQLite file. Verified cutoff reconfirmation, cancellation, incompatible formats, re-entry and local match with correct drafts in both directions. The broader mobile pass checked both themes, large text, narrow screen, help, retry and contact handling. Five axe scans reported no violations.
- Read-only personal Railway checks showed an online service, a ready /data volume, no snapshot and no schedule. Owner deferred live checks. No money spent on backups, production writes, merge or deployment. Telegram clients, real delivery, restore and live pilot remain unverified. Older binaries cannot open schema v5.
