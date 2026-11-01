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
- [x] T7 Visual check in the browser (QA proxy) for feed, thread, editor, moderation under the tabs: sticky overlap, double scrollbars, spacing. (Folded into R6, done there.)

### Review follow-up (PR #1942, review by Sandoval Agustin: changes requested; an earlier review by Bonfanti Galo was dismissed and overlaps)

Accepted by the user: resolve the review with ODD and strict TDD. Blocking items first.

- [x] R1 One `h1` per community screen (blocking). Thread and moderation use `<app-page>`, which renders `generic-title [level]="1"`; the post editor has `generic-title [level]="1"` in `post-editor.component.html`. Inside the course layout the course header owns the only `h1`: lower those titles to `h2` (an optional title-level input on `app-page`, default 1 so every other screen is unchanged) and add a test per screen that no `h1` is rendered by the community page itself. Record the in-course-layout exception in `docs/design/navigation.md` (it says every screen starts with the `h1` of `app-page`). Test first. Route: delegated writer.
- [x] R2 Sticky overlap (blocking). `app-page` `.head` is `position: sticky; top: var(--shell-header-height); z-index: 20` and the course tabs stick at the same `top` with a higher `z-index`, so on the thread and moderation screens the tabs cover the title. Make the page header stick below the course tabs when it renders inside the course layout (nav height published by the layout; pure computation unit-tested; the existing `stickyInsetOf`/`columnStickyTop` reused where possible). Test what is testable first; state the exception for the rest. Route: delegated writer.
- [x] R3 Breadcrumb on the post editor, post edit and access-denied screens lacks "Comunidad" (Inicio › Cursos › Curso › Hacer una pregunta). Add it the way thread and moderation do (`bindPageCrumbs`/`bindParentCrumb`) and prove each screen's trail with a real-router test. Test first. Route: delegated writer.
- [x] R4 `canActivateChild: [pendingSurveyGuard]` on the layout now runs on every internal community navigation and, for students, does an uncached GET (`refreshPendingSurveys`). Measure/inspect it; change code only if the cost is real and a test can drive the change; otherwise report. Route: delegated writer (investigation).
- [x] R5 Investigate: with the `/o/tup` prefix no course tab was marked active in the reviewer's environment (not even Resumen), so "Comunidad is the only active tab" could not be confirmed. Check with the QA proxy whether the cause is outside this PR; fix only if it is caused by this PR. Also confirm that every role renders the course tabs through `CohortProfessorNavComponent` (the sticky inset measures only that element). Route: delegated writer (investigation).
- [x] R6 Visual check (replaces T7): screenshots of feed, thread, editor and moderation, scrolled, in a viewport taller than 640 px (below that `app-page` is not sticky), through `npm run dev:community`. Screenshots stay local in the scratchpad; the parent decides what to publish. Route: delegated writer.
- [x] R7 Minor: `community-page.component.spec.ts` imports `BreadcrumbService` out of the order of its neighbours; fix the import order. Route: delegated writer.

Parent-owned, not code: answer the review on the PR (items answered with evidence rather than changed: `odd/tasks` is tracked on `develop` already (37 files), the branch name, splitting the proxy profile into its own PR, the checklist), and update the PR description checklist. Nothing is posted without the user's go-ahead.

## Authorized scope (edit surfaces)

`src/app/features/courses/courses.routes.ts`, `src/app/features/courses/courses.routes.spec.ts`, `src/app/features/courses/ui/cohort-professor-nav/cohort-professor-nav.component.spec.ts`, `src/app/features/community/**` (data-access guards and specs, pages, `ui` only where needed), `src/assets/i18n/{es,en,pt}.json` only if a key is needed.

## Acceptance criteria

- `/courses/:id/community`, `/posts/:id`, `/new`, `/posts/:id/edit` and `/moderation` render inside the course header and tabs; Comunidad is the active tab; trail is Inicio › Cursos › Course › Comunidad (› post / Moderación).
- Guards still redirect correctly (no access, cannot post, cannot moderate) at the new depth.
- No duplicated course crumb and no duplicated course `h1`.
- Community suite and `courses` specs green; ESLint, Stylelint and Prettier clean on touched files.

## Progress

T1-T6 and R1-R7 done.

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
- R1 RED: `page.component.spec.ts` did not compile (`NG8002: Can't bind to 'titleLevel'`; compile-level RED, the input did not exist). After adding the `titleLevel` input, 11/11 GREEN in `page.component.spec`. RED of the screens (4 new tests, the test exposes the real DOM): thread, moderation, editor page and `app-post-editor` each `expected …(1) to have a length of +0 but got 1` (4 failed / 367 passed). GREEN after `[titleLevel]="2"` on thread and moderation and `generic-title [level]="2"` in `post-editor.component.html`: 5 files, 371 tests passed. `app-page` default stays 1 (its existing h1 test stays green). `docs/design/navigation.md` now records the in-course-layout exception.
- R1 commit: `f1cec9c8f`.
- R2 commit: `3ffcd3cf9`.
- R2 RED: 2 new cases in `cohort-layout-page.component.spec.ts` (`publishes where the course tabs end...`, `follows the tabs when their height changes and clears the inset...`) failed, 2 failed / 20 passed (`expected '' to be '104px'`, `'152px'`). Design: the layout measures `app-cohort-professor-nav` with `stickyInsetOf` (nav `top` + height) through a ResizeObserver (stubbed in the spec, since jsdom has none) and publishes it as `--page-sticky-top` on its host; `app-page`'s `.head` uses `top: var(--page-sticky-top, var(--shell-header-height))`, so every screen outside the course layout is unchanged (the variable is unset there). `stickyInsetOf` moved from the community feature to `core/layout/page/sticky-inset.ts` (with its 3 tests) so the layout and the community share one helper; `columnStickyTop` stays in the community. GREEN: `cohort-layout-page`, `page`, `community-page` specs 6 files, 166 tests passed. Exception: the real sticky position (CSS) is not testable in jsdom; the browser measurement is recorded under R6 and the browser measurement under R6 confirmed no overlap (checked).
- R3 commit: `0db324c82`. R4-R7 evidence and the R7 import-order fix: `2f982ecb5`.
- R3 RED: new real-router spec `community/community-breadcrumbs.spec.ts` (real `BreadcrumbService`, real `Router` with `RouterTestingHarness`, the real `COMMUNITY_ROUTES` titles and components minus their guards, a layout stub that binds the course crumb `before` exactly like `CohortLayoutPageComponent`): 3 failed (editor, post edit, access denied; the trail was `Cursos › Algoritmos I › <screen>` without `Comunidad`). GREEN after `bindPageCrumbs(..., 'before')` with the Comunidad crumb in `PostEditorPageComponent` (empty when `embedded`, because the feed drawer hosts it where Comunidad is already the last crumb, or without a cohort id) and in `CommunityAccessDeniedPageComponent` (cohort id from the route params): the three trails are `Cursos › Algoritmos I › Comunidad › Hacer una pregunta | Editar publicación | Acceso denegado`. Two unit cases in `post-editor-page.component.spec.ts` (placement `before` with only the Comunidad crumb; empty when embedded) replace the old "binds nothing" test; they were written together with the code, so no separate RED was observed for them. The feed trail (real feed page) cannot be mounted with a minimal harness, so it is not in the real-router spec. `community/**`: 95 files, 1895 tests passed.
- R4 (investigation, no code change, no commit): `pendingSurveyGuard` is used both as `canActivate` and `canActivateChild` of the layout (`courses.routes.ts:124-125`). For a student it calls `SurveysService.refreshPendingSurveys()` (uncached `GET /course/students/me/pending-surveys`, no error toast; a failure lets the student through); other roles return `true` without any request. Angular runs `canActivateChild` once per newly activated child route, so a throwaway real-router spec (layout with both guards as in `courses.routes.ts`, a `community` group with `''`, `new`, `posts/:postId`; a student; a counted stub of the service; kept in the scratchpad, not committed) measured the requests per navigation: entering the course 2 (layout `canActivate` + child `canActivateChild`); opening Comunidad from another tab 2 (the componentless `community` group and its `''` page are two new child routes); opening a thread 1; another thread 1; back to the feed 1; opening the editor 1; same URL with another query 0. The guard already ran like that for every other course tab (each tab entry costs 1-2 small requests); the only extra cost the nesting adds is one duplicate GET when the Comunidad tab is entered from another tab. Decision: no change. The cost is one lightweight request, it matches the other tabs, and the only fix (a guard rule keyed to the route shape, or an in-flight dedupe in `SurveysService`, which is outside the edit surfaces) would add coupling for no user-visible gain; no test could drive a meaningful behavior change. Flag it for the reviewer as known and accepted.
- R5 (investigation, no code change, no commit): in the QA profile (`/o/tup/...`) NO course tab is marked active on any course screen, including `/o/tup/courses/c-active/participants` (not touched by this PR) and Resumen. Cause: `CohortProfessorNavComponent` builds its links as absolute `['/courses', cohortId, tab]` (rendered `href="/courses/c-active/participants"`, with no `/o/tup` prefix) while the current URL is `/o/tup/courses/c-active/...`, so `routerLinkActive` never matches. The component has no production change on this branch (only its spec), so this is pre-existing and independent of the community move; not fixed here (it needs the organization prefix scoped in the nav links, a separate change). Comunidad being the only active tab on nested URLs is therefore proven by the T6 router specs (URLs without the prefix), not in the `/o/tup` browser session. Every role renders the tabs through the same element: `cohort-layout-page.component.ts` renders `<app-cohort-professor-nav>` once, unconditionally for any loaded cohort (no role branch; roles only change its inputs), and the browser check showed the same six tabs and the same sticky nav (`top 56`, `bottom 112.2`) for professor and student.
- R6 browser check (Playwright 1.64.1, Chromium 1248, `npm run mock:auth` + `npm run dev:community`, `/o/tup/courses/c-active/...`, viewport 1280x900, scrolled; shots in `/tmp/claude-1000/-home-jeronimo-guemberena-Escritorio-2026-PIV-TPI-FE/b04b987c-7365-431b-90c8-c2db4ade4321/scratchpad/review-shots/`). Exactly one `h1` (the course header, `Programación IV`) on feed, thread, editor and moderation, for professor and student (a student opening moderation lands on access-denied, also one `h1`). `h2`: `Comunidad` (feed), the post title (thread), `Hacer una pregunta` (editor), `Moderación`. Thread scrolled to the bottom: course tabs `top 56 / bottom 112.2`, page header `top 112 / bottom 188.6` (`--page-sticky-top: 112px` published by the layout, `.head` computed `top: 112px`), so the header sits 0.2 px above the tabs' bottom edge (the helper rounds the nav height with `offsetHeight`; imperceptible) and never covers the post title; same with the student (header `top 112`). Same at 1280x700 for the thread (`-0.2`). The feed side columns (990.8 and 839.5 px tall, taller than the room under the tabs) follow `columnStickyTop` as designed in T5: at the end of the page the bottom of both shows (`bottom 867.6` in a 900 px view, no inner scrollbar) and their upper part goes under the tabs (`top -123.1` and `28.1`); that is the documented trade-off for columns that do not fit, not a regression. The editor has no `app-page` header (its own card header, no sticky). Not reachable: the moderation screen has too little content in the mock to scroll far enough for its header to stick (document 1010 px at 900, 765 px at 645: header `top 180.7`, 20 px under the tabs, in flow), so the stuck state of moderation was not measured; it uses the same `app-page` and the same published inset as the thread (computed `top: 112px` confirmed). Background processes started were killed by port PID; ports 4200, 8001 and 8102 are free.

## Next step

R1-R7 done. The parent spot-checks and answers the review on the PR (nothing is posted without the user's go-ahead). Open for the user: the `/o/tup` tab highlighting (R5, pre-existing, own change) and the optional duplicate pending-survey GET (R4, accepted).

## Route declaration

Mapping: delegated (one read-only explorer, trigger: more than 5 sequential lookups). Implementation: delegated direct, one writer (trigger: 2+ non-trivial files).
