# Engine tables: server pagination + SSE push invalidation

Source: `auditoria-tablas.md` (table audit), "Tipo 2" rows backed by `tpi-engine-challenge`.

## Intent

Six staff tables read attempt and grade data from the engine. Today they download whole cohorts in the browser and refresh with polling (5 s to 60 s). The audit's rule is: no refresh buttons, no F5, no polling. The back pushes a "this changed" signal and the front reloads only the affected table, keeping page, filters and sort.

This change covers only the engine-backed tables, plus the minimum shared push plumbing they need (which other teams will reuse later).

## Tables in scope

| #   | FE                                                                 | Engine endpoint                                                        | Today                                                           |
| --- | ------------------------------------------------------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| T1  | `challenges/pages/submission-tracking-page` (practical)            | `GET /courses/{c}/challenges/{ch}/attempts` (`ProgressController:206`) | drains all pages + whole roster, poll 10 s                      |
| T2  | `challenges/theoretical-challenges/pages/submission-tracking-page` | same (extends T1)                                                      | poll 10 s                                                       |
| T3  | `courses/pages/cohort-submissions-page` (pending grading)          | `GET /courses/{c}/attempts` (`ProgressController:265`)                 | `fetchAllCourseAttempts`, client search/sort, poll 30 s         |
| T4  | `courses/pages/cohort-submissions-page` (per challenge toggle)     | `POST /courses/{c}/grades/matrix` (`CourseGradeScopeController:143`)   | whole-cohort matrix, client aggregates, poll 30 s               |
| T5  | `courses/ui/cohort-grades-summary`                                 | same matrix                                                            | whole-cohort matrix, `summarizeGradebook` in browser, poll 60 s |
| T6  | `courses/ui/cohort-grades-heatmap`                                 | same matrix                                                            | whole matrix then `.slice(0, 10)`, poll 60 s                    |

## Goals

1. Every table above requests only what it shows (server page, or a server aggregate).
2. Every `pollEvery` driving these tables is removed and replaced by push.
3. A change made by any user (student starts/delivers, teacher grades, corrector finishes, annulment) is visible to staff watching the table within a few seconds, with no user action.
4. The push channel is generic (`resource` + `scope`) so other services can plug in later without redesign.

## Non-goals

- Other audit rows (types 1, 3-7) and their services.
- The theoretical manual-correction queue poll (`refreshCorrections`, 5 s, data from `tpi-theoretical-challenge`). It stays as is.
- Pushing to students. Only staff tables are in scope.
- Replacing the notification bell stream or chat STOMP.

## Anti-goals (fails even if it "works")

- A user receives invalidation events for courses they are not staff of (leaks activity).
- A table silently goes stale (missed event, dropped connection) with no recovery.
- A reload resets the user's page, filters or sort.
- A burst of deliveries (exam start) triggers one reload per event.

## Constraints

- Reuse the existing SSE stream `GET /api/notifications/stream`; no new socket, no new nginx location, no WS.
- Engine -> notifications goes through the existing outbox -> Kafka `challenges.events`. Expected latency ~2 s (outbox poll interval), up to ~12 s under an exam-start burst. Acceptable.
- No new Kafka topic: one domain topic per microservice is the platform convention.
- Engine has no student names. Name search/sort must come from `tpi-course` participants (`CourseCohortsApi:~853`, supports `page`, `size<=100`, `search`, `sort=NAME`, `status`, `group_id`).
- FE: Angular zoneless, signals, `httpResource`, kit `generic-table` (server mode via `[total]`, `page`, `manualSort`, `sortChange`), container/presentational, no `localStorage`.
- Existing pattern to copy for "course participants page + engine data for those ids": `courses/pages/cohort-grades-page` + `CohortGradesService.gradebookPage` (incl. `linkedSignal` keeping the previous page on screen during refetch).

## Approaches considered

- **A. Engine emits, notifications fans out to course staff over the existing SSE (chosen).** Reuses Kafka, outbox, Redis fanout, nginx `/stream` location, cookie auth, and notifications' `course_membership_projection` to target recipients. Cost: touches `tpi-notifications`, ~2 s latency.
- B. Engine hosts its own SSE endpoint. Rejected: rebuilds emitter registry, multi-replica fanout and nginx config; the audit asks to reuse the existing channel.
- A'. Like A but on a dedicated invalidation topic, published after commit without outbox. Rejected: breaks the one-topic-per-microservice convention; the outbox volume risk is small once only uncovered transitions emit.
- C. Like A but broadcast to every connected user and filter in the FE. Rejected: leaks other courses' activity (anti-goal) and wastes traffic.

## Design

### 1. Engine: attempt change event

**Topic decision:** stay on `challenges.events`. The platform convention is one domain topic per microservice (`tpi-system-compose/event-bus/init-topics.sh`); a dedicated invalidation topic was rejected for breaking it.

- New event type `ATTEMPT_STATUS_CHANGED`, written through the existing outbox (`outbox/OutboxPublisher`) in the same transaction as the change, like every other engine event.
- Emitted **only where no event exists today** (keeps volume at ~2 extra events per attempt):
  - start (`AttemptOpeningTransactions:660`),
  - delivery and timeout delivery (`AttemptFactTransitions:171`, `AttemptTimeoutTransitions:98`),
  - move to `EVALUATING` / `PENDING_MANUAL` (`AttemptCompletionService:295`),
  - manual grading back to `SUBMITTED` (`ManualGradingService:175`),
  - any result change that today publishes nothing (score override / regrade, if such paths exist; builder must check). Rule: every write that changes what `CourseAttemptResponse` or the grades matrix returns must be covered either by an existing event or by this one.
- Already covered by existing events, which notifications will also listen to (no new emission): `CHALLENGE_COMPLETED`, `CHALLENGE_ABORTED`, `ATTEMPT_EXPIRED`, `CHALLENGE_REVERSED`, `CHALLENGE_RESULT_RECTIFIED`.
- Payload (snake_case): `id_attempt`, `id_user`, `id_course` (cohort id), `challenge_id`, `content_type`, `status` (new), `occurred_at`.
- Envelope must match the standard engine envelope exactly (`event_id`, `event_type` in SCREAMING_SNAKE, `event_version: 1`, `timestamp`, `producer: tema-03-challenges-service`, `organization_id`, `payload`, plus the `organization_id` Kafka header). Roadmap's `EventParser` dead-letters envelopes missing any of these.
- Outbox row uses its **own aggregate type** (e.g. `AttemptStatus`). Reusing `Attempt` collides with the unique partial index `uq_outbox_event_attempt_active` (`V9__outbox_publication_guard.sql`) and `ON CONFLICT DO NOTHING` would silently drop either this event or the closure event.
- Kafka message key follows the topic convention in `tpi-notifications/docs/contratos-kafka.md` (`challenges.events` key = studentId), same as the closure events.
- Document the new event in the official contract catalog: `tpi-notifications/docs/contratos-kafka.md` section 4.1 (domain `challenges.events`), in the same PR as the notifications listener. That file is the source of truth for the bus.
- Existing domain events stay unchanged.
- Builder's call: emit from one choke point if one exists, otherwise per transition. Every path must be covered by a test.

**Accepted side effects (verified, no code change):**

- All current consumers of `challenges.events` ignore unknown types without DLT (accounting, community, roadmap, theoretical, engine itself, notifications).
- Backoffice records one `ingested_events` row + one WARN per event, as it does for every event type.
- Outbox is a single FIFO (~25 events/s per instance). Worst case (e.g. 300 students starting an exam at once) delays later events such as `CHALLENGE_COMPLETED` by ~12 s.
- Event ordering is not guaranteed; irrelevant here because the consumer only triggers a reload.
- Ops check (not code): outbox purge is off by default (`APP_OUTBOX_PURGE_ENABLED=false`); confirm the production setting since volume grows.

### 2. Engine: pagination and aggregates

- `GET /courses/{c}/challenges/{ch}/attempts`: add `student_ids` filter (list, max 100). Keep the current bare array + `X-Total-Count`.
- `GET /courses/{c}/attempts` (pending queue): add `challenge_ids` and `student_ids` filters; extend `sort` with `submitted_at_desc` (keep `submitted_at_asc`; unknown values still 400).
- New `GET /courses/{c}/challenges/{ch}/attempts/summary`: counts of students by latest attempt status for that challenge (feeds the tracking summary cards, which count people). "Latest attempt" and the bucketing of annulled/aborted attempts must reproduce exactly what today's FE `trackingSummary` (`challenges/data-access/...models.ts:259`) computes; the FE function is the spec and its tests become the engine's acceptance cases. (Design call.)
- Grades summary (`CourseGradeController:147`): allow calling it for the whole cohort without the 200 `student_ids` cap, so T4 and T5 use the server aggregate. First step of PR 5: map every value `summarizeGradebook` and `challengeSubmissions` produce today (counts, mean, median, buckets, per-challenge approval, attempts, pending) to a field of this endpoint; any missing field is added to the endpoint in the same PR. The FE functions are the spec. (Design call.) Denominators that need enrolled students (not-started) use the enrolled total the FE already gets from `tpi-course` participants `totalElements`, passed as a param (builder's call on the param name).

### 3. Notifications: invalidation fan-out

- New Kafka listener with its **own consumer group** (e.g. `tpi-notifications-invalidation-challenges`) on `challenges.events`, so it receives every message without splitting partitions with `SystemEventsListener`. It handles `ATTEMPT_STATUS_CHANGED`, `CHALLENGE_COMPLETED`, `CHALLENGE_ABORTED`, `ATTEMPT_EXPIRED`, `CHALLENGE_REVERSED`, `CHALLENGE_RESULT_RECTIFIED`; everything else is acked silently.
- Add `ATTEMPT_STATUS_CHANGED` to `NotificationService`'s known non-notifying types (next to `CHALLENGE_CORRECTED`), so the existing `SystemEventsListener` does not log a WARN per event.
- Old replicas during a rolling deploy drop an unknown `RESOURCE_CHANGED` from Redis silently (`RedisNotificationFanout.onMessage` catches and logs at DEBUG); no crash.
- Recipients (decided): active members of `id_course` in `course_membership_projection` whose role is not `STUDENT`. In practice that is the cohort's `PROFESSOR` rows: `CourseLifecycleEventListener` only writes `STUDENT` and `PROFESSOR` (keyed by `course_cohort_id`, the same id the engine sends as `id_course`). No group-level filtering: the event carries no student data, and the reload goes through each endpoint's normal authorization. (Design call.)
- **Admins are out of scope (decided).** Platform admins cannot open `/stream` today (no `X-Organization-Id` → 404 in `UserNotificationController:294`), org-level `ADMIN`/`GESTOR` are not in the projection, and reaching them across replicas needs a new Redis broadcast envelope. Admins see fresh data on entering or reloading the page. A separate change will design admin push.
- Multi-tab and multi-replica are already handled by the stream: up to 5 emitters per user in `NotificationStreamRegistry`, and `RedisNotificationFanout` replays to the replica holding each emitter.
- Sends `NotificationStreamEventType.RESOURCE_CHANGED` (new enum value) with `data`:
  ```json
  { "resource": "course-attempts", "scope": { "course_id": "...", "challenge_id": "..." } }
  ```
- Organization isolation: emitters are keyed by `(organizationId, userId)`. The listener takes the organization from the envelope's `organization_id`, checks that `CourseProjection(id_course).organizationId` matches it (otherwise drops the event), and sends only with that organization.
- Delivery goes straight to `NotificationStreamRegistry.sendEvent` + `RedisNotificationFanout.publish`. No persistence, no bell, no unread count.
- No server-side coalescing: the audit puts the debounce in the FE, which is enough.
- One resource name is enough for all six tables: every table depends on attempts of a course (and optionally a challenge).

### 4. FE core: invalidation service

- `core/realtime/resource-invalidation.service.ts` (root singleton).
- Uses the single existing EventSource. The connection ownership moves to `core/` (a small `core/realtime/notification-stream` that opens/ref-counts `/api/notifications/stream`); `NotificationsService` consumes it instead of opening its own. Reason: `core/` must not import from `features/`, and we keep one connection per tab. Today the stream only exists while the bell is mounted; after this it lives as long as any consumer (bell or a watched table).
- API (signal-friendly), e.g. `watch(resource, scope, onChange)` registered in an injection context and auto-cleaned on destroy. Scope matching: an event matches when every key the page registered equals the event's key (a page watching `{course_id}` reacts to any challenge of that course).
- Debounce 500 ms per watcher. On every reconnect after the first open, call every watcher once (covers missed events).
- snake_case -> camelCase conversion on the payload (no interceptor on SSE).
- Pages replace `pollEvery(...)` with `watch(...)` calling `resource.reload()` (and `CohortGradesService.clearGradebookCache()` where the gradebook page cache applies). Reload keeps page, filters and sort because those live in signals that feed the resource request.

### 5. FE tables

- **T1/T2 tracking (decided: one row per student).** Each row is a student: name, latest attempt (state, started, score, variant, signals) and attempt count. The full attempt history opens in the row detail (loaded on demand for that student). Page size = rows.
  - Default view: page source is `tpi-course` participants (`role=STUDENT`, `status=VALIDATED`, `search`, `sort=NAME`, `page`, `size`); for the page's ids, engine returns the latest attempt + count per student (`student_ids` filter, new `latest_only=true` mode or a per-student endpoint; builder's call).
  - Sort by state or score, and the "hide not started" toggle, become server filters in engine: engine pages "students with attempts on this challenge" by latest status/score, and the FE resolves names for that page via participants. "Not started" students only appear in the participants-driven view.
  - Summary cards come from the new attempts summary endpoint + participants `totalElements`.
  - Actions that today act on an attempt row (annul, batch reopen in T2) act on the student's latest attempt from the row, and on any attempt from the history detail.
- **T3 pending.** Engine pages directly (`page`, `size`, `sort`, `challenge_ids`). Search box: text matching a challenge title is resolved client-side against the course's challenge list (small, already loaded) into `challenge_ids`; text matching a student is resolved via participants `search` into `student_ids` (max 100). If the text matches both, the filters are ORed (a row matches by student or by challenge). The engine applies the OR itself (`student_ids OR challenge_ids` when called with `match=any`), so paging stays correct; merging two engine calls client-side is not allowed. If the student search returns more than 100 matches, the FE shows "Refine your search" and sends nothing. (Design calls.) Sort offered: delivered asc/desc. Sort by student name is dropped (engine cannot do it).
- **T4 per challenge** and **T5 summary.** Use the engine grades summary aggregate instead of the whole matrix. The list is bounded by the number of challenges, so no pagination.
- **T6 heatmap.** Request only the first page (size 10) using the `gradebookPage` pattern, instead of the whole matrix.
- FE repo rules apply to every table change: follow `AGENTS.md` FORBIDDEN list, `docs/skills/ui-standardization/SKILL.md` (kit components only, fixed variants), `docs/skills/accessibility/SKILL.md`, and all new UI text (attempt count, history detail, "Refine your search") goes through i18n (`t` pipe / `I18nPort`).
- Drop `fetchAllCourseAttempts` / `paginateAll` usages in these pages; delete the helpers if nothing else uses them.

### 6. First task: verify the transport

Before building on it, confirm in `tpi-system-compose` that `/api/notifications/stream` stays open longer than the gateway `GATEWAY_TIMEOUT` (25 s) and nginx 30 s. If the gateway cuts it, fix the gateway route first (same treatment as the WS route), since the whole design depends on it.

## Delivery order (one repo at a time; each PR documents why, how, targeted tests run, and redeploy step)

1. Transport check (and gateway fix if needed).
2. `tpi-notifications`: known-type entry, listener, `RESOURCE_CHANGED`, contract doc.
3. `tpi-engine-challenge`: `ATTEMPT_STATUS_CHANGED` event.
4. `2026-PIV-TPI-FE`: core shared stream + invalidation service.
5. `tpi-engine-challenge`: pagination filters and aggregates.
6. `2026-PIV-TPI-FE`: tables T3, then T4-T6, then T1/T2, each removing its poll.

## Redeploy order

1. **notifications** first: it must tolerate and route the new event before anyone publishes it.
2. **engine** next: starts publishing; consumers already ignore or route it.
3. **FE** last: it needs both the event and, for steps 5-6, the new engine params.

- Each step is backward compatible on its own: new engine params are optional, the FE keeps working against old engine until step 6 ships, and unknown SSE events are inert in the current FE.
- No `tpi-system-compose` change (no new topic).

## Testing

- Engine: one test per newly covered transition asserting an outbox row with `ATTEMPT_STATUS_CHANGED`, its own aggregate type and the standard envelope; a test that the closure event for the same attempt is still written (V9 index); controller tests for new filters, sort and summary.
- Notifications: listener test (cohort professors receive; students, other courses and other organizations do not; unrelated types acked silently); `SystemEventsListener` no longer WARNs on the new type.
- FE (Vitest): invalidation service (scope matching, debounce, reconnect replay, cleanup on destroy); each page reloads on a matching event and keeps page/filters/sort; no `pollEvery` left in the six tables.

## Decisions log (2026-11-22)

- Gateway: no change (SSE probe passed with TimeLimiter at 3 s).
- Recipients: cohort professors only; admins out of scope.
- No new Kafka topic (one domain topic per microservice).
- Plan 03 (FE core) approved as written.
- T1/T2 attempt history UI: the implementer picks the most viable kit-based option (expandable row if `generic-table` supports it; otherwise a kit modal or a ui-kit issue), and documents the choice in the PR.
- FE tables (Plan 05) ship in a single PR regardless of size.
- `courses/pages/cohort-grades-page` (grades tab, already server-paginated) also replaces its `pollEvery` with `watch('course-attempts', …)` in Plan 05.

## Left to the builder

- Choke point vs per-transition emission in the engine.
- Exact param names for new engine filters and the summary denominators.
- Internal structure of the FE core stream/invalidation services, as long as there is one EventSource per tab.
