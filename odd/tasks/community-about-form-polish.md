# community-about-form-polish

Branch: `fix/community-about-form-polish` (worktree `../2026-PIV-TPI-FE-community-polish`, base `origin/develop` faf45ee67). Not pushed. No PR yet.

## Objective

Fix three community front defects found while testing the deployed front. Back-end behavior is unchanged.

## Scope (authorized)

- T1 "Acerca de" card shows the literal text `null` for posts and unanswered questions when the community has no posts.
- T2 Create/edit forum form shows the browser's native number spinners inside the "Orden" input. The two purple stepper buttons stay.
- T3 Thread footer shows two identical chat icons (post comments and answers counters), which reads as duplicated comments. Give the answers counter its own icon.

Out of scope: student access to `/stats` (403, decision pending), S3 credentials, agent availability, anything in the back repo.

## Constraints

- Backend contract: a value that cannot be computed is `null`, never `0` (docs-community/ARQUITECTURA.md in tpi-community). The front must coerce, not the back.
- Follow the front `AGENTS.md`/`CLAUDE.md`, i18n dictionaries, accessibility rules, and the repo test runner. Strict TDD where a runnable test exists.
- About 400 authored changed lines per task is a planning heuristic only.

## Tasks

- [x] T1 Coerce `posts` and `questionsUnanswered` to 0 in the about stats store and fix the `CohortStats` model type (`community-side.store.ts`, `community.models.ts`, `community-about.component.ts`). Test first.
- [x] T2 Hide native number spinners on the forum order input via CSS, keep the purple buttons (`community-forum-form.component.*`). Test or structural check.
- [x] T3 Distinct icon for the answers counter in the thread footer (`thread-page.component.html`). Test or structural check. (Superseded: the answers counter was removed, see evidence.)
- [x] T4 The About card reads `GET /cohorts/{id}/summary` instead of `/stats` so students can see it (`/stats` needs staff `VIEW_AUDIT` and returns 403 to students). Back counterpart: branch `feature/cohort-summary-card-fields` of tpi-community, which adds `questions_unanswered`, `median_first_response_seconds` and `active_participants_7d` to `/summary`. Touches `community.service.ts`, `community.models.ts`, `community-side.store.ts` and the specs that pin them. Test first. Evidence: RED (service+store specs expected `/summary`, 6 failed), GREEN community suite 1282 passed; commit 1fa26da98.

- [x] T5 The post's comment button in the thread footer shows the size of the conversation: answers + visible comments of the post (`p.totalAnswers + postCommentCount()`), so it matches the feed card ("3 respuestas") instead of showing 0 when there are answers. The accessible label of that button must say it counts answers and comments (new i18n keys, es and en); answer-level comment buttons keep counting only their own comments. Decision (user, option A): comments made under each answer are NOT included. Test first. Evidence: RED (TS2339 conversationSize missing, specs did not compile), GREEN community suite + dictionaries.spec 1292 passed; commit in git log (feat(community): count answers in the post comment button).

## Route declaration

Delegated direct: one writer for T1-T3 (3 non-trivial areas, reading prepares the write). Parent verifies with one spot check.

## Acceptance

- Empty community renders `0` and `0`, never `null`; median still renders its empty marker.
- No native spinners in the order input; purple buttons still work.
- Footer counters use two different icons.
- Community test suite, lint and typecheck pass.

## Progress / evidence

- T1 398f3f63f: RED observed (posts null, questionsUnanswered undefined), GREEN after `?? 0`; store spec 5/5; eslint and tsc clean.
- T2 f16601b66: CSS via `.order-row ::ng-deep input[type='number']` (input lives inside kit generic-input; ::ng-deep already used in repo). Stylelint and prettier clean. No unit test: jsdom/browser spinner pseudo-elements are not computable, exception to test-first.
- T3 b1806cd57: first attempt gave the answers counter its own `scroll` icon. SUPERSEDED after user feedback: the intent was a single comments counter (the existing comment button already shows its count), so the answers counter is removed from the post footer (the "Respuestas (N)" heading already shows it). RED observed (spec expected one `app-comment-button` and no answers `.stat-item`), GREEN after removing the block; thread-page spec 155/155, community suite 67 files / 1282 tests, eslint, prettier and tsc clean.
- Local verification note: the local e2e Postgres (`community-e2e-db`, created 2026-10-23) already held 5 posts, 5 comments and 7 answers, so the empty-community case needs another cohort UUID.
- Full community suite (ng test --include community): 67 files, 1282 tests passed. tsc -p tsconfig.app.json --noEmit clean. eslint clean on changed files.

## Next step

Delegate the writer, then spot check.
