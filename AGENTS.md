# Pet Project Sitters

## Deployment policy

Do not automatically merge or deploy to DEV when implementing changes, running tests, or preparing a pull request. DEV deployment requires an explicit user request; otherwise stop at a PR with checks. Treat merging into a branch that automatically deploys DEV as a deployment action.

## Planning

- Trivial changes can proceed without a written plan.
- For ordinary changes, write a short task card with the goal, files, acceptance criteria, and scope boundaries. Save it under `.harnessus/work/`.
- For risky changes, record the proposed contracts and boundaries before writing the task card, then check them against the accepted decisions before changing code. This applies to changes to the user interface, Telegram identity or group access, the database schema or existing data, the draw and delivery flow, and hosting. Use the accepted decisions in the decisions log. Resolve conflicting requirements before implementation.

## Verification

Run `npm test` after each implementation task and record the result. A successful command with zero tests verifies only the build. For each acceptance criterion, record the evidence or mark it unverified in the handoff.

When relevant, exercise duplicate Telegram updates, repeated or concurrent draws, and persistence after a process restart against a temporary database. Use simulated Telegram updates for local checks. A live test that sends messages to a real chat requires explicit authorization.

## State

Update `.harnessus/STATE.md` before ending a work session. Record the branch and revision if available, current work, and the next step. Include the results and limits of verification.

## Stops

Ask before spending money, deleting persistent data irreversibly, sending messages to real recipients, or making other irreversible or externally visible changes. Apply the deployment policy above. Make routine implementation choices within the approved scope and report meaningful decisions made by the executor at handoff.

## Decisions

Record accepted decisions in `.harnessus/DECISIONS.md` with the date, decision-maker, and decision. Quote the user's words when they made the decision. Label wording supplied by the executor. Keep open proposals in the state file until accepted.

## Tracking

Record corrections, replanning, returns to an earlier stage, reviews, interruptions requiring a human decision, missed defects, and process friction in `.harnessus/LOG.md` when they happen. Run `harnessus.py metrics` on demand when Git history is available.

## Harness upkeep

Run `harnessus.py check` on request and before changing the harness. Fix mechanical errors and get the user's approval for proposed changes to rules or dial settings.
