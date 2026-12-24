# Opening animation

Add a short, one-shot exchange to the first illustration in public/index.html and public/app.css. This is a presentation choice in response to the owner's question about animation.

- Start when the guide opens. Keep the selected step and layout stable. Allow immediate navigation.
- Verify opposite directions, a static end state, reduced motion and both themes in local Chrome with simulated Telegram. Check narrow screens and help re-entry.
- Run Node 24 tests and PR checks. No change to logic, storage, notifications, permissions or deployment.

## Evidence

- Chrome with simulated Telegram launch data reported no animation during loading, then three finite animations in the guide. Measured folder centers at 500 and 900 ms in each theme. The top folder moved from x=175 to 222 and the lower from x=235 to 188. Both returned to x=195 at 1800 ms. Guide bounds stayed fixed across all sampled frames.
- Verified natural completion, immediate interruption, replay on selecting Fork and opening help, and no animation under reduced motion. Reviewed the frame sequence. The existing touch, keyboard, 320px and enlarged-text checks passed. Five axe scans reported no violations.
- Both implementation passes passed all 28 Node 24 tests. Git diff check passed. Native Telegram remains unverified. No live messages, merge or deployment.
