# Teacher submission tracking

Route: `/challenges/:challengeId/tracking?cohortId=<course-cohort UUID>`.
Both identifiers are required. Missing context shows an explicit message; there is
no default challenge, implicit cohort or global selection state.

## Data contracts

- Motor: `GET /engine-challenge/challenges/{id}` and one
  `GET /{id}/attempts?courseId=<cohort>&studentId=<student>` per student that was
  ever validated in the cohort. Each response already carries status, score,
  verdict and closure reason, so no per-attempt detail is requested.
- Courses: `GET /course/course-cohorts/{cohortId}`, paginated
  `/{cohortId}/enrollments` and `/{cohortId}/students`.
- Mutations: `POST /engine-challenge/challenges/{id}/intentos/{attemptId}/anulacion`
  with a non-blank `reason`. The view reloads only after success. An HTTP 409
  preserves the reason and reports that the attempt has already closed.

All requests use the application's HTTP client, interceptors and session. Motor's
`course_id` receives the frontend's `courseCohortId` when opening an attempt.
Student identity is joined by `studentId` in enrollments and `studentNumber`
in the official roster. Missing names/numbers remain explicitly unavailable.

All enrollment and roster pages are fetched. Attempt histories use at most four
concurrent requests. Switching context cancels pending requests.

Motor filters by cohort on the server, so attempts from other cohorts are never
downloaded and cannot fail the screen with a 403. The request count is bounded by
the cohort size, not by the challenge's attempts across every cohort. A single
cohort-wide bulk query would remove the remaining per-student requests, but Motor
does not expose one: the history endpoint requires `studentId` for professors and
`GET /{id}/intentos` has no cohort filter and no student identity.

Partial loads are shown with a warning instead of an empty screen:

- A failed student history keeps the other rows. That student is listed as
  "could not load" and counted apart, never as "not started".
- A failed roster keeps every attempt; names are reported as unavailable.
- The challenge, the cohort and the enrollments are still required, and the query
  fails when every history is rejected (for example a 403 for the whole cohort).

## Summary semantics

- Rows retain every attempt for this challenge/cohort, plus active validated
  enrollments without any attempt.
- Summary counts unique students by latest attempt timestamp. A provisioning
  attempt without a start timestamp is treated as the current open attempt.
- Active validated enrollment is used for **Not started**; the APIs do not expose
  a separate challenge-assignment roster. This is not a claim about individually
  assigned students or their prerequisite eligibility.
- Historical students with attempts remain visible and are labelled when they no
  longer have an active validated enrollment.
- **Finished** includes completed attempts and exceptional closures, as its card
  hint states. Pending correction has its own card; unknown states are counted
  separately in the explanatory text.
- Scores are displayed as returned, including zero; no `/100` scale is invented.
  The column is labelled as the grader's score. `null` remains unavailable.
  Approval is taken from `verdict`.
- Closures without an academic result (annulled, expired, abandoned, closed without
  result) use an outlined badge, so an annulled attempt is not read as a failed grade.
- Annulment is `FAILED` with `closureReason: CANCELLED`. Only known open statuses
  show the action, labelled with the student's name. The action column appears
  when the cohort role allows annulment (`PROFESSOR` or `GESTOR`) or when the
  viewer has the `viewAttemptEvidence` capability on a `PRACTICAL` challenge.
  The evidence hand-off is offered per attempt row and only for practical
  challenges: the evidence route belongs to the practical slice, and a
  theoretical attempt has no evidence route. Annulment itself remains limited
  to `canWrite` (the `PROFESSOR`/`GESTOR` cohort role). Hiding the control is UX
  only; the backend enforces authorization.

## Evidence hand-off

The per-row entry point is `EvidenceEntryLinkComponent`, imported directly from
`practical-challenges/evidence/ui/evidence-entry-link`. It navigates to
`/challenges/practical/attempts/:intentoId/evidence`; both the control and the
route guard require the `viewAttemptEvidence` capability. The deprecated Monaco
workspace no longer offers this entry point.

## Catalog integration

The catalog breadcrumb returns to `/challenges` and the challenge breadcrumb opens
`/challenges/:challengeId`. The back link preserves `?challenge=<id>&cohortId=<id>`
and navigates through the router, without reloading the application. The catalog owns
the inbound entry: the row action of a published challenge opens its side panel with
the tracking section, where the professor picks one of their own cohorts and confirms
it before navigating. A draft exposes no entry, since no attempt can exist yet. On the
return trip the catalog expands the requested row — moving to the page that holds it
when it is not the loaded one — and prefills the cohort from the query parameters, so
open tracking never happens without that explicit confirmation. This screen does not
modify the catalog or shell.

## Verification

Run `npm test -- --include="src/app/features/challenges/**/submission-tracking*.spec.ts"`
and `npm run verify`. Tests cover joins, complete pagination, missing identity,
multiple attempts, scores, cancellation states/reasons, loading, partial loads,
errors, navigation and request cancellation.

The browser QA uses intercepted synthetic responses outside application source.
It proves rendering and interactions, not live authorization or deployed service
compatibility. A real teacher session and real challenge/cohort IDs are required
for the final integration check.
