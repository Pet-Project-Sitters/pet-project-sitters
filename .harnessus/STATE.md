# State

- **Revision** — the initial commit on `main` contains this baseline.
- **Accepted decisions** — Telegram is the MVP interface. The harness and the existing DEV deployment policy are in place.
- **Current work** — the source tree is a Cloudflare Worker prototype with a website. The Telegram-only Node.js service has yet to be implemented.
- **Open proposal** — one Node.js service on Railway Hobby, using Telegram long polling and SQLite on a persistent volume.
- **Checks** — `npm test` built the prototype and found zero tests. `harnessus.py check` reported zero errors and zero warnings. The first commit establishes the Git baseline for future metrics.
- **Next step** — confirm the production host when implementation needs it. Define acceptance criteria for the Telegram-only bot and verify enrollment, repeated draws, and persistence locally.
