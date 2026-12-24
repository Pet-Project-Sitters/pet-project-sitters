# Pet Project Sitters

A Telegram Mini App that pairs people to meet over coffee or a call, swap projects and compare notes a week later. One Node.js process polls the Telegram Bot API, runs the draw, and sends messages. SQLite stores participants, enrollments, results, and pending notifications.

## Use the bot

1. In the configured group, send `/coffee@YourBotUsername` to post the sign-up link.
2. Open the bot in a private chat and tap **Open Pet Project Sitters**. The **Open Sitters** menu button also opens the Mini App.
3. On your first visit, explore the illustrated guide and tap **Get started**. This opens the form without joining a round. You can reopen the guide at the bottom of the form without losing edits.
4. Choose one or both meeting formats and tap **Join next round**. Once enrolled, tap **Edit** to change the meeting format or city, or **Leave round** to cancel. The latest result appears in the app and arrives in your private chat.

With a Mini App configured, `/join` and older join buttons open the signup flow. Only confirmation in the app enrolls you. No format is preselected for a fresh signup. If the draw closes while you submit a new signup, review the new date and confirm again. Without a Mini App, `/join` signs you up online.

Each Monday at 10:00 in `Europe/Lisbon`, the bot draws among the people enrolled for that round. Once the cutoff passes, new enrollments and cancellations apply to the following Monday. The bot prioritizes in-person-only attendees with a compatible local partner. It favors people who have not met recently and rotates sit-outs within the remaining online pool. With one local-only, one flexible and one online-only participant, the online-only participant can sit out repeatedly. Enrollment is per round. Select **Online**, **In person**, or both. Selecting **In person** requires a city. With both formats selected, a participant can also match online. An in-person-only participant is matched only with someone who opted into an in-person meeting in the same city. A participant can update their preference until the draw.

## After the introduction

Either person can say hello. **Say hello** opens an editable [Telegram draft](https://core.telegram.org/api/links#public-username-links). You decide what to send. The draft asks when your partner is free for the agreed format. It includes no name, city or project information. Without a public username, try the profile button or look for the participant in the group.

Each paired participant receives one introduction with a three-step GIF, their partner's name, the meeting format and a contact button. The same diagram appears in **How it works**. Schedule a coffee or a call. Swap projects and experiment. Set a date to wrap up in a week. You manage the dates yourselves. The bot never schedules meetings, tracks progress or grants repository access.

The bot uploads the bundled GIF directly to Telegram. If Telegram rejects the animation as invalid, the bot tries a text introduction with the same contact. Temporary failures stay in the delivery queue. Test draws stay inside the app.

## The Stray

If you don’t get a partner, **The Stray** appears below your result until the next draw. You can take an optional turn on [the shared project](https://github.com/Pet-Project-Sitters/the-stray). Continue any branch or try an unrelated idea. One person holds the turn until they pass it on or the next Monday draw opens. A short note and branch name are optional. Group members can read handoffs. Leave personal information out of notes. The app records the trail without verifying GitHub branches or granting access.

## Owner tools

The configured Telegram group creator can open **Admin** to review profiles, signups, formats, queue health and recent draws. **Preview weekly draw** computes a read-only sample. **Open test signups** starts an independent opt-in round that the owner can draw at any time. Results appear privately in the app. Follow the [three-person pilot](docs/pilot.md) to rehearse matching, cancellation and the isolated Stray flow.

The server checks current group membership before serving community tools. It checks creator status on every owner request. SQLite keeps pilot profiles, signup times, selected formats, cities and results, including closed tests. The owner sees participant choices and results. The relay stores a Telegram ID for eligibility and concurrency control. Group-facing handoff history omits that ID.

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

SQLite records completed introductions by signed Telegram ID. Existing enrollments and results count as prior participation. Schema v5 adds a confirmation time to each enrollment. Earlier rows migrate with a timestamp of zero. Databases from the unreleased v6 draft remain readable. Its extra nullable column is ignored. Schema v7 adds isolated test sessions and relay turns. Older builds reject the new schema version, so take a backup before upgrading if you need to restore the previous version.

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

The [group avatar](assets/telegram/avatar.jpg) uses the same two cats as the Mini App. The [draft Telegram copy](assets/telegram/profile.json) includes the bot and group descriptions and the pinned welcome. The server configures the menu button at startup. Profile copy, avatars and existing messages are updated separately.

## Mini App assets

The app serves its artwork and the Latin variable font locally. [Inter](https://rsms.me/inter/) is bundled under the [SIL Open Font License](public/inter-license.txt).

## Rights and third-party material

The Pet Project Sitters application code, name, two-cat logo, illustrations and other original brand assets remain reserved to their respective owners. This repository grants no general license to reuse them. Third-party fonts and geographic data retain the licenses listed above.

The separate [The Stray starter](https://github.com/Pet-Project-Sitters/the-stray) has its own [MIT License](https://github.com/Pet-Project-Sitters/the-stray/blob/main/LICENSE). That license applies to the starter repository only.

The [pinned group welcome](assets/telegram/group-welcome.png) uses a static 1280 × 1280 image. Rebuild it with `node scripts/render-exchange.mjs --group` using Chromium. The personal match animation is separate. Run `node scripts/render-exchange.mjs` with Chromium and FFmpeg to rebuild `src/data/exchange.gif`. Set `CHROME_BIN` if Chromium uses a different executable name. Only the GIF is bundled with the deployed service. Rendering either file leaves existing Telegram messages unchanged.
