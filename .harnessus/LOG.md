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
- 2026-12-22 | review | mini-app-design | Checked proposed UI boundaries against the signed Mini App, city, meeting mode, naming and publication decisions. Preserve the API and keep the draft PR open.
- 2026-12-22 | replan | mini-app-design | Replace the first rounded illustration panel with full-width color and replace the single cat mark with two offset faces per owner feedback. The first UI pass passed all 25 tests and local browser checks.
- 2026-12-22 | correction | mini-app-design | A browser screenshot showed a clipped rear face when referencing a nested SVG mask. Replaced the mask with two explicit paths and checked both themes and the standalone mark.
- 2026-12-22 | review | mini-app-design | Final local checks passed all 25 Node 24 tests, signed browser scenarios, twelve month widths and three automated accessibility checks. The simulated 503 displayed retry and recovered.
- 2026-12-22 | replan | meeting-formats | The owner requested two independent format choices. Verified the proposed mapping against the accepted city, in-person and Telegram decisions.
- 2026-12-22 | correction | meeting-formats | The owner requested descriptive text in place of the question mark. Keep the existing rules dialog. The first format pass passed 27 tests.
- 2026-12-22 | review | meeting-formats | Verified all three combinations, city privacy and dialog use with keyboard and touch. All 27 Node 24 tests passed after the second pass.
- 2026-12-22 | replan | introduction | Move the explanation from the header to a first-run guide and footer help. Checked the account, persistence, enrollment consent and UI contracts against DECISIONS.
- 2026-12-22 | review | introduction | Compared the header and footer placements in mobile screenshots. The footer keeps help accessible during signup and after enrollment. Signed guide acknowledgement, v3 migration, restart, browser navigation and 28 Node 24 tests passed locally.
- 2026-12-22 | replan | visual-guide | The owner requested a project exchange diagram in place of the numbered instructions. Checked the visual guide boundaries against the existing onboarding, identity, enrollment and design decisions.
- 2026-12-22 | review | visual-guide | Adjusted arrow spacing and keyboard focus after reviewing phone screenshots. Both passes passed 28 Node 24 tests. Verified first run, all diagram steps and return to unsaved preferences with simulated Telegram.
- 2026-12-22 | review | partnership-guide | Previous previews compared different selected steps across themes. The owner asked about the underline and emphasized discovering cofounders. Checked the visual guide and meeting decisions. Keep the three manual steps and compare like-for-like states.
- 2026-12-22 | review | partnership-guide | Compared Fork and Give feedback in both themes with the new pixel pointer. Checked that every tip and scene followed touch and keyboard selection. All 28 Node 24 tests passed.
- 2026-12-22 | replan | opening-animation | The owner asked whether the first screen animates. The existing scenes switched on selection. Checked a brief animated exchange against the flat design, onboarding, manual exchange and partnership decisions.
- 2026-12-22 | correction | opening-animation | In Chrome the first version did not replay on returning to Fork. Scoped the animation to the visible SVG group and verified both directions, replay and reduced motion. Both passes passed 28 Node 24 tests.
- 2026-12-22 | replan | star-reaction | The owner requested a reaction after the swap. Checked the sequence against the onboarding, project exchange and two-cat design decisions.
- 2026-12-22 | correction | star-reaction | Scaling the SVG use elements shifted their centers because their x and y offsets were also scaled. Moved placement to parent groups and verified all four centers and trajectories in both themes. All 28 Node 24 tests passed.
