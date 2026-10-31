# community-under-course-tab

Branch: `feature/community-under-course-tab` (stacked on `fix/community-breadcrumb-pdf-preview`, PR #1931 open against `develop`). Not pushed. No PR yet.

## Objective

Make the whole community feature render under the course header and tabs (like `general` or `participants`), instead of as a separate full-page route. All community behavior is preserved.

## Problem / why

`:cohortId/community` is declared as a sibling of the layout route `:cohortId` (`CohortLayoutPageComponent`) in `courses.routes.ts`, so opening the "Comunidad" tab leaves the course layout. Product asked for the community to live under the tab, without navigating to another screen.

## Scope (authorized)

All community routes move under the layout `<router-outlet />`: feed, `posts/:postId`, `new`, `posts/:postId/edit`, `moderation`, the `moderators` redirect and access-denied. Decision (user): everything, not only the feed.

Out of scope: backend, community features/behavior, the roadmap feature.

## Constraints

- Follow `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`; only `@2026-p4-fe/ui` components and `--tpi-*` tokens; texts via i18n (es/en/pt).
- One `h1` per page: the layout header already has it.
- Strict TDD: observe RED before each change; where no runnable deterministic test exists (CSS sticky offsets), say so and use a proportionate structural check. Never invent RED/GREEN evidence.
- About 400 authored changed lines per task is a planning heuristic only.
- Routing: one delegated writer (2+ non-trivial files); parent verifies. Evidence of the mapping explorer is below.

## Findings (explorer, parent spot-checked routes + guard)

- Layout route `courses.routes.ts:117-123` already has `canActivate: [cohortMembershipGuard, pendingSurveyGuard]` and `canActivateChild: [pendingSurveyGuard]`: the nested entry needs no guards of its own. Current sibling entry: `courses.routes.ts:84-89`.
- Nav tab `community` matches by prefix (only `general` is `exact`), so nested URLs keep it active.
- `can-create-post.guard.ts` and `can-moderate.guard.ts` read the cohort id from `route.paramMap` or only ONE `route.parent`; under the layout the param sits further up (the layout has a component, so `emptyOnly` inheritance does not carry it to a non-empty `community` child). `community-access.guard` already walks all parents.
- Pages read the id from the store first, then `route.parent`.
- `community-page` sticky columns use `--sticky-top` (about 1rem), ignoring the layout nav that sticks at `--shell-header-height`.
- `bindCohortCrumb()` (PR #1931) would duplicate the course crumb the layout already binds.
- Specs that pin the old shape: `courses.routes.spec.ts:115-125`, `cohort-professor-nav.component.spec.ts` (community cases), `moderation-page` and `post-editor-page` breadcrumb stubs.

## Tasks

- [x] T1 Routes: nest `community` (with `loadChildren: COMMUNITY_ROUTES`) in the `:cohortId` layout children and delete the sibling entry. Test first: rewrite the `courses.routes.spec.ts` community test (RED), then move the route (GREEN). Route: delegated writer.
- [x] T2 (premise falsified, regression spec only; no helper) Guards resolve the cohort id at any nesting depth: `can-create-post`, `can-moderate` (and the editor/moderation chain) use one shared walk-up helper. Test first with nested route snapshots (RED), then fix. Route: delegated writer.
- [x] T3 Remove `bindCohortCrumb` (file, calls in community, thread, moderation, editor pages) and fix the specs that stub or spy on breadcrumbs. Test first: assert the pages no longer add a course crumb. Route: delegated writer.
- [x] T4 Community feed heading: stop repeating the course name as `h1` (the layout header owns it); render the section heading as `h2` with the "Comunidad" label, forum suffix and help hint kept. Test first on the rendered heading. Route: delegated writer.
- [x] T5 Sticky offsets: the community columns' `--sticky-top` accounts for the layout nav (shell header + nav height). Pure computation extracted and unit-tested if feasible; otherwise structural check with the exception stated. Route: delegated writer.
- [x] T6 Nav and regression specs: Comunidad stays the only active tab on nested community URLs (feed, thread, editor, moderation). Test only (should already be GREEN; report honestly). Route: delegated writer.
- [ ] T7 Visual check in the browser (QA proxy) for feed, thread, editor, moderation under the tabs: sticky overlap, double scrollbars, spacing. Pending unless a QA environment is available.

## Authorized scope (edit surfaces)

`src/app/features/courses/courses.routes.ts`, `src/app/features/courses/courses.routes.spec.ts`, `src/app/features/courses/ui/cohort-professor-nav/cohort-professor-nav.component.spec.ts`, `src/app/features/community/**` (data-access guards and specs, pages, `ui` only where needed), `src/assets/i18n/{es,en,pt}.json` only if a key is needed.

## Acceptance criteria

- `/courses/:id/community`, `/posts/:id`, `/new`, `/posts/:id/edit` and `/moderation` render inside the course header and tabs; Comunidad is the active tab; trail is Inicio › Cursos › Course › Comunidad (› post / Moderación).
- Guards still redirect correctly (no access, cannot post, cannot moderate) at the new depth.
- No duplicated course crumb and no duplicated course `h1`.
- Community suite and `courses` specs green; ESLint, Stylelint and Prettier clean on touched files.

## Progress

Mapping done (explorer). T1 done.

## Verification evidence

- Environment: the test bundle did not build at the start (installed `@2026-p4-fe/ui` was 0.13.0 while the lockfile pins 0.14.0, and a duplicate `OverlayFocusDirective` import in `recalculation-confirm.component.ts` on the branch). The kit was aligned with `npm install --no-save @2026-p4-fe/ui@0.14.0` (node_modules only). The duplicate import line is outside the edit surfaces: it was removed in the working tree only to run tests, never staged or committed.
- T1 RED: `courses.routes.spec.ts` 1 failed / 39 passed (`mounts the community as a tab under the guarded cohort layout`: `expected [...] to not include ':cohortId/community'`). GREEN: `courses/**` 232 files, 3187 tests passed (a first run had 6 timing failures in unrelated specs that passed on re-run).
- T1 commit: `ee5d5f780`.
- T2: no RED. A real-router spec (`community-guard-nesting.spec.ts`, layout `:cohortId` with component > `community` > `new`/`moderation`, store without a current cohort) is GREEN against the unchanged guards: 2/2, community data-access 45 files, 747 tests passed. A probe showed the page route, its parent `community` and the layout all report `cohortId = c-7`, so the componentless `community` route inherits the layout params and the existing one-parent lookup in `can-create-post` / `can-moderate` already works. The shared walk-up helper was not extracted (nothing observable to drive it); the spec stays as regression coverage for the new depth.
- T2 commit: `dca1554a6`.
- T3 RED: new `leaves the course crumb to the course layout` in the community, thread, moderation and post-editor page specs, 4 failed / 463 passed (`bindPageCrumbs` was called with placement `before`). GREEN after deleting `bind-cohort-crumb.ts` and its four calls: `community/**` 93 files, 1862 tests passed. The post-editor `BreadcrumbService` stub stays: the new test asserts through it that nothing is bound.
- T3 commit: `1ed82083e`.
- T4 RED: community-page spec, 2 failed / 115 passed (`renders the Comunidad heading and the help hint, not the course name`; `has no h1 (the course header owns it) and an h2 heading each section`). GREEN after the heading became `generic-title [level]="2"` with `community.title` (forum suffix and help hint kept; no new i18n keys); the old «course - forum» test now expects `community.title - General`. `community/**`: 93 files, 1862 tests passed.
- T4 commit: `8f917c4e4`.
- T5 RED: `community-sticky-top.spec.ts` (pure `columnStickyTop` and `stickyInsetOf`) failed to compile because the module did not exist (`Cannot find module './community-sticky-top'`), which is a missing-implementation RED, not a behavioral one. GREEN: 7 new tests; `community/**` 94 files, 1870 tests passed. Exception: the ResizeObserver wiring in `community-page.component.ts` cannot run in jsdom (the code returns early without `ResizeObserver`), so the real sticky offset below shell header + course tabs is a structural change only (inset = nav `top` + nav height, nav observed for resizes); the visual check stays in T7. CSS is unchanged: it already reads `--sticky-top`.
- T5 commit: `cb4b29873`. T6 commit: `f809b342d`.
- T6: the nav behavior was already correct (prefix match). The first run of the 5 new cases (post, editor, post edit, moderation, moderation with query) failed 5/5 only because the spec's test router had no nested community routes (`NG04002 Cannot match any routes`); adding one `courses/:cohortId/community/**` route to the spec fixture made them GREEN. `courses/**`: 232 files, 3192 tests passed. No production change in T6.

## Next step

T7 (browser visual check: sticky overlap, double scroll, spacing) is still pending and belongs to the parent.

## Route declaration

Mapping: delegated (one read-only explorer, trigger: more than 5 sequential lookups). Implementation: delegated direct, one writer (trigger: 2+ non-trivial files).
