# Explain pairing before the three scenes

Goal — Put How it works and a short explanation of weekly pairing above the illustrated flow.

Contracts — Checked against the weekly schedule, meeting formats, in-person city, one sentence per scene, attribution and navigation decisions. Keep both guide entry paths, contact flow, matching, Telegram GIF and enrollment unchanged. No live messages or release.

Files — public/index.html, public/app.css, public/app.js and tests/mini-app.test.js.

Acceptance
- Title and schedule come before the illustrated steps in visual and reading order. Mention weekly signup and compatible meeting preferences without guaranteeing a match.
- Keep the three original sentences, links and first-use action. Reopened help preserves the draft and back navigation.
- Check narrow screens in both themes and run npm test.

## Verification

- All 58 Node 24 tests passed. The guide test checks that the heading and weekly pairing explanation precede the ordered scenes and that the three sentences still match the notification.
- Local Chrome with simulated Telegram sessions checked all six viewport sizes from 320 × 568 through 430 × 932 in both themes. The heading, lead, three scenes, credits and action fit in order without overflow. Accessibility scans reported no violations on the tested views.
- First use, Telegram BackButton simulation, fallback Back, Escape after a match and returning to a draft with Lisbon selected passed. Native Telegram was not exercised. No live messages or deployment.
