# Telegram Mini App

Use a Telegram Mini App as the main participant interface. Keep Telegram messages for group onboarding and match notifications. Serve the app from the same Node.js service and SQLite database as the bot.

- Open the app from a private chat button and bot menu. Verify signed Telegram init data on the server before reading or writing a user's enrollment.
- Show the next draw and latest match. Let a group member join or cancel the round displayed on screen.
- Keep the existing draw, enrollment persistence, and Telegram notification behavior.
- Verify with simulated Telegram requests and a local HTTP server. Publish only to the owner's personal Railway workspace once account and bot configuration are available.
- Offer online, open to in person, and in-person only enrollment. An in-person-only attendee can be paired only with someone who opted into in-person meetings in the same city. Store the preference per round and share a city only with a compatible match.

## Rename the Mini App

Use Pet Project Sitters in the HTML title, visible heading, and Mini App status messages. Check that the signed Telegram launch shows the new heading after the personal Railway deployment. The bot account, group, pairing, and database are outside this change.

## City picker

Replace hand-entered city names with a searchable catalog and store the selected place ID and label per enrollment. The same canonical ID qualifies for in-person matching. Existing free-text entries keep their legacy matching behavior until reselected, and online enrollment still needs no location. Keep existing rounds, and do not add device geolocation or a radius field.

Update the catalog, enrollment API, SQLite migration, matching, and accessible Mini App picker. Verify aliases, same-name cities, rejected free text, keyboard and touch selection, and compatibility with an existing SQLite database.
