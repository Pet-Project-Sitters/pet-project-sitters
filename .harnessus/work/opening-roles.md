# Opening roles

Give each new pair a clear first move and show that a short feedback session counts. Check the bot's public entry points. Reviewed the boundaries in STATE against DECISIONS.

- In src/coffee.js and src/database.js assign one random host and one sitter per pair. Verify migrations, duplicate draws, restarts, byes, past results and notices. No matching changes.
- In src/mini-app.js, public/, tests/ and README.md make the same role and editable opener visible in Telegram and the app. Clarify who initiates, when to swap and the optional 30-minute example. Exercise both participants and mobile layouts.
- Inspect the named bot's photo, descriptions, launch button and shared link. Reuse the two-cat artwork. Keep the launch URL and credentials unchanged. Restrict any live changes to approved profile fields.
- Run Node 24 tests and PR checks. No external messages, live pilot, deployment or merge.

## Verification

- A clean Git export passed npm ci and all 40 Node 24 tests. Verified one independent choice per pair, opposite starting roles, a role-free sit-out, v5 historical matches, /status, duplicate draws, concurrent draws, restart and username changes.
- Two simulated Telegram sessions completed two rounds in local Chrome. Confirmed complementary instructions and identical draft links between each participant's account and notice. The browser checks covered small screens, large text, both themes, returning from help and preserving unsaved choices. Five axe scans reported no violations.
- Checked the actual bot name, photo count, both descriptions, menu and public t.me metadata. The previous profile used Telegram's default preview. Prepared a square 1024px JPEG from the existing mark and reviewed circular crops at three sizes. The application sets the expected menu label on restart. Native clients, live matching and real notifications remain untested.
