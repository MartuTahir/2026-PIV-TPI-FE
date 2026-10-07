# Teacher submission tracking

Route: `/challenges/:challengeId/tracking?cohortId=<course-cohort UUID>`.
Both identifiers are required. Missing context shows an explicit message; there is
no default challenge, implicit cohort or global selection state.

## Data contracts

- Motor: `GET /engine-challenge/challenges/{id}`, `GET /{id}/intentos`
  and one `GET /{id}/intentos/{attemptId}` per returned attempt.
- Courses: `GET /course/course-cohorts/{cohortId}`, paginated
  `/{cohortId}/enrollments` and `/{cohortId}/students`.
- Mutations: `POST /engine-challenge/challenges/{id}/intentos/{attemptId}/anulacion`
  with a non-blank `reason`. The view reloads only after success. An HTTP 409
  preserves the reason and reports that the attempt has already closed.

All requests use the application's HTTP client, interceptors and session. Motor's
`course_id` receives the frontend's `courseCohortId` when opening an attempt.
Student identity is joined by `studentId` in enrollments and `studentNumber`
in the official roster. Missing names/numbers remain explicitly unavailable.

All enrollment and roster pages are fetched. Attempt details use at most four
concurrent requests. Switching context cancels pending requests. Failure of any
required request displays an error instead of a partial table or misleading totals.
The current Motor listing has no cohort filter and the detail endpoint checks
professor-course membership: a challenge shared with an inaccessible cohort may
therefore produce a 403 for the whole query. The screen does not silently discard
those attempts. A cohort-filtered bulk backend query would remove that limitation
and the per-attempt requests.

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
- **Finished** includes completed attempts and exceptional closures. Pending
  correction and unknown states are counted separately in the explanatory text.
- Scores are displayed as returned, including zero; no `/100` scale is invented.
  `null` remains unavailable. Approval is taken from `verdict`.
- Annulment is `FAILED` with `closureReason: CANCELLED`. Only known open statuses
  expose the action. Courses must confirm the cohort role as `PROFESSOR` or
  `GESTOR`; missing roles and read-only professors cannot trigger it.

## Catalog integration

The catalog breadcrumb returns to `/challenges`. The challenge breadcrumb/back
link preserves `?challenge=<id>&cohortId=<id>`. The catalog migration is a separate
branch: its inbound tracking link and consuming these parameters to expand a row
must be integrated there. This screen does not modify the catalog or shell.

## Verification

Run `npm test -- --include="src/app/features/challenges/**/submission-tracking*.spec.ts"`
and `npm run verify`. Tests cover joins, complete pagination, missing identity,
cohort isolation, multiple attempts, scores, cancellation states/reasons, loading,
errors and request cancellation.

The browser QA uses intercepted synthetic responses outside application source.
It proves rendering and interactions, not live authorization or deployed service
compatibility. A real teacher session and real challenge/cohort IDs are required
for the final integration check.
