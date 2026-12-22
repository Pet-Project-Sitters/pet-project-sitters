# Mini App design

Make the weekly draw, enrollment and latest match easy to read and operate in a Telegram webview. Update public assets, their allowlist in src/mini-app.js and asset tests. The UI boundaries in STATE are consistent with DECISIONS.

- Check small and large phone widths, light and dark themes, long names and large type.
- Check keyboard and touch selection, joining, editing and cancelling with a simulated Telegram launch. Keep city suggestions, match contact, status and recovery states.
- Use locally served type and artwork. Preserve signed requests and Telegram identity. Avoid database, draw, delivery or hosting changes.
- Run Node 24 tests and verify the draft PR checks. No merge or deployment.

Refinement after owner review: replace the rounded surfaces and single head with uninterrupted color fields and a shadow-like two-cat mark. Check the visual hierarchy, long dates and both themes again.

## Evidence

- Exercised the actual HTTP service in local Chrome with a signed simulated Telegram launch. Captured both palettes at 320, 375, 390, 430 and 900 CSS pixels across the scenario set. Checked a 21px root font, a long unbroken name, two-digit dates in each month, the paired vector logo and narrow-screen layout.
- Passed touch and keyboard city selection, save, reload, edit, discard, leave, rejoin, help, match link rendering and retry after a simulated 503. Axe reported no violations on the three tested states. Native Telegram webviews and screen readers remain unverified.
- Node 24 passed all 25 tests, including the asset allowlist and new font and image policy assertions. The Inter font license is included. No live changes.
