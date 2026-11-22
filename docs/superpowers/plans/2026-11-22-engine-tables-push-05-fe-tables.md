# Engine tables push — Plan 05: FE tables (server pagination + push)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The engine-backed staff tables ask only for what they show and reload on `RESOURCE_CHANGED` instead of polling. Ships as **one PR** (decided).

**Architecture:** Each page keeps its page/size/search/sort in signals that feed an `rxResource`/`httpResource` request (same pattern as `courses/pages/cohort-grades-page`), shows the standalone `generic-pagination` (kit standard: never the table's internal pager for server data), and registers `ResourceInvalidationService.watch('course-attempts', scope, reload)` (Plan 03) in place of `pollEvery`. Reloads keep page, filters and sort because they live in those signals.

**Tech Stack:** Angular 22, signals, `rxResource`, kit `@2026-p4-fe/ui` ^0.21 (`generic-table`, `GenericTableRowDetail`, `generic-pagination`, `generic-search-field`, `generic-select`), Vitest via `ng test --include`.

**Spec:** `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md` sections 4-5 + Decisions log. Depends on Plan 03 (FE core, merged first) and Plan 04 (engine endpoints deployed first).

## Global Constraints

- Repo `2026-PIV-TPI-FE`; feature root `src/app/features` (`F/`). Branch `feature/engine-tables-server-pagination` from `develop` after Plan 03 is merged. Conventional commits, no AI attribution, never `--no-verify`, never `ng build`.
- Read before UI work: `AGENTS.md` FORBIDDEN list, `docs/design/SKILL.md`, `docs/skills/ui-standardization/SKILL.md` + `references/standards.md`, `docs/skills/accessibility/SKILL.md`. The PR must state it also covers logic (server search/pagination, debounce), which the ui-standardization skill leaves out by default.
- Server lists: standalone `<generic-pagination appAnnouncePagination …>` under the table (pattern `cohort-grades-page.component.html:113-132`), table `[pageSize]="rows().length"`, no `sortable` columns, sort through a `generic-select` in the filter bar, `PAGE_SIZE.dense` + `PAGE_SIZE_OPTIONS.dense`, `allowCustomPageSize`, size/search/sort change → page 0, empty page with `total > 0` → last page, focus moves to the results after a page change (`shouldFocusResultsAfterLoad` pattern).
- Keep the previous page on screen while reloading and on a failed background reload (`linkedSignal` `lastResponse` pattern, `cohort-grades-page.component.ts:252-262`). Background reloads never flash skeletons (`backgroundRead` pattern, `:314`, `:328-337`).
- Search: one `filter-bar` with `role="search"`, `generic-search-field` with 300 ms debounce, Enter applies now, visible `role="status"` result count.
- Every new text in `src/assets/i18n/es.json`, `en.json`, `pt.json` with the same keys and placeholders (`dictionaries.spec.ts`). Tracking texts under `submissionTracking.*`, queue texts under `courses.submissions.queue.*`.
- Push: `inject(ResourceInvalidationService).watch('course-attempts', () => ({ courseId: … , challengeId?: … }) or null, reload)`; when a page uses `CohortGradesService` page cache, call `clearGradebookCache()` before `reload()`.
- Targeted specs: `npx ng test --no-watch --include=<file or folder>`; lint while iterating: `npm run check:fast`.

## Wire contract used (from Plan 04)

- Queue: `GET /engine-challenge/courses/{cohort}/attempts?status=…&page&size&sort=submitted_at_asc|submitted_at_desc&challenge_ids&student_ids&match=all|any` → `CourseAttemptItem[]` + `X-Total-Count`.
- Tracking page: `GET /engine-challenge/courses/{cohort}/challenges/{challenge}/students/latest-attempts?student_ids&status&sort=started_at_desc|status|score_desc|score_asc&page&size` → `[{ student_id, attempt_count, latest_attempt: CourseAttemptItem }]` + `X-Total-Count`.
- Tracking summary: `GET …/challenges/{challenge}/attempts/summary` → `{ students_with_attempts, solving, pending, finished }`.
- Grades summary: `GET /engine-challenge/courses/{cohort}/grades/summary?challenge_ids&mandatory_challenge_ids&rule&approval_threshold&enrolled_count` → today's shape + per challenge `passed`, `failed`, `submitted`.
- Participants (tpi-course): `GET /course/course-cohorts/{id}/participants?role=STUDENT&status=VALIDATED&search&sort=NAME&page&size` (size ≤ 100) → Spring page (`content`, `totalElements`).

## Review Focus

1. **Review queue prev/next** (`PendingCorrectionQueue`) must keep working across pages: from the last item of a page "next" loads the next page. T1 test `queueAdvancesIntoTheNextPage`.
2. **Batch reopen in the theoretical page** must target students from every page, not only the visible one (selection keyed by student id; group pick from the full roster `cohortGroups.listAllStudents`). T5 tests `groupPickIncludesStudentsOnOtherPages`, `batchTargetsPickedStudentsFromOtherPages`.
3. **A `RESOURCE_CHANGED` while the user is on page 3 with a search** reloads page 3 with the same search. One test per page `reloadsTheSamePageOnInvalidation`.
4. **Student search matching more than 100 students** shows "refine your search" and sends no request. T1 `tooBroadStudentSearchAsksToRefine`.
5. **No poll left** in the target pages: each page spec asserts no `setInterval` is registered (fake timers) and the plan's final grep `rg -n "pollEvery\(" <target files>` returns only the documented exceptions.

---

### Task 1: Pending queue (T3) — `courses/pages/cohort-submissions-page` pending view

**Files:** `F/courses/data-access/pending-corrections.service.ts` (+spec), `F/courses/data-access/pending-correction-queue.ts` (+spec), `F/courses/pages/cohort-submissions-page/cohort-submissions-page.component.ts` (inline template; +spec).

**Interfaces:**

- `PendingCorrectionsService.page(query: PendingQueueQuery): Observable<PendingQueuePage>` with `PendingQueueQuery = { cohortId; page; size; sort: 'submitted_at_asc' | 'submitted_at_desc'; challengeIds: readonly string[]; studentIds: readonly string[]; matchAny: boolean }` and `PendingQueuePage = { items: PendingCorrection[]; total: number }` (total from `X-Total-Count`). Names: the page's student ids through the existing names source used by the scope (`PendingScope.students`) — if a name is missing, `MiniProfileService.names(ids)`.
- `PendingCorrectionsService.count(cohortId): Observable<number>` = `page({…, page: 0, size: 1})` total → feeds the pending button (replaces `pendingTotal` from the gradebook).
- Search resolution in the page: text matching challenge titles of the course (already loaded columns) → `challengeIds`; text with ≥ 3 chars → participants `search` (size 100) → `studentIds`; both present → `matchAny: true`; participants `totalElements > 100` → show `courses.submissions.queue.refine` and send nothing.
- `PendingCorrectionQueue.start(scope, query, items, total)`; `next()` past the end loads `query.page + 1` through `page(...)`; `previous()` before the start loads `query.page - 1`. Keep `isMember`, `clear`.
- Push: `watch('course-attempts', () => cohortId ? { courseId: cohortId } : null, () => pendingList.reload())`.
- Delete `fetchAllCourseAttempts` usage here; delete `load(scope)` once no caller remains.

- [ ] Failing tests: service `pageSendsFiltersSortAndReadsTotal`, `countReadsTheTotalWithOneRow`; queue `queueAdvancesIntoTheNextPage`, `queueGoesBackIntoThePreviousPage`; page `pendingListShowsOnePageWithServerTotal`, `searchByChallengeTitleSendsChallengeIds`, `searchByStudentSendsStudentIds`, `searchMatchingBothUsesMatchAny`, `tooBroadStudentSearchAsksToRefine`, `sortSelectSendsSubmittedAtDesc`, `reloadsTheSamePageOnInvalidation`, `pendingButtonCountComesFromTheServerTotal`. Update the existing tests that assert client-side narrowing/whole-list queue to the paged behavior (same intent).
- [ ] Implement. Run `npx ng test --no-watch --include=src/app/features/courses/data-access --include=src/app/features/courses/pages/cohort-submissions-page --include=src/app/features/courses/ui/pending-correction-bar` → PASS. Commit `feat(courses): page the pending grading queue on the server`.

### Task 2: Per-challenge view (T4) and dashboard summary (T5)

**Files:** `F/courses/data-access/cohort-grades-summary.service.ts` (+spec), `cohort-grades-summary.models.ts`, `cohort-grades-summary.view.ts` (+spec), `F/courses/ui/cohort-grades-summary/*` (+spec), `F/courses/pages/cohort-submissions-page/*` (challenges view), `F/courses/pages/cohort-dashboard-page/cohort-dashboard-page.component.ts` (:252, :280).

**Interfaces:**

- `CohortGradesSummaryService.summaryResource(cohortId)` now reads `grades/summary` with `challenge_ids`/`mandatory_challenge_ids` from the roadmap columns (`pagedRoadmapColumns`) and `enrolled_count` from one participants call (`size=1`, `totalElements`), mapping to `CourseGradesSummaryView` with `source: 'engine'`. FE approval rate per challenge = `passed / (passed + failed) * 100` (null when both 0).
- The large-cohort warning (`largeCohort`, `GRADES_SUMMARY_LOCAL_STUDENT_LIMIT`) is removed (source is never `local` anymore); the related spec `ready_warnsOnlyWhenTheCohortIsAboveTheLocalLimit` is replaced by `ready_namesTheEngineAsTheSource`.
- Challenges view of the submissions page: rows from the summary's `challenges[]` (`submitted`, `passed`, `pending_correction`) + type from the roadmap columns; same columns and order (pending first) as today; `students` = `enrolled_count`.
- Dashboard: `watch('course-attempts', () => ({ courseId }), () => grades.reload())`; `pollEvery` stays **only** for the `practical` block (not engine data, out of scope) — document it in the code.

- [ ] Failing tests: service `summaryReadsTheEngineAggregateWithEnrolledCount`, `approvalRateUsesPassedOverDecided`; component `ready_namesTheEngineAsTheSource`; submissions page `challengesViewComesFromTheSummary`, `reloadsTheSummaryOnInvalidation`; dashboard `gradesReloadOnInvalidationAndPracticalStillPolls`.
- [ ] Implement. Run the touched folders → PASS. Commit `feat(courses): read grade summaries from the engine aggregate`.

### Task 3: Heatmap first page (T6) and grades tab push

**Files:** `F/courses/ui/cohort-grades-heatmap/*` (+spec), `F/courses/data-access/cohort-grades-summary.service.ts`, `F/courses/pages/cohort-grades-page/cohort-grades-page.component.ts` (:537-549).

**Interfaces:**

- Heatmap inputs: `rows` = first page only, new `total = input.required<number>()`; `cut = total() > rows().length`. Data: `CohortGradesService.loadGradebookPage({ cohortId, page: 0, size: HEATMAP_PAGE_SIZE })` (`GradebookPage.pagination.totalElements` → `total`).
- Grades tab: replace `keepFresh = pollEvery(…)` with `watch('course-attempts', () => ({ courseId }), () => { backgroundRead.set(true); clearGradebookCache(); gradebookPage.reload(); if (selectedStudentId()) breakdown.reload(); })`.
- Delete `loadGradebook`/`gradebook`/`wholeCohortMatrix`/`students()` from `CohortGradesService` if `rg -n "\.gradebook\(|loadGradebook" src/app` shows no caller left.

- [ ] Failing tests: heatmap `rows_aboveThePageSize_areCutAndTheCutIsStated` adapted to `total`, `heatmapReadsOnlyTheFirstPage`; grades page `reloadsTheSamePageOnInvalidation` (clears the cache first).
- [ ] Implement. Run touched folders → PASS. Commit `feat(courses): read only the first heatmap page and push the grades tab`.

### Task 4: Submission tracking — practical (T1)

**Files:** `F/challenges/data-access/submission-tracking.service.ts` (+spec), `submission-tracking.models.ts` (+spec), `F/challenges/pages/submission-tracking-page/*` (+spec, README).

**Interfaces:**

- Row = one student: `TrackingRow = { id: studentId; studentId; name; studentNumber; enrolled; attempt: TrackingAttempt | null; attemptCount: number }`.
- Two sources, chosen by the view state:
  - **Roster view** (default, sort by name, includes not started): participants page (`role=STUDENT&status=VALIDATED&search&sort=NAME&page&size`) → `latest-attempts?student_ids=<page ids>` (size = ids) → rows; students without an entry → `attempt: null`.
  - **Attempts view** (sort by status/score, or `hideNotStarted` in T2): `latest-attempts?status&sort&page&size` → names via `MiniProfileService.names(ids)`.
- Summary cards: `attempts/summary` + participants `totalElements` → `notStarted = max(0, enrolled − students_with_attempts)`, `total = enrolled`. `trackingSummary`/`trackingRows` client logic is deleted (moved to the engine).
- History: `GenericTableRowDetail` (kit row detail, decided as the most viable kit option): on expand, `GET …/challenges/{challenge}/attempts?student_ids=<id>` (existing endpoint + Plan 04 filter) loaded lazily and cached per student until the next invalidation; detail lists every attempt with state, started, score and its own annul action when `canAnnulAttempt`.
- Row actions act on the latest attempt (`row.attempt`); older attempts are annulled from the detail.
- Variant column / pool, integrity board: unchanged logic, keyed by attempt id (latest attempt of each row).
- Push: `watch('course-attempts', () => ({ courseId: cohortId, challengeId }), () => reload())` (also clears the history cache); remove `pollEvery`, `refreshQuietly`, `refreshAttempts`, `dropRefresh`.
- Delete `paginateAll` and `fetchAllCourseAttempts` if no caller remains (`rg`).

- [ ] Failing tests: service `rosterViewJoinsParticipantsWithLatestAttempts`, `attemptsViewPagesOnTheEngineAndNamesThePage`, `summaryCombinesEngineCountsWithEnrolledTotal`; page `showsOneRowPerStudentWithAttemptCount`, `historyLoadsOnExpandAndCanAnnulAnOlderAttempt`, `sortByStatusSwitchesToTheAttemptsView`, `reloadsTheSamePageOnInvalidation`, `noPollingTimerIsRegistered`. Adapt the existing row/annul/evidence/variant tests to per-student rows (same intent).
- [ ] Implement. Run `--include=src/app/features/challenges/data-access --include=src/app/features/challenges/pages/submission-tracking-page` → PASS. Commit `feat(challenges): page submission tracking by student`.

### Task 5: Submission tracking — theoretical (T2)

**Files:** `F/challenges/theoretical-challenges/pages/submission-tracking-page/*` (+spec).

**Interfaces:**

- Inherits Task 4. `hideNotStarted` switches to the attempts view (no client filter). `tableRows` override removed.
- Selection: `batchPicked` keyed by student id across pages; `selectTableRows` maps row id = student id; `pickGroup(groupId)` uses the full roster (`cohortGroups.listAllStudents`), not `rows()`; `openBatch()` targets `batchPicked()` resolved against the roster.
- `progressByStudent`, `accountNames` work per row (one per student).
- The inherited 10 s poll is gone (Task 4). The 5 s `refreshCorrections` poll stays (data from `tpi-theoretical-challenge`, out of scope; it only runs while corrections are in progress).

- [ ] Failing tests: `groupPickIncludesStudentsOnOtherPages`, `batchTargetsPickedStudentsFromOtherPages`, `hideNotStartedUsesTheAttemptsView`; remove the obsolete "un alumno con dos intentos" selection test; adapt the rest to per-student rows.
- [ ] Implement. Run `--include=src/app/features/challenges/theoretical-challenges/pages/submission-tracking-page` → PASS. Commit `feat(challenges): page theoretical tracking by student`.

### Task 6: Wrap-up

- [ ] `rg -n "pollEvery\(" src/app/features/challenges/pages/submission-tracking-page src/app/features/challenges/theoretical-challenges/pages/submission-tracking-page src/app/features/courses/pages/cohort-submissions-page src/app/features/courses/pages/cohort-dashboard-page src/app/features/courses/pages/cohort-grades-page` → only the two documented exceptions (dashboard `practical`, theoretical `refreshCorrections`).
- [ ] Targeted specs for every touched folder + `src/app/core/realtime` + `src/app/core/i18n` (dictionaries).
- [ ] `npm run verify` runs on pre-push.
- [ ] Fresh-context review; push; **one** draft PR to `develop` (why / how / tests / "deploy after tpi-engine-challenge pagination PR and tpi-notifications #462").
