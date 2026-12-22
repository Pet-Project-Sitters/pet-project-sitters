# Owner console and pilot

Goal — Rehearse a draw at any time with friends, observe signups and diagnose results from the signed Mini App. Integrate the optional Stray relay.

Contracts checked against the decisions log — One configured Telegram group. Recheck the creator for privileged operations. Preserve production Monday scheduling, city matching, in-person priority, introductions and private results. No public counts. Test enrollment is explicit and independent. Test results are visible in the app only. A preview is read-only. Add v7 tables without replacing the production data. See the boundaries in STATE.

Files — src/{mini-app,pilot,database,coffee}.js, public/{index.html,app.*,pilot.*}, tests, README and docs/pilot.md. Separate relay card covers its modules.

Acceptance
- Signed creator sees counts, roster, queue and results. Everyone else is denied at the API boundary.
- Preview uses weekly matching and history without saving or sending. A test session supports joining, leaving, drawing once, viewing private results, closing and starting another session.
- Handle concurrent changes and restarts. Confirm stale sessions and unauthorized actions fail closed. Keep pilot and production draws and relay histories independent.
- Check mobile journeys with simulated accounts and document a small consent-based pilot.

Scope — No live test, production draw override, hosting change or merge. No Telegram messages to real people.

## Verification

- All 54 Node 24 tests passed after a clean install in a Git export. The preview fixture also passed 20 consecutive randomized runs. Existing update replay, weekly concurrency, service restart, schema upgrade and priority tests are green.
- Signed API tests rejected nonmembers, administrators and stale privileges. An unavailable Telegram lookup suppressed the roster and prevented a draw. Test withdrawal during a membership lookup, changing eligibility, simultaneous submissions, duplicate draws, reopening SQLite and closing a stale session passed.
- A simulated three-account Chrome rehearsal at 390 and 320 pixels verified separate formats, owner signups, one local pair, a test-only unmatched handoff, closing the session and no weekly enrollments or messages. The narrow run also confirmed the owner preview and shared repository link. Ten axe scans reported zero violations after fixing the heading. The separate two-account weekly rehearsal still passed.
- The organization now hosts the public product and the separate MIT starter. The owner profile image was verified through GitHub's public avatar endpoint. See the [pilot script](../../docs/pilot.md).
- No merge, hosting edits, live pilot or Telegram sends. Native webviews, external contributions, Railway integration after repository transfer and live delivery remain unverified.
