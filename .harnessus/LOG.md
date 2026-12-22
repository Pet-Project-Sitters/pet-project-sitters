# Work log

Append a line with `harnessus.py log <kind> --unit <unit> "<note>"`.

- 2026-12-04 | correction | mvp-scope | Backfilled at init. The user clarified the MVP runs entirely in Telegram after work on a web cabinet had begun.
- 2026-12-04 | init | harness | rev=unavailable (workspace has no Git repository); owner approved the initial harness; check: 0 errors, 0 warnings
- 2026-12-04 | replan | telegram-mini-app | The owner requested in-person coffee preferences after the main Mini App was implemented.
- 2026-12-22 | review | pilot-readiness | Started a requested Opus 5.6 review of the uncommitted MVP. Checked the proposed draw, identity, persistence and UI boundaries against the accepted decisions. Baseline passed 16 tests.
- 2026-12-22 | interruption | pilot-readiness | Requested permission to publish the complete MVP as a draft PR in the public repository. Local work can continue.
- 2026-12-22 | review | pilot-readiness | Opus 5.6 flagged pre-cutoff updates lost on restart, permanent membership errors stalling polling, privacy-restricted buttons dropping notices and forced repeat pairs. Pass 1 fixed backlog and membership handling. Node 24 passed 19 tests.
- 2026-12-22 | review | pilot-readiness | Pass 2 fixed rejected profile buttons, repeated required pairs and stale bot labels. Node 24 passed 21 tests, including a rate-limited fallback across a database reopen.
- 2026-12-22 | review | pilot-readiness | Second Opus pass found stale startup events, cleanup affecting future rounds and invalid participant IDs blocking a draw. Pass 3 gates account access until the first empty poll, scopes cleanup to due rounds and handles participant-specific failures. Node 24 passed 23 tests.
- 2026-12-22 | review | pilot-readiness | Third Opus review reported no new pilot blockers. The pilot already uses the expected supergroup. Addressed residual contact and private block handling. A full two-process restart test brought the suite to 24 and contact coverage to 25 passing tests on Node 24.
- 2026-12-22 | correction | pilot-readiness | The owner approved a public draft PR. Use the same GitHub no-reply address as the initial commit for all new commits.
- 2026-12-22 | review | pilot-readiness | Published draft PR #1 with owner approval. Verified the clean Git export locally and the GitHub Linux test job for 2b23218. Read-only Railway checks found no backups or backup schedule. No merge, deployment or live messages.
