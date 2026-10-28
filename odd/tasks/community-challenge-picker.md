# community-challenge-picker

## Objective

Front part of tpi-community#204: choose the challenge of a resolution post from a list with titles (no typing UUIDs) for
students and professors, and show the linked challenge in the thread.

## Problem

- The resolution editor builds its list from `/attempts/me` (student-only, COMPLETED only). Staff never get options and
  everybody falls back to pasting a UUID. A challenge without title is shown with its UUID as label.
- The thread does not show which challenge a resolution belongs to (`challengeId` arrives in the post but is unused).

## Contract (closed in 2026-P4-BE/tpi-roadmap#362, implemented in tpi-roadmap PR #364, NOT merged/deployed yet)

`GET /api/roadmap/courses/{courseCohortId}/challenges` -> `ApiResponse` envelope with
`data: [{ challenge_id, title | null }]`, ordered by title (nulls last) then id.

- All PUBLISHED challenges of the cohort, no per-student filter (D18 is resolved here in the front).
- `title: null` does NOT imply published (degraded answer for staff when the Motor is down).
- Student + Motor down -> 503; student not enrolled / professor not owner -> 403.
- The front is built against this contract with mocked responses in tests only; no mocks in production code.

## Decisions (agreed with the user)

- Staff (PROFESSOR/GESTOR/ADMIN) see all cohort challenges. A STUDENT sees only those he COMPLETED, crossing the list with
  `/attempts/me?size=48&status=COMPLETED` (already fetched by the editor page). A student with none gets an empty-state
  notice, not a free-text field (D18: he cannot publish a resolution without a closed attempt).
- Manual UUID field is removed (no hidden fallback).
- Never show a UUID: an option or block without title uses a neutral i18n text.
- Thread block "Resolución de: <title>": staff get a link to `/challenges/:id/preview` (guard `previewChallenges`); students
  see the same text WITHOUT link (no student-accessible challenge detail route exists; launching would start an attempt).
- PR opened as Draft (depends on an unmerged backend). TinyMCE/markdown (#209), editor unification (#229) and the feed
  menu (#207) are OUT of scope: they belong to the other PR.

## Constraints

- Branch `feature/community-challenge-picker` from `origin/develop`. PR target `develop`, Draft.
- Rules in `AGENTS.md`: standalone/OnPush, signals, `input()/output()`, `inject()`, `@if/@for`, kit components from
  `@2026-p4-fe/ui` only, tokens `--tpi-*`, i18n via `t` pipe / `I18nPort` with es+en keys, `SKIP_ERROR_TOAST` for calls the
  screen absorbs, code/comments in English.
- Conventional commits in English. NEVER `Co-Authored-By` or AI attribution (CI rejects it). Do not push. Never run `ng build`.
- Strict TDD (Vitest). One commit per problem. ~400 authored lines per task is a planning heuristic only.
- PR #1721 (split of `thread-page.component.ts`) may need a rebase of the thread block.

## Tasks

- [x] T1 Data access: `CohortChallengesService` (+ model) calling `/roadmap/courses/{id}/challenges` through `HttpGenericService`, unwrap `ApiResponse`; spec first. Route: delegated writer.
- [x] T2 Editor page: `challengesList` from the cohort list; staff all, student crossed with COMPLETED attempts; no UUID labels; loading / error (403, 503) / empty states; route-provided challenge handled without leaking the UUID. Specs first. Route: delegated writer.
- [x] T3 Post editor UI: remove the manual UUID input, toggles and `challengeHint`; empty-state for students; adjust inputs; specs first. Route: delegated writer.
- [x] T4 Thread block: "Resolución de: <title>" (link for staff, text for students, neutral text when title is null/unknown), fetched for `CHALLENGE_RESOLUTION` posts. Specs first. Route: delegated writer.
- [x] T5 i18n es/en: new keys, reword `challengesFailure`/`challengesLoading`, delete obsolete keys (`challengeLabel`, `challengePlaceholder`, `challengeHint`, `challengeManualToggle`, `challengeListToggle`). Route: delegated writer (with T2-T4).
- [x] T6 Verification: focused specs per task, `npm run check:fast`, community suite, `npm run verify`. Route: delegated writer, parent spot check.
- [ ] T7 Draft PR to `develop` with the repo template; note the dependency on tpi-roadmap#364. Route: parent.

## Route declaration

Mapping by one read-only explorer (done, handoff in session). Writer trigger fired (>=2 non-trivial files): one delegated writer, sequential, one commit per task.

## Open items

- RDD is off (global); ordinary checks apply.
- Verify against the real roadmap once #364 is merged and deployed: response shape/camelCase, gateway path with the user JWT, real titles and order, a student and a professor of a test cohort, 503/403 states. Then take the PR out of Draft.
- Student link to the challenge: needs a product decision about a destination; not in this PR.

## Progress / evidence

### T1

- RED (stub returning `of([])`): `Error: Expected one matching request for criteria "Match URL: /api/roadmap/courses/cohort-1/challenges", found none.` (3 failed).
- GREEN: `Test Files 1 passed (1) / Tests 3 passed (3)` with `npx ng test --no-watch --include src/app/features/community/data-access/cohort-challenges.service.spec.ts`.

### T2

- Staff notion on the editor page: cohort role from the community store (`store.me().cohortRole` in PROFESSOR/ADMIN/GESTOR), the same notion the thread page uses for `isStaff`.
- RED (compile stubs for the new members, old list logic): `9 failed | 26 passed (35)`, e.g. `AssertionError: expected [ 'chal-1', 'chal-2' ] to deeply equal [ 'chal-1', 'chal-2', 'chal-3', …(1) ]` and `expected 'chal-999' to be ''`.
- GREEN: `npx ng test --no-watch --include 'src/app/features/community/pages/post-editor-page/*.spec.ts' --include 'src/app/features/community/ui/post-editor/*.spec.ts'` -> `Test Files 2 passed (2) / Tests 67 passed (67)`.
- The editor inputs/outputs were renamed (`attemptsLoading`/`attemptsFailed`/`retryAttempts` -> `challengesLoading`/`challengesFailed`/`retryChallenges`) because they now cover the cohort list too.
- pt.json was not touched (outside the allowed surfaces). `dictionaries.spec.ts` 'same keys in every language' already fails on origin/develop because pt.json lacks ~502 es keys; es/en parity holds.

### T3

- RED: `3 failed | 32 passed (35)`, e.g. `AssertionError: expected null not to be null` (empty state missing) and `expected <input …(7)></input> to be null` (manual UUID field still rendered on failure).
- GREEN: `Test Files 2 passed (2) / Tests 70 passed (70)` (post-editor + post-editor-page specs).
- Obsolete keys `challengeLabel`, `challengePlaceholder`, `challengeHint`, `challengeManualToggle`, `challengeListToggle` removed from es/en after `git grep` found no other use; new keys `challengesEmptyTitle`, `challengesEmptyDescription`.

### T4

- Staff link: `<a genericButton variant="link" [routerLink]="['/challenges', id, 'preview']">`. Route verified in `src/app/features/challenges/challenges.routes.ts` (`:challengeId/preview`, `canMatch: [permissionGuard('previewChallenges')]`), mounted at `challenges` in `core/routing/authenticated-shell.routes.ts`. `canLink` = `PermissionsService.can('previewChallenges')`.
- Component spec RED (empty-template stub): `3 failed | 2 passed (5)`, e.g. `AssertionError: expected undefined to be '/challenges/123e4567-e89b-12d3-a456-426614174000/preview'`. GREEN: `Tests 5 passed (5)`.
- Thread spec RED (no block yet): `5 failed | 168 passed (173)`, e.g. `AssertionError: expected "vi.fn()" to be called with arguments: [ 'c-100' ]`. GREEN: `Tests 173 passed (173)`.
- Text is built from `resolutionOfLabel` ("Resolución de:") plus the title (or `resolutionUntitled`), so the link text is only the title.

### T5 / T6

- i18n landed with the code that uses it (T2-T4 commits): new `challengeUntitled`, `challengesEmptyTitle`, `challengesEmptyDescription`, `thread.resolutionOfLabel`, `thread.resolutionUntitled`; reworded `challengesLoading`/`challengesFailure`; removed the five obsolete keys.
- Community folder + dictionaries spec: `Test Files 1 failed | 74 passed (75)`, `Tests 1 failed | 1417 passed (1418)`; the only failure is the pre-existing pt.json parity (see T3).
