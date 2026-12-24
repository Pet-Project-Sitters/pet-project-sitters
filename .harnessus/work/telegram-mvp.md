# Telegram bot MVP

Build a single-group Telegram bot on Node.js 24 and SQLite. Use the existing pairing algorithm and replace the unshipped website and Worker entry points with Telegram long polling. Run weekly at 10:00 Europe/Lisbon on Monday and catch up undrawn enrolled rounds after a restart. Store pairings and pending messages in the same transaction. Use one Railway replica and a persistent volume. Update the Node entry point, bot, SQLite storage and schedule in `src/`, the acceptance tests in `tests/`, and startup configuration and usage in the project root.

- Telegram commands and buttons let a group member enroll once per round, cancel before the draw, and view their status.
- A repeated Telegram update leaves stored state unchanged. A repeated schedule tick never redraws a completed round or queues its results again.
- Participants, enrollment, draw history and unsent notifications survive reopening the database.
- Check the weekly cutoff in winter and summer and exercise delivery with a simulated Bot API.
- Keep source, bot messages and documentation in English. Use local checks, with no hosting changes or live Telegram requests.
