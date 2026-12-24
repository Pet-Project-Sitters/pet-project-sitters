# Make the first meeting actionable

Goal — Explain how to arrange a meeting, exchange projects and agree on a wrap-up a week later.

Files — src/coffee.js, src/mini-app.js, src/pilot.js, src/data/exchange.gif, public/index.html, tests and README.

Contracts — Checked the wording against the accepted voluntary format and the new timing decision in STATE and DECISIONS. The participants own their calendar. No reminders, role assignments, automated deadlines, data changes, deployment or real messages.

Acceptance
- The GIF, static guide and text fallback give the same three instructions. The wrap-up is scheduled during the meeting for one week later.
- The editable draft asks for availability in a mutually agreed format. The same wording reaches the private contact hint. Preserve contact privacy, test isolation and one notice.
- Read the graphic at chat width. Check mobile layouts, two simulated participants, pilot behavior and the Node test suite.

## Verification

- All 57 tests passed on Node 24.24.0 locally and after npm ci in a clean staged export. The text fallback checks the three steps. The Mini App checks the same lines as the GIF source. Inspected the rebuilt 60,127-byte GIF at 280 pixels.
- Verified online, in-person and flexible drafts, the private-profile hint, matching contact links, queue retries and restarts. Two local browser sessions agreed on the coffee draft. Three simulated pilot accounts passed isolation checks.
- The guide fits 320 by 568 and 390 by 780 in Chrome. Both themes, back navigation and draft preservation passed. The accessibility scan reported no violations on the tested screens.
- Live delivery, client rendering and participant follow-through remain unverified. No deployment, merge or real messages.
