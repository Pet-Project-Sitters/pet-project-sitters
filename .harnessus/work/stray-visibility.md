# Show The Stray only after an unmatched draw

Goal — Let participants discover the shared project with their unmatched result. Keep the introduction, signup and paired result focused on meeting a partner.

Contracts — Checked against the optional relay and owner console decisions. Keep group read access, server eligibility, weekly and test isolation, matching, Telegram delivery and storage unchanged. No deployment or live messages.

Files — public/index.html, public/app.js, public/stray.js, tests, docs/pilot.md and README.md.

Acceptance
- No participant menu link or advance invitation teaser. Hide empty navigation. Keep owner and active pilot controls.
- Only a current unmatched result presents the project. Verify re-entry and handoff, paired views, and clearing outdated results on refresh or round change.
- Run npm test and simulate weekly and pilot flows locally.

## Verification

- All 58 Node 24 tests passed. The shell check excludes the menu link. A new refresh regression confirms an expired invitation clears its contents.
- Local Chrome simulations with temporary SQLite databases confirmed zero relay requests before the first draw or after a match. Ordinary signup had no empty navigation. Two unmatched participants saw the invitation, one reopened a turn, retained the branch draft through enrollment and passed it on. At the next draw, refresh and a stale signup cancellation both cleared the prior invitation.
- A three-person pilot verified owner controls, opt-in and withdrawal. Only the unmatched tester saw the project, reopened the result, took a turn and handed it off. Closing the pilot cleared the panel. Automated accessibility scans of the sampled pilot screens reported no violations.
- No live messages, GitHub project handoffs or deployment. Native Telegram remains unverified.
