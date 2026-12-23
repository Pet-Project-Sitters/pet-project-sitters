# Focus the introduction on swapping projects

Goal — Remove the conflicting project disclaimer and the overt cofounder pitch. Keep the three illustrated steps and schedule.

Files — public/index.html, public/app.css, src/bot.js, src/coffee.js, tests, README and draft Telegram copy.

Boundaries — Checked against the voluntary participation, timing, private contacts and collaboration decisions. The shared launch scene can suggest future collaboration. No project requirement, enrollment change, extra bot action, live Telegram edit or deployment.

Acceptance — Verify the short guide, invite, match text fallback and caption without the disclaimer or cofounder pitch. Preserve the private contact hint and draft links. Check layout in both themes and run npm test.

Navigation revision — Include public/app.js. Keep Get started on the initial guide. Reopened help uses Telegram BackButton, a left-facing header fallback on older clients and Escape. Check selected city and keyboard focus after return.

## Verification

- All 57 offline tests passed on Node 24. Tests cover the guide, /start, /coffee, animation caption, text fallback and private contact hint. Checked the draft group link and bot handle separately.
- Local Chrome simulations covered first visit, reopening help with and without Telegram BackButton, returning via Escape, restoring focus to How it works and retaining Lisbon. Both themes fit at 320, 375 and 390 pixels. The three steps occupied two lines each at six widths between 320 and 430 pixels. Automated accessibility scans of the tested screens reported no violations.
- Weekly signup, cancellation, rollover, two simulated participants and a separate three-person pilot passed. Physical device navigation remains unverified. No messages, live edits or deployment.
