# Introduction and help

Show one introduction per signed account, with a persistent How it works link near the bottom action. Apply the boundaries in STATE. Keep the previous two-format UI and Telegram-only entry point.

- Update the Mini App, signed HTTP routes, additive SQLite migration and tests. Preserve prior rounds and skip automatic onboarding for participants with enrollment or match history.
- Verify unsigned rejection, isolated and repeated completion, persistence on reopen, v3 migration, no enrollment on acknowledgement and no enrollment change when reading help.
- Check keyboard and touch, restored input, retry, narrow layouts and both palettes. Run Node 24 tests and PR checks. No live data, messages, merge or deployment.

## Evidence

- 28 Node 24 tests passed after the storage and UI passes. A temporary v3 database retained the previous city and result. A repeated introduction acknowledgement persisted across a database reopen. HTTP tests rejected unsigned requests, ignored another user's ID and checked no enrollment or notification was created.
- Local Chrome with signed simulated Telegram data showed the introduction, retried a simulated 503, skipped the guide after reload and preserved two checked options and a chosen city while opening and closing help. Touch and keyboard navigation worked. Reviewed phone layouts in both themes. Axe reported no violations on the four tested screens.
- Live Telegram webviews and the production database upgrade remain unverified. Earlier builds reject v4. Keep a pre-upgrade backup before rollout.
