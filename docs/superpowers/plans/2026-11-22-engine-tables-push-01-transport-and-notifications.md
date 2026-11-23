# Engine tables push — Plan 01: transport check + tpi-notifications

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> **Execution in this project:** each task is delegated to the AGY agent CLI through Orca, in a terminal opened on the target repo. The orchestrator reviews the diff and re-runs the task's targeted tests before the next task starts.

**Goal:** Prove the SSE stream survives the gateway, then make `tpi-notifications` turn attempt events from `challenges.events` into a `RESOURCE_CHANGED` SSE event for the cohort's professors.

**Architecture:** A new Kafka listener with its own consumer group reads `challenges.events`, keeps only attempt-related types, checks the cohort belongs to the event's organization, resolves the cohort's active non-student members from `course_membership_projection`, and dispatches a data-less `RESOURCE_CHANGED` event through the existing stream path (local SSE + WebSocket + Redis fanout). No persistence, no bell.

**Tech Stack:** Java 21, Spring Boot, Spring Kafka (manual ack), JUnit 5 + Mockito, Maven wrapper.

**Spec:** `docs/superpowers/specs/2026-11-22-engine-tables-push-pagination-design.md` (FE repo). Sections 3 and 6.

## Global Constraints

- Repos: `C:\Users\nutel\Desktop\Universidad\Progra-IV\TPI\tpi-api-gateway` (Task 0 only), `C:\Users\nutel\Desktop\Universidad\Progra-IV\TPI\tpi-notifications` (Tasks 1-3).
- Notifications main code root: `notificaciones/src/main/java/com/utn/socialnotifications/` (below: `J/`). Tests: `notificaciones/src/test/java/com/utn/socialnotifications/` (below: `T/`).
- Work on a new branch from `develop`: `feature/engine-tables-resource-changed`. Never commit on `develop`. Conventional commits, no AI attribution lines.
- Code, comments, identifiers in English. `docs/contratos-kafka.md` is in Spanish: keep it Spanish.
- SSE event name: `RESOURCE_CHANGED`. Data payload, exact keys (snake_case, written literally in a `Map`):
  `{"resource": "course-attempts", "scope": {"course_id": "<uuid>", "challenge_id": "<uuid>"}}` — `challenge_id` omitted when the event has none.
- Handled event types, exact set: `ATTEMPT_STATUS_CHANGED`, `CHALLENGE_COMPLETED`, `CHALLENGE_ABORTED`, `ATTEMPT_EXPIRED`, `CHALLENGE_REVERSED`, `CHALLENGE_RESULT_RECTIFIED`.
- Engine payload fields read: `id_course` (cohort id), `challenge_id`. Envelope field: `organization_id`, `event_type`.
- Recipients: `CourseMembershipProjectionRepository.findByCourseIdAndActiveTrue(courseId)` filtered to `role != ParticipantRole.STUDENT`. No admins (out of scope by decision).
- Listener is fire-and-forget: always `acknowledgment.acknowledge()`, never throw, no processed-event guard.
- New consumer group property: `app.kafka.consumer.system.invalidation-group: ${KAFKA_SYSTEM_INVALIDATION_CONSUMER_GROUP:tpi-notifications-invalidation-challenges}`.

## Review Focus

1. **Gateway cuts the stream every ~25 s** → the FE would reconnect and "reload on reconnect" would become polling again. Task 0 proves or disproves it before anything else.
2. **Event for a cohort of another organization** (forged or misrouted envelope) → nobody in the wrong org receives it. Task 2, test `dropsEventWhenCourseBelongsToAnotherOrganization`.
3. **Malformed JSON / missing `organization_id` / missing `id_course`** → acked, no exception, no retry loop, no DLT. Task 2, tests `acksMalformedPayloadWithoutDispatch`, `acksWhenOrganizationMissing`, `acksWhenCourseIdMissing`.
4. **Students must never receive the event** even though they are active members. Task 2, `dispatchesOnlyToActiveNonStudentMembers`.
5. **Existing `SystemEventsListener` starts WARNing once the engine emits `ATTEMPT_STATUS_CHANGED`** → Task 3 adds it to the known non-notifying set, test mirrors the existing `CHALLENGE_CORRECTED` case.

---

### Task 0: Prove the notification stream survives the gateway timeout (tpi-api-gateway, throwaway)

**Files:**

- Create (do NOT commit): `src/test/java/ar/edu/utn/frc/tup/p4/apigateway/integration/NotificationStreamTimeoutProbeIT.java`
- Read for patterns: `src/test/java/ar/edu/utn/frc/tup/p4/apigateway/integration/AssessmentSseIT.java`, `ResilienceIT.java`, `support/AbstractGatewayTest.java`; route building in `src/main/java/ar/edu/utn/frc/tup/p4/apigateway/config/AllowlistRouteLocator.java:193-207` (generic route = CircuitBreaker + TimeLimiter).

- [ ] **Step 1: Write the probe test** `streamOutlivesGatewayTimeLimiter`: mock upstream for service `notifications` answers `GET /api/notifications/stream` with `Content-Type: text/event-stream` and writes `:keepalive\n\n` every 1 s for 12 s. Configure the gateway TimeLimiter (the property behind `GATEWAY_TIMEOUT`) to `3s` for the test. Through the gateway with a valid user token (use `TokenFactory`), read the stream with `WebTestClient`/`WebClient` and assert at least 8 keepalive frames arrive and the stream was not terminated before 9 s.
- [ ] **Step 2: Run** `./mvnw -Dtest=none -Dsurefire.failIfNoSpecifiedTests=false -Dit.test=NotificationStreamTimeoutProbeIT verify`
- [ ] **Step 3: Report** PASS or FAIL with the exact output tail (and, if FAIL, at which second the stream ended and which filter cut it). Delete the probe file afterwards (`git status` must be clean). No commit.

**Result (2026-11-22): PASS.** TimeLimiter forced to `PT3S`; 12/12 keepalive frames received over 12.6 s, status 200, breaker CLOSED, no client/upstream error. Probe deleted, repo clean. No gateway change needed.

**Gate:** if FAIL, stop. The orchestrator writes a gateway-fix plan (dedicated stream route without TimeLimiter, like the WS route at `AllowlistRouteLocator.java:237-251`) before Task 1.

---

### Task 1: Shared stream dispatch + `RESOURCE_CHANGED` type

**Files:**

- Modify: `J/notifications/stream/NotificationStreamEventType.java` (add `RESOURCE_CHANGED` after `ALL_NOTIFICATIONS_READ`, with Javadoc "Data behind a staff table changed; clients reload it.")
- Create: `J/notifications/stream/NotificationStreamDispatcher.java`
- Modify: `J/notifications/stream/NotificationStreamListener.java:45-53` (delegate to the dispatcher)
- Test: `T/notifications/stream/NotificationStreamDispatcherTest.java` (new), `T/notifications/stream/NotificationStreamListenerTest.java` (existing, must stay green)

**Interfaces:**

- Produces: `@Component public class NotificationStreamDispatcher` with constructor `(NotificationStreamRegistry, NotificationWebSocketPublisher, RedisNotificationFanout)` and `public void dispatch(UUID organizationId, UUID userId, NotificationStreamEvent event)`.

- [ ] **Step 1: Failing test** `NotificationStreamDispatcherTest.dispatchSendsLocallyToWebSocketAndToOtherNodes`: with mocks, `dispatch(org, user, event)` → `verify(registry).sendEvent(org, user, event)`, `verify(webSocket).send(user, event)`, `verify(fanout).publish(org, user, event)`, in that order (`InOrder`).
- [ ] **Step 2: Run** `./mvnw -pl notificaciones test -Dtest=NotificationStreamDispatcherTest` → FAIL (class missing).
- [ ] **Step 3: Implement** the dispatcher (the three calls, same order as `onCommitted` today). Change `NotificationStreamListener` to take the dispatcher in its constructor and call `dispatcher.dispatch(...)` after the `shownInBell` guard. Add the enum value.
- [ ] **Step 4: Run** `./mvnw -pl notificaciones test -Dtest='NotificationStreamDispatcherTest,NotificationStreamListenerTest,NotificationStreamRegistryTest,RedisNotificationFanoutTest'` → all PASS (update `NotificationStreamListenerTest` construction only, not its assertions' intent).
- [ ] **Step 5: Commit** `refactor(stream): extract stream dispatch and add RESOURCE_CHANGED type`

---

### Task 2: `CourseAttemptsInvalidationListener`

**Files:**

- Create: `J/notifications/invalidation/CourseAttemptsInvalidationListener.java`
- Modify: `notificaciones/src/main/resources/application.yml` (add `invalidation-group` under `app.kafka.consumer.system`, next to `challenges-group` at ~line 69)
- Test: `T/notifications/invalidation/CourseAttemptsInvalidationListenerTest.java` (pattern: `T/bienestar/listener/WellbeingChallengesListenerTest.java` — plain Mockito, JSON string in, `mock(Acknowledgment.class)`)

**Interfaces:**

- Consumes: `NotificationStreamDispatcher.dispatch(UUID, UUID, NotificationStreamEvent)` (Task 1); `CourseProjectionRepository.findById(UUID)` → `CourseProjection.getOrganizationId()`; `CourseMembershipProjectionRepository.findByCourseIdAndActiveTrue(UUID)` → `getUserId()`, `getRole()`.
- Produces: `@Component @Profile("kafka") public class CourseAttemptsInvalidationListener`, constructor `(CourseProjectionRepository, CourseMembershipProjectionRepository, NotificationStreamDispatcher, ObjectMapper, Clock)`; `@KafkaListener(topics = "${app.kafka.topics.challenges-results}", groupId = "${app.kafka.consumer.system.invalidation-group:tpi-notifications-invalidation-challenges}") public void onChallengeEvent(String payload, Acknowledgment acknowledgment)`. If no `Clock` bean exists in the app, use `Instant.now()` and drop the `Clock` parameter.

Event built: `new NotificationStreamEvent(NotificationStreamEventType.RESOURCE_CHANGED, now, 0L, null, data)` with `data` as in Global Constraints.

- [ ] **Step 1: Failing tests** (one envelope builder helper in the test producing the engine envelope: `event_id`, `event_type`, `event_version: 1`, `timestamp`, `producer: "tema-03-challenges-service"`, `organization_id`, `payload: {id_course, challenge_id, id_user, id_attempt}`):
  - `dispatchesOnlyToActiveNonStudentMembers` — members: professor P (PROFESSOR), student S (STUDENT); course org = envelope org → `dispatch(org, P, e)` once, never for S; `e.type() == RESOURCE_CHANGED`; `e.data()` equals `Map.of("resource","course-attempts","scope",Map.of("course_id",course.toString(),"challenge_id",challenge.toString()))`; ack once.
  - `handlesEveryAttemptEventType` — `@ParameterizedTest` over the 6 types → dispatch happens.
  - `ignoresUnrelatedEventTypes` — `CHALLENGE_PUBLISHED` → no repository calls, no dispatch, ack.
  - `dropsEventWhenCourseBelongsToAnotherOrganization` — no dispatch, ack.
  - `dropsEventWhenCourseIsUnknown` — `findById` empty → no dispatch, ack.
  - `omitsChallengeIdFromScopeWhenAbsent` — payload without `challenge_id` → scope is `Map.of("course_id", ...)` only.
  - `acksMalformedPayloadWithoutDispatch` — `"{not json"` → no exception, ack.
  - `acksWhenOrganizationMissing` and `acksWhenCourseIdMissing` — no dispatch, ack.
- [ ] **Step 2: Run** `./mvnw -pl notificaciones test -Dtest=CourseAttemptsInvalidationListenerTest` → FAIL (class missing).
- [ ] **Step 3: Implement.** Parse with `objectMapper.readTree`; read `event_type`, `organization_id`, `payload.id_course`, `payload.challenge_id` as text; invalid UUIDs count as missing. Wrap everything in try/catch, log at DEBUG with event id and reason, and ack in a `finally`. Add the yml key.
- [ ] **Step 4: Run** `./mvnw -pl notificaciones test -Dtest='CourseAttemptsInvalidationListenerTest,WellbeingChallengesListenerTest,SystemEventsListenerTest'` → all PASS.
- [ ] **Step 5: Commit** `feat(stream): push RESOURCE_CHANGED to cohort staff on attempt events`

---

### Task 3: Known non-notifying type + Kafka contract

**Files:**

- Modify: `J/notifications/service/NotificationService.java:58` → `Set.of("CHALLENGE_CORRECTED", "ATTEMPT_STATUS_CHANGED")`
- Modify: `docs/contratos-kafka.md` — new entry between the end of `CHALLENGE_COMPLETED` (~line 194) and the `---` (~line 196), same structure as `CHALLENGE_COMPLETED` (heading, one sentence, payload JSON block, "Campos obligatorios" bullet)
- Test: `T/notifications/service/NotificationServiceTest.java` (mirror the `CHALLENGE_CORRECTED` case at ~lines 200-228)

- [ ] **Step 1: Failing test** `attemptStatusChangedIsKnownNonNotifying` — same shape as the `CHALLENGE_CORRECTED` test with `"ATTEMPT_STATUS_CHANGED"`: acked, discarded as known non-notifying, no WARN "Ignoring unsupported notification event type".
- [ ] **Step 2: Run** `./mvnw -pl notificaciones test -Dtest=NotificationServiceTest` → new test FAILS.
- [ ] **Step 3: Implement** the set change. Write the contract entry (Spanish): heading `#### \`ATTEMPT_STATUS_CHANGED\``; sentence: emitted by Desafíos on every attempt status change that has no other event (inicio, entrega, entrega por tiempo, paso a `EVALUATING`/`PENDING_MANUAL`, vuelta a `SUBMITTED`); it is a refresh signal with no business effect, consumers that do not need it must ignore it; key = `id_user`. Payload JSON fields: `id_attempt`, `id_user`, `id_course`, `challenge_id`, `content_type`, `status`, `occurred_at`. "Campos obligatorios": all seven, with types (`UUID`for the four ids,`String`for`content_type`/`status`, ISO-8601 `String`for`occurred_at`).
- [ ] **Step 4: Run** `./mvnw -pl notificaciones test -Dtest='NotificationServiceTest,SystemEventsListenerTest'` → PASS.
- [ ] **Step 5: Commit** `feat(events): document ATTEMPT_STATUS_CHANGED and mark it non-notifying`

---

### Task 4: Repo wrap-up (orchestrator)

- [ ] Run the module suite without Docker-only ITs: `./mvnw -pl notificaciones test` and report the summary line (if Testcontainers ITs fail only for missing Docker, say so explicitly).
- [ ] Push branch, open a **draft** PR to `develop` whose body states: why (audit Tipo 2, engine tables push), how (listener + dispatcher + contract), tests run with results, and **redeploy note**: "Deploy before tpi-engine-challenge starts publishing `ATTEMPT_STATUS_CHANGED`. Safe on its own: with no new events it only reacts to existing attempt events and sends an SSE event the current FE ignores."
- [ ] Ask the user for review before Plan 02 (engine event).
