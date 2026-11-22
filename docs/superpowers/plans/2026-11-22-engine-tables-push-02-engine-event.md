# Engine tables push — Plan 02: tpi-engine-challenge `ATTEMPT_STATUS_CHANGED`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Execution in this project:** each task is delegated to the AGY agent CLI through Orca, in a terminal opened on the target repo. The orchestrator reviews the diff and re-runs the task's targeted tests before the next task starts.

**Goal:** The engine publishes `ATTEMPT_STATUS_CHANGED` on `challenges.events` (through its outbox, in the same transaction) wherever an attempt's status or result changes and no event is published today, so `tpi-notifications` (PR #462) can push `RESOURCE_CHANGED` to the cohort's staff.

**Architecture:** One new assembler method + one new `AttemptClosureOutbox` method write a plain outbox row with its own aggregate type `AttemptStatus` (outside the `V9` unique index). Each transition service calls that method right where it changes the attempt. There is no central choke point (`AttemptEntity` is Lombok `@Data`; status is set in ~15 places), so emission is per call site, each covered by a test.

**Tech Stack:** Java 21, Spring Boot, Jackson 3 (`tools.jackson`) with `com.fasterxml.jackson.annotation` annotations, JUnit 5 + Mockito, H2 for unit tests, Maven wrapper.

**Spec:** `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md` (FE repo), section 1.

## Global Constraints

- Repo: `C:\Users\nutel\Desktop\Universidad\Progra-IV\TPI\tpi-engine-challenge`. Main root `src/main/java/ar/edu/utn/frc/tup/p4/` (below `P4/`), tests `src/test/java/ar/edu/utn/frc/tup/p4/` (below `T/`).
- Branch from `develop`: `feature/engine-tables-attempt-status-event` (naming rule: `^(feature|fix|refactor)/...`). Never commit on `develop`. Conventional commits, no AI attribution lines.
- Event type constant: `ATTEMPT_STATUS_CHANGED`. Outbox aggregate type: `"AttemptStatus"` (constant `AGGREGATE_TYPE_ATTEMPT_STATUS`), saved with plain `save` (never `insertClosureIfAbsent`).
- Envelope: `new Event<>(UUID.randomUUID(), ChallengeEventTypes.ATTEMPT_STATUS_CHANGED, occurredAt, attempt.getOrganizationId(), payload)` (version 1, producer `tema-03-challenges-service` come from the convenience constructor).
- Outbox row: `aggregateId = attempt.getId()`, `organizationId = attempt.getOrganizationId()`, `messageKey = studentId.toString()` (null if no student), `createdBy = studentId` or `SYSTEM_USER_ID`, `status = PENDING`, `attemptCount = 0`, `publishAt = null`, `createdAt = LocalDateTime.now(clock)`.
- Payload JSON keys, exact order: `id_attempt`, `id_user`, `id_course`, `challenge_id`, `content_type`, `status`, `occurred_at`. `id_course = attempt.getCourseCohortId()`, `content_type = challengeType.name()` (null if unknown), `status = attempt.getStatus().name()` **after** the change, `occurred_at = Instant.now(clock)`.
- Emit in the same transaction as the change, after the attempt fields are set. Never emit when the method returns early without changing anything.
- Every new class/field/method carries Javadoc (checkstyle/PMD rules in `.code_quality/`; existing outbox/payload classes use `@SuppressWarnings("PMD.CommentSize")`).
- Quality + tests command shape (runs checkstyle and PMD before tests): `./mvnw -B -Pci-early-quality test -Dtest=<Classes>` (`mvnw.cmd` on Windows). If PMD crashes locally with `StackOverflowError`, report it and run the tests without `-Pci-early-quality`; the orchestrator re-runs PMD on Linux.

## Emission sites (exhaustive for this plan)

| #   | Site                                                                                                            | Change                                        | Challenge type source                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| S1  | `P4/attempts/service/AttemptOpeningTransactions.java` `start(...)` ~:655-666                                    | → `STARTED`                                   | `type` parameter                                                                                                    |
| S2  | `P4/attempts/service/AttemptFactTransitions.java` `applyFinalization(...)` ~:131-175                            | `STARTED` → `SUBMITTED`                       | `type` parameter                                                                                                    |
| S3  | `P4/attempts/service/AttemptTimeoutTransitions.java` `autoSubmit(...)` ~:97-118                                 | → `SUBMITTED` (late)                          | existing `theoretical` boolean → `THEORETICAL` else `PRACTICAL`; only when `closures != null` (same guard as today) |
| S4  | `P4/attempts/service/AttemptCompletionService.java` `process(...)` :294-301                                     | → `PENDING_MANUAL` (result written)           | `challenge.getType()`                                                                                               |
| S5  | `AttemptCompletionService.deferWhileAiPending(...)` :357-362                                                    | stays `SUBMITTED`, result written, AI pending | `challenge.getType()`                                                                                               |
| S6  | `AttemptCompletionService.recordPartialResultForClosedAttempt(...)` :214-220                                    | stays `FAILED`, partial result written        | `challenges.findById(attempt.getChallengeId()).map(ChallengeEntity::getType).orElse(null)`                          |
| S7  | `P4/attempts/service/ManualGradingService.java` `grade(...)` ~:175 (branch that leaves the attempt `SUBMITTED`) | result written, back to `SUBMITTED`           | `challenge.getType()`                                                                                               |

Not emitted (already covered by existing events): transitions to `COMPLETED` (`CHALLENGE_COMPLETED`), `FAILED` by abort/annul/late rejection (`CHALLENGE_ABORTED`), reversal (`CHALLENGE_REVERSED`), rectification (`CHALLENGE_RESULT_RECTIFIED`). `EVALUATING` is never set anywhere in the engine: nothing to hook.

## Review Focus

1. **Same attempt, two outbox rows in one transaction** (e.g. S7 then a completion in the same call) → both rows written; the `V9` closure index must not swallow either. Task 1 test `statusChangeRowDoesNotUseClosureIndex` + Task 2 S4/S7 tests asserting the closure path is unchanged.
2. **Early-return paths emit nothing** (duplicate callback, wrong status, not expired, result already exists, timeout not due). Each site test includes its no-op case with `verify(closures, never()).recordStatusChange(any(), any())`.
3. **Attempt without student** (system-created) → `messageKey` null, `createdBy = SYSTEM_USER_ID`. Task 1 test `recordStatusChangeWithoutStudentUsesSystemIdentity`.
4. **Envelope shape consumed by roadmap's strict parser** (version 1, producer, timestamp, SCREAMING_SNAKE type) → Task 1 test asserts the envelope fields from the serialized payload.
5. **Status written is the new one** (not the previous) → every site test asserts the `status` the outbox receives through the attempt state at call time.

---

### Task 1: Payload, event type, assembler and outbox writer

**Files:**

- Create: `P4/shared/events/AttemptStatusChangedPayload.java` (style of `AttemptExpiredPayload`: record, `@JsonInclude(ALWAYS)`, `@JsonPropertyOrder`, `@JsonProperty` snake_case, `@SuppressWarnings("PMD.CommentSize")`, Javadoc `@param` per component)
- Modify: `P4/shared/events/ChallengeEventTypes.java` (constant `ATTEMPT_STATUS_CHANGED` with Javadoc "Refresh signal: an attempt changed status or result without a business event. No business effect.")
- Modify: `P4/attempts/events/AttemptClosureEventAssembler.java` (new `statusChanged`)
- Modify: `P4/outbox/AttemptClosureOutbox.java` (constant + new `recordStatusChange`)
- Test: `T/outbox/AttemptClosureOutboxTest.java` (pattern: `scheduleAttemptExpirationPersistsPendingTimeoutWithStudentIdentity` ~:297-335)

**Interfaces:**

- Produces:
  - `record AttemptStatusChangedPayload(UUID attemptId, UUID studentId, UUID courseId, UUID challengeId, String contentType, String status, Instant occurredAt)` with JSON names from Global Constraints.
  - `public Event<AttemptStatusChangedPayload> statusChanged(AttemptEntity attempt, ChallengeType challengeType)` in `AttemptClosureEventAssembler`.
  - `@Transactional public void recordStatusChange(AttemptEntity attempt, ChallengeType challengeType)` in `AttemptClosureOutbox`.

- [ ] **Step 1: Failing tests** in `AttemptClosureOutboxTest`:
  - `recordStatusChangePersistsPendingStatusRowWithStudentIdentity` — captor on `outboxEvents.save`: `aggregateType == "AttemptStatus"`, `aggregateId == attempt.getId()`, `messageKey == studentId.toString()`, `eventType == "ATTEMPT_STATUS_CHANGED"`, `status == PENDING`, `publishAt == null`, `createdBy == studentId`, `attemptCount == 0`; payload JSON contains `"event_type":"ATTEMPT_STATUS_CHANGED"`, `"event_version":1`, `"producer":"tema-03-challenges-service"`, `"organization_id":"<org>"`, and payload keys `id_attempt`, `id_user`, `id_course` (= cohort id), `challenge_id`, `"content_type":"PRACTICAL"`, `"status":"SUBMITTED"`, `occurred_at`.
  - `recordStatusChangeWithoutStudentUsesSystemIdentity` — `messageKey == null`, `createdBy == SYSTEM_USER_ID`.
  - `statusChangeRowDoesNotUseClosureIndex` — `verify(outboxEvents, never()).insertClosureIfAbsent(any())`.
- [ ] **Step 2: Run** `./mvnw -B -Pci-early-quality test -Dtest=AttemptClosureOutboxTest` → FAIL (symbols missing).
- [ ] **Step 3: Implement** payload, constant, `statusChanged` (mirror `expired`), `recordStatusChange` (mirror `scheduleAttemptExpiration` with the Global Constraints values; plain `saveToOutbox`).
- [ ] **Step 4: Run** `./mvnw -B -Pci-early-quality test -Dtest='AttemptClosureOutboxTest,AttemptClosureEventAssemblerTest'` (skip the second class if it does not exist) → PASS, 0 checkstyle/PMD violations.
- [ ] **Step 5: Commit** `feat(events): add ATTEMPT_STATUS_CHANGED outbox event`

---

### Task 2: Emit at S1-S7

**Files:**

- Modify: the 4 services in the Emission sites table.
- Test: `T/attempts/AttemptFactTransitionsTest.java`, `T/attempts/service/AttemptTimeoutTransitionsTest.java`, and the existing tests of `AttemptOpeningTransactions`, `AttemptCompletionService`, `ManualGradingService` (find them with `rg -l "class (AttemptOpeningTransactions|AttemptCompletionService|ManualGradingService)Test" src/test`). If a service has no unit test class, create one in the same package style as `AttemptFactTransitionsTest`.

**Interfaces:**

- Consumes: `AttemptClosureOutbox.recordStatusChange(AttemptEntity, ChallengeType)` (Task 1).
- `AttemptOpeningTransactions` does not hold an `AttemptClosureOutbox` today (its `closures` field is `AttemptExceptionalClosure`). Add a new field `statusEvents` of type `AttemptClosureOutbox`, injected the same way the class receives its other collaborators (see how `exceptionalClosure` is assigned ~:171). Do not rename existing fields.

- [ ] **Step 1: Failing tests**, one per site, plus the no-op case of each:
  - S1 `startRecordsStatusChange` / existing early-return path → `never()`.
  - S2 `applyFinalizationRecordsStatusChange` / already-finalized path → `never()`.
  - S3 `autoSubmitRecordsStatusChangeAsTheoretical`, `autoSubmitRecordsStatusChangeAsPractical`, `autoSubmitNotDueRecordsNothing`.
  - S4 `pendingManualRecordsStatusChange`; S5 `aiPendingDeferralRecordsStatusChange`; S4/S5 duplicate-callback path → `never()`; completed path still calls `saveCompletedClosure` and does **not** call `recordStatusChange`.
  - S6 `partialResultForExpiredAttemptRecordsStatusChange` / `partialResultSkippedWhenNotExpiredRecordsNothing`.
  - S7 `manualGradeLeavingSubmittedRecordsStatusChange` / grade that completes → `saveCompletedClosure` only.
  - Each positive test asserts `verify(closures).recordStatusChange(attemptWithExpectedStatus, expectedType)` (use an `ArgumentCaptor<AttemptEntity>` and assert `getStatus()` at call time if the attempt is mutated later).
- [ ] **Step 2: Run** the touched test classes → new tests FAIL.
- [ ] **Step 3: Implement** one call per site, placed after the attempt fields are set and before the method returns.
- [ ] **Step 4: Run** `./mvnw -B -Pci-early-quality test -Dtest='<all touched test classes>,AttemptClosureOutboxTest'` → PASS, 0 violations.
- [ ] **Step 5: Commit** `feat(attempts): publish ATTEMPT_STATUS_CHANGED where no event existed`

---

### Task 3: Contract docs

**Files:**

- Modify: `docs/contracts/eventos-bus.md` (new section next to `ATTEMPT_EXPIRED` ~:282, same structure)
- Modify: `docs/eventos-outbox-catalogo.md` (catalogue row in section 3 ~:57, payload spec in section 4 next to `ATTEMPT_EXPIRED` ~:136)
- Create only if `ATTEMPT_EXPIRED` already has its own JSON schema in `docs/contracts/`: an analogous `attempt-status-changed-schema.json`.

- [ ] **Step 1:** Write the entries in the docs' language (Spanish), matching the `tpi-notifications` contract entry: emitted per the Emission sites table, refresh signal with no business effect, consumers must ignore it if they do not need it, key `id_user`, aggregate type `AttemptStatus`, payload fields and types from Global Constraints. List S1-S7 in plain words.
- [ ] **Step 2: Commit** `docs(events): document ATTEMPT_STATUS_CHANGED`

---

### Task 4: Repo wrap-up (orchestrator)

- [ ] Full suite: `./mvnw -B test` (Windows) and PMD/checkstyle on Linux: `docker run --rm -v <repo>:/w -v tpi-m2:/root/.m2 -w /w maven:3.9-eclipse-temurin-21 mvn -B -DskipTests -Pci-early-quality process-test-classes`.
- [ ] Fresh-context review of `develop...HEAD`.
- [ ] Push, draft PR to `develop` with why / how / tests / redeploy note: "Deploy after tpi-notifications #462. Existing consumers of `challenges.events` ignore unknown types (verified: accounting, community, roadmap, theoretical, engine, notifications); backoffice records one `ingested_events` row per event as it does for every type."
- [ ] Ask the user for review before Plan 03 (FE core).
