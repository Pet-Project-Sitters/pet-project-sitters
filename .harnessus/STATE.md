# State

- **Revision** — `codex/pilot-readiness`, implementation through `f0f557d`, based on `77ee6ab`. Public [draft PR #1](https://github.com/Pet-Project-Sitters/pet-project-sitters/pull/1) contains the Telegram MVP, review fixes and participant UI redesign. Release authorization covered the previous build only.
- **Accepted scope** — one Telegram group, signed Mini App, Node 24, one SQLite volume and a weekly draw on Monday at 10:00 Europe/Lisbon. In-person-only attendees require consent and a shared city. Selection uses canonical GeoNames IDs and retains legacy free-text support. No GPS or radius.
- **Initial review** — three static reviews by Claude Opus 5.6. Four implementation passes covered backlog handling and membership, notifications and matching, startup and round isolation, and refreshed contacts and block events. See the [acceptance evidence](work/pilot-readiness.md).
- **Current deployment** — Pet Project Sitters is live on the existing personal Railway service at draft revision `35f1726`. One replica, same public domain and /data volume. The illustrated introduction is live.
- **Earlier verification** — 25 tests passed on Node 24 in a clean Git export and the [GitHub Linux job](https://github.com/Pet-Project-Sitters/pet-project-sitters/actions/runs/51049852320). The harness check and Git diff check passed. All new Telegram interactions were simulated.
- **Limits** — no live draw or real notification was sent. A crash between Telegram accepting a message and local acknowledgement can repeat that notice. The poller depends on Telegram retaining the updates. Startup readiness does not continuously monitor Telegram.
- **Next step** — review the latest draft before the small opt-in pilot. No automatic deployment or merge.
- **Open proposal** — optional GitHub handles, a project card and sequential project handoffs. Private repository invitations would remain with the owner. This workflow has not been implemented.

## Mini App design

- Implemented and checked the [Mini App design](work/mini-app-design.md) on the same draft branch. The two front-facing pixel cats overlap like a shadow. The date, location and primary action use full-width color and locally served typography. The selected format collapses into an editable summary after enrollment.
- 25 Node 24 tests passed locally after the redesign. Local Chrome with simulated Telegram data passed the interaction tests and visual checks. Three automated accessibility checks reported zero violations. Real Telegram webviews remain unverified.
- Next step is to review the updated draft and its CI checks. The personal Railway version is unchanged. No deployment, merge or live notifications.

## Meeting formats

- The [two-checkbox form](work/meeting-formats.md) preserves existing preferences and omits the city from online-only requests. The guide is available from the footer.
- All 27 Node 24 tests passed locally. Simulated signed enrollment, editing, discard, reload, city selection, cancellation and keyboard and touch dialog access passed in Chrome. Native Telegram remains unverified.
- Next step is to review draft PR #1. No merge, hosting changes or live messages.

## Introduction and help

- [First-visit guide](work/introduction.md) completion is stored per Telegram ID in schema v4. Existing participants bypass the introduction. Help can be opened from the footer while editing without losing form state.
- All 28 Node 24 tests passed. Local Chrome with simulated Telegram data verified the first visit, retry, reload, keyboard and touch help access, and preservation of unsaved formats and city. Native Telegram remains unverified.
- Next step is to review draft PR #1. Confirm a pre-upgrade volume backup before any authorized release because previous builds reject v4. No live changes, merge or deployment.

## Visual guide

- The [interactive project exchange diagram](work/visual-guide.md) is shared by first visit and footer help. Fork, Experiment and Give feedback are manual activities. No repository connection or access grant is made.
- All 28 Node 24 tests passed locally. Simulated Chrome checks covered touch and keyboard use, themes, enlarged text, preserving edits, and onboarding retry and reload. Native Telegram remains unverified.
- Next step is to review draft PR #1. No deployment, merge or live notifications.

## Partnership guide

- The [updated guide](work/partnership-guide.md) shows how a project swap can lead to working together as cofounders. A pixel pointer and a changing illustration identify the active step. Matching and repository access are unchanged.
- All 28 Node 24 tests passed. Local Chrome with simulated Telegram verified the scenes, keyboard and touch, theme parity, enlarged text, help and onboarding retry. Native Telegram remains unverified.
- Next step is to review draft PR #1. No deployment, merge or live notifications.

## Opening animation

- The [opening animation](work/opening-animation.md) briefly exchanges two folders on the Fork step. It plays once on entry, respects reduced motion and leaves controls available.
- All 28 Node 24 tests passed locally. Simulated Chrome checks verified both themes, stable layout, replay, interruption and reduced motion. Native Telegram remains unverified.
- Next step is to review draft PR #1. No deployment, merge or live notifications.

## Star reaction

- After both projects arrive, [stars appear at all four eyes](work/star-reaction.md) and fly outwards. The full sequence lasts 2.6 seconds.
- All 28 Node 24 tests passed. Local Chrome with simulated Telegram verified the trajectory in both themes, interruption, replay and reduced motion. Native Telegram remains unverified.
- Next step is to review draft PR #1. No deployment, merge or live notifications.

## Prelaunch handoff

- [Pilot journey and evidence](work/prelaunch-handoff.md). Re-entry requires confirmation, unmatched notices are neutral, introductions support editable drafts and demos, and SQLite v5 protects recent signups from delayed events. Four static Claude Opus 5.6 passes covered the handoff. No blocking regressions reported in the final pass.
- All 37 tests passed on Node 24 locally and from a clean Git export. Two simulated accounts completed two draws, including the cutoff and a retry. The native Telegram experience and real notifications remain unverified.
- Personal Railway remains on the earlier release, with no volume backups or schedules. Paid backups were left off. Do not assume rollback compatibility after a schema upgrade.
- Next step is to review draft PR #1. The owner deferred the real two-person test until after an authorized release. No deployment, merge or messages. Participation counts and shared-project milestones are discussion only.

## Simple introductions

- [Simple introductions](work/simple-introductions.md) supersede the earlier [opening roles](work/opening-roles.md) draft. Either person can reach out. The guide suggests optional ways to work together. New installs use SQLite v5 and v6 draft databases remain readable.
- All 41 Node 24 tests passed in a clean Git export. An independent Claude Opus 5.6 pass and a two-account local Chrome walkthrough covered announcement, signup, cutoff, cancellation, match and contact. No live pilot, deployment or merge.
- Keep priority for in-person-only attendees. Revisit repeated sit-outs after the pilot. The current unmatched notice offers re-entry. An optional playful alternative is under discussion only.
- Next step is to review draft PR #1. The avatar and English profile copy are prepared in the repository. No public Telegram changes. Real-client contact and privacy settings remain unverified, especially for participants without a public username.

## Pilot and relay boundaries

- Preserve signed Telegram identity, the single group, the Monday cutoff, existing preferences and in-person priority. Limit the dashboard to the verified group creator. Allow on-demand simulations without production writes or messages. Keep any published test results separate and opt-in.
- Add an optional, persistent single-repository relay after a real unmatched draw. One keeper at a time, optional branches and notes, group-only history with no Telegram identities. No repository write credentials, third-party access grants or automated execution of contributions.
- Use additive SQLite migrations. No deployment, live sends or paid services. The owner separately authorized public repository changes.

## Owner console and The Stray

- Implemented the [owner console](work/pilot-console.md) and [relay](work/the-stray.md). New SQLite v7 tables isolate opt-in tests and weekly handoffs. Admin access requires the configured group creator. The test draw never enqueues messages. The read-only weekly preview uses production pairing rules.
- Transferred and renamed the public product to Pet-Project-Sitters/pet-project-sitters, preserved PR #1 and verified the two-cat organization avatar. Published the [MIT starter](https://github.com/Pet-Project-Sitters/the-stray) at `e7cc298`. The app uses that repository by default. The product and brand remain reserved.
- All 54 tests passed in a clean Node 24 export. Three simulated Chrome users completed a manual test and an unmatched handoff. The two-user weekly regression passed. The [pilot script](../docs/pilot.md) covers a second pass with two incompatible users. No live draws or sends.
- Next step is to review draft PR #1. Before an authorized rollout, check the hosting link after the GitHub transfer. The prior deployment, volume and backup choices are unchanged. No merge or deployment. Native Telegram and real volunteer handoffs remain untested.

## First chat

- 2026-12-23 on `codex/pilot-readiness` at implementation revision `8480996`. The [static first-chat comic](work/first-chat.md) is optional and available with a weekly or test partner. The short introduction still opens once and remains available through help. No messaging, role, enrollment, scheduling or data changes.
- Two product reviews and one static implementation review with Opus 5.5. All 54 tests passed in a clean Node 24 export. Signed local Chrome simulations verified private contacts, draft targets, test isolation, narrow screens, both themes, keyboard and simulated Telegram back navigation.
- Next step is to review the draft PR checks. The new guide has not been deployed. Real Telegram webviews and first conversations remain unverified.

## Illustrated match notice

- 2026-12-23 on `codex/pilot-readiness` at implementation revision `e6cda00`. The [vertical diagram](work/match-format.md) replaces the separate first-chat comic. One bundled GIF introduces weekly partners with their agreed format and contact button. How it works uses the same static scenes. Pilot draws remain in the app.
- All 57 tests passed on Node 24 in a clean export. Simulated multipart uploads, retries, restarts, contact privacy, two-account matching and an isolated three-account pilot passed. Checked motion, both themes, small screens and back navigation.
- Next step is to review the draft PR checks. No live messaging or deployment. Telegram rendering, autoplay and contact privacy on real devices remain unverified.

## Exchange timing

- 2026-12-23 on `codex/pilot-readiness` at implementation revision `e1dc89a`. The [meeting guide](work/exchange-timing.md) asks partners to choose a time for coffee or a call, swap projects and book a wrap-up one week after meeting. Editable drafts reflect the agreed meeting format. Participants manage their own plans.
- All 57 tests passed in a clean Node 24 export. Verified the GIF preview, narrow mobile layouts, two simulated weekly participants and three pilot accounts. No deployment, merge or live delivery.
- Next step is to review the draft PR checks. Real Telegram playback and conversations remain unverified.

## One sentence per scene

- 2026-12-23 on `codex/pilot-readiness` at implementation revision `6fd9632`. The [short guide](work/short-guide.md) uses three sentences with no scene headings in the Telegram GIF, static Mini App and text fallback.
- All 57 tests passed on Node 24 in a clean export. Checked the GIF at chat width, both Mini App themes, six viewport widths, back navigation and draft preservation. No live Telegram playback, deployment or merge.
- Next step is to review the updated draft PR checks. Real client playback remains unverified.

## Friends review

- 2026-12-23 on `codex/pilot-readiness` at implementation revision `aea5da0`. The [review](work/friends-review.md) covers the simplified Mini App and GIF, the deployed build and invitation prerequisites.
- All 57 Node tests passed in a clean export. Simulated pilot draws and recovery after polling errors passed on both versions. Live readiness and asset parity passed for 7623000. The draft is undeployed.
- Next step is a small group pilot. Check real bot responsiveness and native contact behavior before wider sharing. The updated GIF requires a separate authorized release and a weekly introduction. No real messages or live draws.

## Friends launch

- 2026-12-23 on `codex/pilot-readiness`. Released `5484330` on personal Railway without a merge. [Release evidence](work/friends-launch.md) includes the two English Telegram profiles and a private /start check. No real signup, draw or invitation.
- All 57 tests passed. Production assets and readiness matched the release. A live reply arrived one second after the command with the expected Web App button. Native screen contents and live match delivery remain unverified.
- Open proposal — keep the two cats for the community and distinguish the bot with a purple single-cat robot or a dark terminal badge. The owner asked to see the concepts first. No additional avatar change yet.

## Compact city search and help navigation

- 2026-12-23 on `codex/pilot-readiness` at `9486fd2`. [City search](work/compact-city.md) uses one field and prioritizes exact displayed names. [How it works](work/project-intro.md) credits GeoNames and shows the exchange without the disclaimer or cofounder pitch. The forward action appears only during onboarding. Returning visitors use Telegram BackButton or a header fallback.
- All 57 offline tests passed in a clean Node 24 export. Signed local simulations verified the two help paths, Escape, keyboard and touch selection, city retention, focus restoration and pilot flows. Native Telegram navigation remains unverified.
- Next step is to review draft PR #1. No merge or deployment. Railway remains at `5484330`. Public profile and pinned copy are separate from the drafts in this branch and remain unchanged.

## The Stray discovery

- 2026-12-23 on `codex/pilot-readiness` at `ad8005a`. [The Stray](work/stray-visibility.md) appears in the participant UI only with an eligible unmatched result. The sample invitation focuses on testing signup and pairing. Owner controls and server rules are unchanged.
- All 58 tests passed in a clean Node 24 export. Local weekly and three-person pilot simulations verified discovery, returning to a turn, handoff and clearing expired invitations. No native Telegram test, real messages or deployment.
- Next step is to review draft PR #1 before an authorized rollout. Railway remains at `5484330`.

## Guide order

- 2026-12-23 on `codex/pilot-readiness` at `f0f557d`. [How it works](work/guide-order.md) now explains the weekly draw and compatible meetings above the three illustrated steps.
- All 58 tests passed in a clean Node 24 export. Simulated Telegram navigation, draft retention and the guide layout passed in both themes across six mobile sizes. No native Telegram test, messages, merge or deployment.
- Next step is to review draft PR #1. The previous production release remains at 35f1726.

## Static group welcome

- 2026-12-24 on `codex/pilot-readiness` based on `c296a97`. [The pinned welcome](work/group-still.md) now uses the static 1280 × 1280 image. Verified the bot, pin, image, caption and signup button in Telegram. The personal match animation is unchanged.
- All 60 tests passed. A clean render reproduced both assets byte for byte. No new message, merge or deployment. Railway remains at c296a97. Next step is the voluntary pilot, including checking welcome visibility for new members.
