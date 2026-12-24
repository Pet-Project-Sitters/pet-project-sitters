# One sentence per scene

Goal — Remove redundant headings in the illustrated exchange.

Files — public/index.html, public/app.css, src/coffee.js, scripts/render-exchange.mjs, src/data/exchange.gif, tests and README.

Contracts — Checked against the accepted timing, vertical layout and subtle animation decisions. Keep the exact approved sentences, existing images, contact action and delivery behavior. No live sends, merge or deployment.

Acceptance
- The GIF, Mini App and plain text fallback use the three approved sentences in order without titles.
- Larger text fits beside the cats at chat width and on small mobile screens in both themes. Only the artwork moves.
- Run the Node suite and verify local navigation.

## Verification

- All 57 tests passed locally and in a clean staged export after npm ci on Node 24. Tests check exact fallback wording, sentence order, absence of headings and parity with the GIF source.
- Inspected the rebuilt GIF at 280 pixels. Comparing its 50 frames confirmed the text stays still. Local Chrome rendered two lines per sentence at 320, 360, 375, 390, 412 and 430 pixels. The guide and action fit at 320 by 568 and 390 by 780 in both themes.
- Accessibility scans reported no violations on the tested views. Simulated native back, Escape and draft preservation passed. No live Telegram playback, messages, merge or deployment.
