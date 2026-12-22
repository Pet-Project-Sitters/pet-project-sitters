# Meeting formats

Simplify enrollment to two independent checkboxes. Keep the presentation separate from the three existing server modes. The proposed mapping in STATE preserves the accepted meeting and city rules.

- Update the form, copy, client mapping, static asset allowlist, tests and README.
- Verify all three valid combinations, blocked empty selection, required city, online-only privacy, reload and discard with local signed test data. Exercise keyboard and touch input and check light and dark screenshots.
- Run Node 24 tests and PR checks. No database or draw changes, deployment, merge or live notifications.

Replace the header help icon with the words How it works. Keep it operable by keyboard and touch and check mobile widths.

## Verification

- All 27 Node 24 tests passed after each pass. The mapping tests cover both directions, invalid selections, missing city and omission of a previously selected city for online-only enrollment.
- Local Chrome used a simulated signed Telegram launch and temporary SQLite. Keyboard and touch checks passed for the two controls, blocked empty selection, required city, editing, reload, discard, switching to online and leaving. Verified the online-only PUT excluded placeId.
- The text button opened the introduction by keyboard and touch and closed on Escape. Reviewed 320px and 390px layouts and both palettes. Axe reported no violations on the three tested screens. Native Telegram remains unverified.
