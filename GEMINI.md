# GEMINI.md

Read and strictly follow [`AGENTS.md`](./AGENTS.md) before analyzing, planning, or modifying code. It is the single source of truth (architecture, FORBIDDEN list, harness, UI kit and design-token rules).

For UI work also read `docs/design/SKILL.md` and `docs/skills/accessibility/SKILL.md`. Never bypass hooks (`--no-verify`); run `npm run check:fast` while iterating and `npm run verify` before pushing.

## Test & Verification Profiles (Hardware: i5 11400f, 6C/12T, 16 GB RAM)

Use the permanent hardware-tailored profiles autonomously without needing the user to remind you:

- While iterating or verifying changes in a PR branch: execute `npm run test:pr` (fast check on modified files + related specs with 4 workers).
- For complete verification under moderate resource load: execute `npm run test:balanced` (4 workers).
- For full fast verification before final delivery: execute `npm run test:aggressive` (parallel static gates + 6-8 workers).
