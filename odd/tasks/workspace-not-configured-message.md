# workspace-not-configured-message

Branch: `fix/workspace-not-configured-message` (base local `develop` 14bdabdf0; `origin` was unreachable, so not re-fetched). Not pushed. No PR yet.
Issue: https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/1960. Handoff: `tpi-practical-challenge/odd/reports/fe-workspace-not-configured-handoff.md`.

## Objective

When creating a practical challenge fails with `503` / `PRACTICAL_WORKSPACE_NOT_CONFIGURED`, the user stays on the screen and the message says, truthfully for every cause of that code, that the Git workspace is not configured for the organization or the language and to contact the course administration.

## Scope (authorized)

- Reword `practicalLanguages.workspaceNotConfigured` and `errors.byType.workspace-not-configured` in `es`, `en`, `pt`, plus the fallback in `core/models/problem-details.model.ts`.
- Specs: `languageFailureKey`, create page 503, setup/content page 503.

Out of scope: backend, new error codes, `challengeGitAuthoringErrorKey` (professor Git 422), parsing `detail`/`title`, orphan Motor challenge cleanup, `.github/workflows/*`.

## Constraints

- Branch on `code` only. English code/comments/keys; user copy only through the three dictionaries with identical keys.
- No push / PR without owner authorization. Conventional commits, no AI attribution (user rule).
- About 400 authored changed lines per task is a planning heuristic only.

## Tasks

- [ ] T1 `languageFailureKey` spec (both codes, lowercase/hyphen slug, `type` URL) then the copy change in 3 dictionaries x 2 keys + model fallback. Route: inline (small, understood).
- [ ] T2 Create page spec: 503 `PRACTICAL_WORKSPACE_NOT_CONFIGURED` on `ensureFromMotor` shows message, `submitting`/`preparingPractical` false, no navigation. Route: delegated writer (reads large component spec).
- [ ] T3 Setup/content page spec: same 503 shows `ensureError`, no navigation, `retryEnsure()` available. Route: delegated writer.
- [ ] T4 Checks: `npm run lint`, focused specs, `npm run check:i18n`.

## Acceptance

- Three dictionaries keep the same keys; lint, tests, `check:i18n` pass.
- PR (when authorized) says `Closes #1960` and that the app was not run in a browser.

## Evidence

(filled as tasks close)
