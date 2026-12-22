# Pet Project Sitters

A Telegram Mini App that pairs developers for a week of working on each other’s side projects. A small contribution gives both people a chance to see whether they want to team up, perhaps even as cofounders. One Node.js process polls the Telegram Bot API, runs the draw, and sends messages. SQLite stores participants, enrollments, results, and pending notifications.

## Use the bot

1. In the configured group, send `/coffee@YourBotUsername` to post the sign-up link.
2. Open the bot in a private chat and tap **Open Pet Project Sitters**. The **Open Sitters** menu button also opens the Mini App.
3. On your first visit, explore the illustrated guide and tap **Get started**. This opens the form without joining a round. You can reopen the guide at the bottom of the form without losing edits.
4. Choose one or both meeting formats and tap **Join next round**. Once enrolled, tap **Edit** to change the meeting format or city, or **Leave round** to cancel. The latest result appears in the app and arrives in your private chat.

With a Mini App configured, `/join` and older join buttons open the signup flow. Only confirmation in the app enrolls you. No format is preselected for a fresh signup. If the draw closes while you submit a new signup, review the new date and confirm again. Without a Mini App, `/join` signs you up online.

Each Monday at 10:00 in `Europe/Lisbon`, the bot draws among the people enrolled for that round. Once the cutoff passes, new enrollments and cancellations apply to the following Monday. The bot favors people who have not met recently and rotates who sits out when the headcount is odd. Enrollment is per round. Select **Online**, **In person**, or both. Selecting **In person** requires a city. With both formats selected, a participant can also match online. An in-person-only participant is matched only with someone who opted into an in-person meeting in the same city. A participant can update their preference until the draw.

## Working on each other’s projects

Each new pair gets a random starting order. The **host** writes first with a repo or demo and one question. The **sitter** tries it and shares feedback. Switch roles midweek by agreement. Even 30 minutes can help. A useful observation counts as much as a commit.

Use **Draft a hello** to open an editable [Telegram draft](https://core.telegram.org/api/links#public-username-links) or **Open chat** in the notification to open the conversation without adding text. You decide what to send. The draft includes no name, city or project information. Without a public username, try the profile button or look for the participant in the group. The message includes a suggested opener.

Share repo links privately with your match. In **How it works**, tap **Fork**, **Experiment** or **Give feedback** to see a suggestion. Try a small change, share a diff or screenshot, then switch roles. For private repos, agree on access with the owner first, or share a demo and work through it on a call. The bot does not access repositories or grant permissions.

## Run locally

Requires Node.js 24 and a bot token from [BotFather](https://t.me/BotFather). Add the bot as an administrator in the target group so it can reliably check membership and receive membership changes.

1. Copy `.env.example` to `.env`.
2. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_GROUP_ID`. Use the numeric group ID, including the minus sign. You can find it as `message.chat.id` in a `getUpdates` response after an addressed group command while the bot process is stopped.
3. Run `npm start`. For an in-Telegram test, set `MINI_APP_URL` to the public HTTPS address of the service.

Keep the token in environment variables or the ignored `.env` file. Run one poller per bot token. If the bot already has a webhook registered, remove it before using long polling. The local database defaults to `.data/coffee.sqlite`. Set `SQLITE_PATH` to use a different local file.

Run the offline tests with `npm test`. They use temporary SQLite files and simulated Telegram responses.

## Configure Railway

Use one long-running Node.js service built with Railpack. Railway detects the `npm start` command from `package.json`.

- Set the two Telegram variables in the service and attach a persistent volume at `/data`. The app uses `RAILWAY_VOLUME_MOUNT_PATH` automatically to place `coffee.sqlite` on the volume. It refuses to start on Railway without a volume.
- Keep one replica with Serverless sleeping disabled. Generate a public HTTPS domain for the Mini App. The HTTP server listens on Railway’s `PORT`, and the bot uses the generated domain for its menu button.
- Enable volume backups if you want to recover from volume loss in addition to routine container restarts.

## Telegram authentication

The app sends Telegram’s signed launch data to the Node.js service. The service validates the signature and the launch timestamp, then uses the signed Telegram ID to read or change the participant’s own enrollment. Enrollment is restricted to members of the configured group.

## First visit

SQLite records completed introductions by signed Telegram ID. Existing enrollments and results count as prior participation. Schema v5 adds a confirmation time to each enrollment. Earlier rows migrate with a timestamp of zero. Schema v6 stores the starting role alongside each result. Earlier matches and unmatched participants keep a null role. Older builds reject the new schema version, so take a backup before upgrading if you need to restore the previous version.

## Restart behavior

At startup, the bot drains pending Telegram updates before serving accounts or drawing. The service returns HTTP 503 at `GET /readyz` until the first empty poll and HTTP 200 after startup. This check covers startup only.

Queued `/skip` and command-only `/join` commands use their Telegram send time. Mini App signup prompts reference the currently open round. The service compares Telegram event dates with the time a signup request arrived. Older cancellations, group departures and private blocks cannot remove a newer signup. A withdrawal can interrupt a pending membership check. Withdrawals win ties. Commands for a completed draw cannot change a later round. The bot checks current group membership before the draw, refreshes participant profiles and retries if Telegram cannot verify eligibility. A private block event removes open enrollments.

The bot catches up on undrawn rounds with enrollments after a restart. SQLite commits the draw and pending notices together. A completed round keeps its original pairings. Pending notices survive restarts and retry on transient errors.

If the process stops after Telegram accepts a message but before SQLite records delivery, that notice can be sent again. The saved match remains the same. Telegram retains uncollected updates for up to 24 hours, so a longer outage can lose commands that never reached the bot.

[Telegram Bot API](https://core.telegram.org/bots/api#getting-updates) · [Railway volumes](https://docs.railway.com/volumes) · [Railway Serverless settings](https://docs.railway.com/deployments/serverless)

## City catalog

In-person enrollment requires selecting a city from the suggestion list. The service stores the GeoNames place ID and display label. New enrollments match on that ID. Earlier free-text enrollments can still match each other by their saved city until participants select a catalog entry.

The local gazetteer uses the worldwide populated-place and administrative-region extracts from [GeoNames](https://www.geonames.org/export/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The catalog is filtered, normalized, and compressed for autocomplete. To refresh it, run `python3 scripts/update-places.py`. City searches run on the app server.

## Telegram profile

The [avatar](assets/telegram/avatar.jpg) uses the same two cats as the Mini App. The [profile copy](assets/telegram/profile.json) includes the short text for shared links and the introduction shown before Start. The server configures the menu button at startup. It does not update the avatar or descriptions.

## Mini App assets

The app serves its artwork and the Latin variable font locally. [Inter](https://rsms.me/inter/) is bundled under the [SIL Open Font License](public/inter-license.txt).
