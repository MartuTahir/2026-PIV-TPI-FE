# Engine tables push — Plan 04: tpi-engine-challenge server pagination support

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the FE staff tables everything they need to stop downloading whole cohorts: filters and sorts on the pending-grading queue, a per-student "latest attempt" page for submission tracking, a tracking summary, and the per-challenge counts the grades summary is missing.

**Architecture:** All changes are additive (new optional params, new fields, one new route family) so the current FE keeps working until Plan 05 ships. "Latest attempt per student" is computed in Java by one `LatestAttemptSelector` that reproduces the FE rule exactly, shared by the tracking page endpoint and the tracking summary; the input is bounded (attempts of one challenge in one cohort), so no window functions or DB-specific SQL are introduced (H2 in unit tests, Postgres in prod).

**Tech Stack:** Java 21, Spring Boot, Spring Data JPA (JPQL), springdoc, JUnit 5 + Mockito, H2 repository tests, MockMvc web tests.

**Spec:** `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md` (FE repo), section 2.

## Global Constraints

- Repo `C:\Users\nutel\Desktop\Universidad\Progra-IV\TPI\tpi-engine-challenge`; `P4/` = `src/main/java/ar/edu/utn/frc/tup/p4/`, `T/` = `src/test/java/ar/edu/utn/frc/tup/p4/`.
- Branch from `develop` **after PR #594 is merged or on top of it**: `feature/engine-tables-server-pagination`. Conventional commits, no AI attribution.
- Every new param is an extra JPQL predicate or an in-memory filter **after** the existing `organizationId`/`courseId` predicates and `accessPolicy.validateCourseAccess(...)`. Never replace them.
- Reuse existing permissions: tracking routes `engine-challenge.course-attempt.read`; queue `engine-challenge.attempt-queue.read`; grades `engine-challenge.grade-roster.read`. No new permission keys.
- ID-list params: `List<UUID>`, `@Size(max = 100)`, deduplicated, nulls dropped. Empty list = "no filter".
- Unknown `sort` values → 400 through `ValidationException.notAllowed(...)` like `CourseAttemptOrder.fromWire`.
- Responses keep the existing shapes: bare JSON array + `X-Total-Count` for attempt lists (`ProgressController.paged`), records with snake_case JSON for the rest.
- New routes: `@Operation(operationId, summary)` in Spanish like the neighbours, `@Parameter` per param; add them to `src/test/resources/routes.txt`; regenerate `docs/api_doc/swagger.json` by running `SpringDocConfigTest` and commit it alone as `docs(api): regenerate swagger for tracking and queue filters`.
- Quality: `./mvnw -B -Pci-early-quality test -Dtest=<touched classes>` (the orchestrator runs it on Linux / Java 21 via Docker).

## The FE rules this plan must reproduce (source of truth)

**Latest attempt per student** (FE `challenges/data-access/submission-tracking.models.ts:259-310`, `newer(row, previous)`):

1. both `attemptNumber` non-null and different → higher number wins;
2. else if exactly one is "preparing" (`status == PROVISIONING && startedAt == null`) → the preparing one wins;
3. else the larger `startedAt ?? submittedAt ?? completedAt` wins (null = oldest); final tie-break: larger attempt id.

**Tracking buckets** (by the latest attempt's status): `PROVISIONING`, `STARTED` → `solving`; `SUBMITTED`, `EVALUATING`, `PENDING_MANUAL` → `pending`; `COMPLETED`, `FAILED` → `finished`. `notStarted` is computed by the FE as `validated enrolled − students with attempts` (the engine has no roster).

**Grades per challenge** (FE `cohort-grades.view.ts:149-216`): `passed` (verdict PASSED or status COMPLETED), `failed` (verdict FAILED or status FAILED), `pendingCorrection`; FE approval rate = `passed / (passed + failed) * 100`.

## Review Focus

1. **Cross-tenant ids:** `student_ids`/`challenge_ids` from another course or organization return nothing (the org/course predicates stay). Tests `ignoresIdsOutsideTheCourse` in T1 and T2.
2. **`match=any` with only one list given** behaves as that single filter, not as "everything". T1 `matchAnyWithOnlyStudentIdsFiltersByStudents`.
3. **Null attempt numbers** (recovery attempts) pick the latest by the timestamp rule, and a preparing attempt beats a finished one with equal number info. T2 `LatestAttemptSelectorTest` cases.
4. **Students with only soft-deleted attempts** are not "with attempts". T2/T3 repository-level test.
5. **Existing callers unchanged:** queue without new params returns exactly what it returns today; grades summary without `enrolled_count` keeps today's numbers. Regression tests in T1 and T4.

---

### Task 1: Pending queue filters and sort (`GET …/courses/{courseId}/attempts`)

**Files:** `P4/progress/controller/ProgressController.java:242-284`, `P4/progress/service/CourseAttemptQueries.java:119-157`, `P4/progress/model/CourseAttemptOrder.java`, `P4/shared/persistence/repository/AttemptRepository.java` (~:210-229), tests `T/progress/CourseProgressWebTest.java` (pattern `:167-181`), `T/progress/service/CourseAttemptQueriesTest.java`, `T/progress/controller/ProgressControllerTest.java` (direct calls `:214`, `:232`, `:290` need the new args), `T/shared/persistence/repository/AttemptRepositoryTest.java` (pattern `:562-630`).

**Interfaces:**

- Controller adds `@RequestParam(value="challenge_ids", required=false) @Size(max=100) List<UUID> challengeIds`, `@RequestParam(value="student_ids", required=false) @Size(max=100) List<UUID> studentIds`, `@RequestParam(value="match", required=false) String match` (`all` default | `any`; unknown → 400).
- `CourseAttemptOrder` gains `SUBMITTED_AT_DESC("submitted_at_desc")`; message/list updated.
- Service: `getCourseAttempts(requesterId, roles, org, courseId, statuses, CourseAttemptOrder order, CourseAttemptFilter filter, Pageable page)` with `record CourseAttemptFilter(Set<UUID> challengeIds, Set<UUID> studentIds, boolean matchAny)` in `P4/progress/model/`.
- Repository: one new query `findTeacherReviewQueue(org, courseId, statuses, hasChallenges, challengeIds, hasStudents, studentIds, matchAny, Pageable)` without ORDER BY; ordering comes from the `Pageable` `Sort`: default `startedAt DESC, id DESC`; `submitted_at_asc` → `submittedAt ASC NULLS LAST, id ASC`; `submitted_at_desc` → `submittedAt DESC NULLS LAST, id DESC`. Pass a placeholder single-element list when a set is empty so `IN` is never empty; the `has*` flags decide.
  Predicate: `matchAny ? ((hasStudents AND studentId IN :s) OR (hasChallenges AND challengeId IN :c) OR (NOT hasStudents AND NOT hasChallenges)) : ((NOT hasStudents OR studentId IN :s) AND (NOT hasChallenges OR challengeId IN :c))`.
- [ ] Failing tests: repository `queueFiltersByChallengeIds`, `queueFiltersByStudentIds`, `queueMatchAnyIsAnOr`, `matchAnyWithOnlyStudentIdsFiltersByStudents`, `queueOrdersBySubmittedAtDescNullsLast`, `ignoresIdsOutsideTheCourse`; web `rejectsUnknownMatch`, `rejectsMoreThan100StudentIds`, `acceptsSubmittedAtDesc`, `queueWithoutNewParamsIsUnchanged` (same call args as today).
- [ ] Implement; keep `findTeacherReviewAttemptsInDeliveryOrder` only if still used elsewhere (otherwise delete it with its tests).
- [ ] Run touched classes → PASS. Commit `feat(progress): filter and sort the pending grading queue`.

### Task 2: Latest attempt per student page

**Files:** create `P4/progress/model/LatestAttemptSelector.java`, `P4/shared/api/attempts/StudentLatestAttemptResponse.java`, `P4/progress/model/StudentLatestAttemptOrder.java`; modify `ProgressController`, `CourseAttemptQueries`, `AttemptRepository`; tests `T/progress/model/LatestAttemptSelectorTest.java`, `CourseAttemptQueriesTest`, `CourseProgressWebTest`, `AttemptRepositoryTest`.

**Interfaces:**

- Route: `GET ${private-path}/courses/{courseId}/challenges/{challengeId}/students/latest-attempts`, `operationId = "listStudentLatestAttempts"`, permission `engine-challenge.course-attempt.read`.
- Params: `student_ids` (`@Size(max=100)`, optional), `status` (`List<AttemptStatus>`, filters by the **latest** attempt's status), `sort` (`started_at_desc` default | `status` | `score_desc` | `score_asc`), `page` (`@Min(0)`, default 0), `size` (`@Min(1) @Max(100)`, default 20).
- Response: `List<StudentLatestAttemptResponse>` + `X-Total-Count` (number of students after filters). `record StudentLatestAttemptResponse(@JsonProperty("student_id") UUID studentId, @JsonProperty("attempt_count") int attemptCount, @JsonProperty("latest_attempt") CourseAttemptResponse latestAttempt)`.
- `final class LatestAttemptSelector` with `static Comparator<AttemptEntity> NEWEST_FIRST` and `static Map<UUID, List<AttemptEntity>> byStudent(...)`/`static AttemptEntity latest(List<AttemptEntity>)` implementing the FE rule above.
- Data: one repository query `findChallengeAttemptsForStudents(org, courseId, challengeId, hasStudents, studentIds)` (non-deleted, any status, no paging; bounded by one challenge × one cohort). Group in Java, pick latest, filter by `status`, sort (`status` order: solving → pending → COMPLETED → FAILED, then name-independent tie-break by student id; score from `AttemptResultEntity` loaded with the existing `findByAttemptIdIn`, nulls last), page in memory, map with the existing `toCourseAttemptResponse`.
- [ ] Failing tests: selector `higherAttemptNumberWins`, `preparingBeatsWhenNumbersCannotTell`, `latestTimestampWinsWhenNumbersAreNull`, `idBreaksFullTies`; queries `returnsOneRowPerStudentWithAttemptCount`, `filtersByLatestStatus`, `sortsByScoreWithNullsLast`, `pagesInMemoryAndReportsTotalStudents`, `ignoresIdsOutsideTheCourse`, `softDeletedAttemptsDoNotCount`; web `listStudentLatestAttemptsReturnsTotalHeader`, `rejectsUnknownSort`, `studentIsForbidden`.
- [ ] Implement; add route to `routes.txt`.
- [ ] Run touched classes + `RouteInventoryTest`, `PermissionCatalogueTest` → PASS. Commit `feat(progress): page submission tracking by student latest attempt`.

### Task 3: Tracking summary

**Files:** `ProgressController`, `CourseAttemptQueries`, create `P4/shared/api/attempts/ChallengeTrackingSummaryResponse.java`; tests as Task 2.

**Interfaces:**

- Route: `GET ${private-path}/courses/{courseId}/challenges/{challengeId}/attempts/summary`, `operationId = "getChallengeTrackingSummary"`, permission `engine-challenge.course-attempt.read`.
- `record ChallengeTrackingSummaryResponse(@JsonProperty("students_with_attempts") int studentsWithAttempts, int solving, int pending, int finished)` (JSON names snake_case).
- Reuses `findChallengeAttemptsForStudents(..., hasStudents=false, …)` + `LatestAttemptSelector`; buckets per the FE table above.
- [ ] Failing tests: `bucketsStudentsByLatestAttempt` (one student per bucket, one student with two attempts counted once by its latest), `emptyChallengeReturnsZeros`, web `trackingSummaryShape`, `studentIsForbidden`.
- [ ] Implement; add route to `routes.txt`. Run → PASS. Commit `feat(progress): add challenge tracking summary`.

### Task 4: Grades summary per-challenge counts and enrolled denominator

**Files:** `P4/progress/controller/CourseGradeController.java:147-166`, `P4/progress/service/CourseGradeQueries.java:169-226`, `P4/progress/model/CourseGradeSummary.java` (`calculateStudents` :127-154, `calculateChallenge` :228-271), `P4/shared/api/progress/CourseGradeSummaryChallengeResponse.java`, `CourseGradeSummaryStudentsResponse.java` (unchanged shape); tests `T/progress/CourseGradeWebTest.java` (`:111-160`), `T/progress/service/CourseGradeQueriesTest.java`, `CourseGradeScenariosTest`.

**Interfaces:**

- New optional param `enrolled_count` (`@Min(0)`). When present and `student_ids` is absent: `students.total = max(enrolled_count, studentsWithAttempts)` and `students.not_started += total − studentsWithAttempts`. Absent → today's numbers.
- `CourseGradeSummaryChallengeResponse` gains `passed`, `failed`, `submitted` (int, students per challenge, using the FE cell rules above; `submitted = passed + failed + pending_correction`). Existing fields keep their meaning (`approval_rate_pct` unchanged; the FE derives its own rate from `passed`/`failed`).
- Explicit `student_ids` lists larger than one roster block are processed in blocks of 200 (`rosterBlocks`) instead of one `IN`; the `@Size(max = 200)` on `student_ids` of the summary route is raised to `@Size(max = 2000)`.
- [ ] Failing tests: `perChallengeCountsMatchCellRules`, `enrolledCountAddsNotStartedStudents`, `withoutEnrolledCountNumbersAreUnchanged`, `explicitStudentIdsAreProcessedInBlocks`, web `summaryExposesPerChallengeCounts`.
- [ ] Implement. Run touched classes → PASS. Commit `feat(progress): expose per-challenge counts in the grades summary`.

### Task 5: Docs, swagger and wrap-up

- [ ] Regenerate `docs/api_doc/swagger.json` (run `SpringDocConfigTest`), commit alone.
- [ ] Targeted suite: every touched test class + `RouteInventoryTest`, `PermissionCatalogueTest`, `SpringDocConfigTest` on Linux / Java 21; then the full `mvn -B -Pci-early-quality verify` with Testcontainers once.
- [ ] Fresh-context review; push; draft PR to `develop` (why / how / tests / "additive: current FE unaffected; deploy before the FE tables PR").
