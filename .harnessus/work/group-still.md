# Static group welcome

Goal — Make the pinned three-step infographic readable at Telegram chat width.

Contracts — Checked against the group pin, artwork, three-sentence and bot identity decisions. Edit only the original bot message's media. Preserve its caption, entities, signup link, sender and pin. No new post, private notifications, deployment or matching changes.

Files — scripts/render-exchange.mjs, assets/telegram/group-welcome.png, README.md, verification notes.

Acceptance — Compare the still at mobile preview and full sizes, verify the personal GIF stays unchanged, and run npm test. Check the original pinned message in Telegram before and after the edit, including photo, sender, caption and button.

## Verification

- Rendered the 1280 × 1280 PNG from the original SVG and Inter font. Inspected full resolution, 320-pixel preview and a compressed 270-pixel simulation. A second clean render produced the identical PNG and the original personal match GIF byte for byte. All 60 Node 24 tests passed.
- Verified the original pinned animation, message, bot identity, caption entities and button before editing. Telegram returned a photo with sizes through 1280 × 1280 in the same pinned message. Read the pin back via the bot and the owner account, inspected the actual Telegram photo and confirmed the button and caption. No extra message, pin operation, profile change, merge or deployment.
