# The Stray

## Goal

Offer a voluntary shared project to people who sat out the latest draw. A participant can continue any previous idea or start an unrelated branch. Group members can explore the trail.

## Boundaries and files

The proposed boundaries in STATE preserve ordinary introductions, meeting priority, private group membership and the weekly schedule. SQLite adds a scoped relay log without modifying results or notifications. The Mini App verifies membership before each read or write. The relay never requests GitHub credentials, executes submissions, grants repository access or sends messages. The pilot has separate state. The repository and branch names come from different sources. The operator sets the GitHub repository and participants supply constrained branch names and plain text.

- Relay storage, state transitions and tests live in `src/stray.js` and `tests/stray.test.js`.
- The compact panel uses `public/stray.js` and `public/stray.css`.
- The standalone starter and contribution guide live in the separate [The Stray repository](https://github.com/Pet-Project-Sitters/the-stray).
- The parent task owns authentication, routes, migration wiring, panel visibility and session records.

## Acceptance

- Eligible sitters can decline, claim once, pass without changes, leave a note or share a branch derived from any prior branch or an unrelated idea.
- Claims serialize across connections, survive reopening and expire at the next weekly cutoff. A stale page cannot mutate a new round or pilot.
- Group-facing history hides member identities, escapes text and keeps links on the configured repository. Test history remains separate.
- A dependency-free seed works offline with directions for trying it, making a branch, submitting changes and passing it on.

## Verification

- Node 24.24.0 `npm test` passed all 47 tests present at relay handoff, including six relay tests. An earlier integration run lacked the in-progress pilot asset. The integrated rerun passed after the asset landed.
- The weekly API test exercised simulated signed requests, missing authorization, revoked membership, a forged eligibility flag, duplicate claims, branch validation, passing and group-only viewing. Database tests covered decline, pass without changes, a note, continuing an older branch, starting fresh, stale rounds, reopening SQLite and pilot isolation.
- In a separate local check, eight Node processes attempted the same turn with different eligible IDs against a temporary SQLite file. Exactly one succeeded. Seven received conflicts. Reopening the file showed one keeper.
- A local Chrome check with simulated state at 320 pixels exercised taking a turn, starting fresh, a 48-character branch, passing and the history link. HTML-like input remained literal in both the panel and the offline starter. Six accessibility scans across these views, including a dark theme, reported zero axe violations. No horizontal overflow appeared.
- Published the MIT starter to the authorized organization as commit `e7cc298`. Verified the default branch and GitHub license detection. Real Telegram clients and contributor pull requests remain unverified. A maintainer reviews new branches. The app records self-reported handoffs and does not check whether a branch exists.
