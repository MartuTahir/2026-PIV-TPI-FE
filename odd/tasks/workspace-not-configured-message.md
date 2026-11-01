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

- [x] T1 `languageFailureKey` spec (both codes, lowercase/hyphen slug, `type` URL) then the copy change in 3 dictionaries x 2 keys + model fallback. Route: inline (small, understood). Evidence: RED (new copy assertion failed against the old text), GREEN write-http-error + assessment-pairing-messages specs, 63 passed; commit 8f25c7e75. `dictionaries.spec` "same keys in every language" already fails on base (10 keys differ), unrelated. Native review: assessed high, candidate declined by the owner.
- [x] T2 Create page spec: 503 `PRACTICAL_WORKSPACE_NOT_CONFIGURED` on `ensureFromMotor` shows message, `submitting`/`preparingPractical` false, no navigation. Route: delegated writer (reads large component spec). Evidence: create spec 130 passed.
- [x] T3 Setup/content page spec: same 503 shows `ensureError`, no navigation to edit/setup, `retryEnsure()` available. Route: delegated writer. Evidence: content spec 140 passed. The page always issues `navigate([], { replaceUrl: true })` to normalise query params, so the assertion targets edit/setup URLs, not "never called".
- [x] T4 Checks. Evidence (parent spot check): both page specs together 270 passed; `eslint` on `src/app/features/challenges` and `src/app/core/models` 0 errors (110 pre-existing warnings); `check:i18n` OK. Not run: full `npm test` and `npm run lint:all`. Known pre-existing failure: `dictionaries.spec` same-keys test.

## Acceptance

- Three dictionaries keep the same keys; lint, tests, `check:i18n` pass.
- PR (when authorized) says `Closes #1960` and that the app was not run in a browser.

## Evidence

(filled as tasks close)
