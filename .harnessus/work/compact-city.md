# Compact city search

Goal — Show one search row for the city and place the GeoNames credit in How it works.

Contracts — Checked against the canonical GeoNames selection and in-person consent decisions. Retain the accessible name, selection requirement, keyboard and touch support, and search errors. Preserve the source and license links. No changes to the city catalog, API shape, database, matching, Telegram delivery or hosting.

Files — public/index.html, public/app.css, public/app.js, src/places.js and tests/mini-app.test.js.

Acceptance
- Both the empty and selected states use one row without a persistent label, hint or credit. Only in-person choices need a city.
- The guide shows attribution with links to GeoNames and CC BY 4.0. Check it on small screens in both themes and verify the draft survives a visit.
- Check keyboard navigation, validation, empty results and touch selection with local simulations. Run npm test.
- After the Porto touch check, verify the displayed city name ranks above an exact alias while alias and qualifier searches still work.

## Verification

- All 57 offline tests passed on Node 24.24.0. The HTML checks cover the accessible name, removed hints and both credit links. Exact Porto now precedes Bordeaux. Qualified searches, non-English aliases and distinct city IDs passed.
- A signed local Chrome session checked the empty field, no results, invalid free text, keyboard navigation, touch selection, hiding the field and preserving Lisbon while opening and closing help. The guide fit the tested 320, 375 and 390 pixel widths in both themes. Accessibility checks reported no violations on the tested views. Two weekly sessions and a separate three-person pilot passed.
- No live messages or deployment. Native keyboard behavior on a physical phone remains unverified.
