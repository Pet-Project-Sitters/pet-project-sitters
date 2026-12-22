# Pilot readiness

Review the complete working tree, fix confirmed pilot risks in multiple passes, and check the release from a clean Git export. The proposed boundaries in STATE were checked against DECISIONS before implementation.

- Check group membership, stale requests and draw persistence in src/bot.js, database.js, mini-app.js and tests. Exclude confirmed departures and retry uncertain checks without losing or duplicating a result.
- Review pairing and delivery in src/coffee.js, bot.js, telegram.js and tests. Preserve consent, private matching, retry behavior and completed results across restarts.
- Check user-facing labels, deployment inputs and documentation in public/, src/, README.md and CI. Verify a clean Node 24 installation with the city catalog and simulated Telegram calls.
- Run npm test per pass and record the findings, evidence and remaining release risks. Use the existing personal Railway service for read-only observations only. Do not merge, deploy, publish without permission, send live messages, or implement project exchange.
