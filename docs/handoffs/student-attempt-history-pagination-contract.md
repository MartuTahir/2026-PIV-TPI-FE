# Agreed contract: student attempt history pagination

Single source of truth for frontend and backend. Supersedes the "proposed" parts of the two handoffs
(`student-attempt-history-pagination-frontend.md`, `...-backend.md`). If either side needs to deviate,
stop and tell the human/coordinator; do not diverge silently.

## Endpoint (new, opt-in; the existing unpaged breakdown is untouched)

`GET /engine-challenge/courses/{courseId}/students/me/grade/attempt-history`

- Student = authenticated user. No student id is ever accepted from the caller.
- Course membership is enforced server-side with the service's standard errors (403/404).

### Query parameters

| Param         | Type   | Default | Rules                                                                                      |
| ------------- | ------ | ------- | ------------------------------------------------------------------------------------------ |
| `page`        | int    | `0`     | Zero-based. Negative -> 400 validation error.                                              |
| `pageSize`    | int    | `8`     | 1..50 (frontend uses 8 for table, 6 for cards). Above the cap -> 400 validation error.     |
| `search`      | string | none    | Challenge title; case-insensitive and diacritic-insensitive `contains`. Blank = no filter. |
| `state`       | enum   | none    | `passed` \| `failed` \| `pendingCorrection` \| `inProgress`. Unknown value -> 400.         |
| `type`        | enum   | none    | `THEORETICAL` \| `PRACTICAL`. Unknown value -> 400.                                        |
| `challengeId` | uuid   | none    | Focus target, see "Deep link" below.                                                       |

`state` values are exactly the frontend `GradeCellState` derived by `gradeCellState(challenge)` in
`src/app/features/courses/data-access/cohort-grades.view.ts`. Backend must reproduce that derivation
on the **challenge** level (it is the state of the challenge as the grade table shows it, not "any
attempt"). The backend implementer must read that function and port its semantics exactly, and
document any ambiguity back to the coordinator.

### Filtering and ordering

1. Scope: the student's challenges in the course **that have at least one attempt**.
2. Apply `search`, `state`, `type` on the complete set **before** counting and slicing.
3. Sort globally, newest first, by the latest attempt timestamp of the challenge. Timestamp per
   attempt = `completedAt ?? startedAt` (the frontend's current `latestAttemptTime` uses the same
   attempt timestamps; backend implementer confirms against `cohort-attempts-page.component.ts`
   `latestAttemptTime`). Tie-breakers: `challengeId` ascending, so order is deterministic.
4. Slice with `page`/`pageSize`.

### Response

Backend's established envelope for collections: `PaginatedResponse<T>`
(`data`, `pagination`, `success`, `message?`, `timestamp`) plus a course-wide `summary`.

```json
{
  "data": [
    /* CourseGradeChallenge-shaped items, only this page, attempts included for the drawer */
  ],
  "pagination": { "page": 0, "pageSize": 8, "totalItems": 23, "totalPages": 3 },
  "summary": {
    "grade": 7.5,
    "xp": 1200,
    "coins": 340
    /* plus every course-level field that StudentProgress/CohortAttempts header reads from CourseGradeBreakdown today */
  },
  "success": true,
  "timestamp": "..."
}
```

- `data[]` items keep the exact shape of `CourseGradeChallenge` from the unpaged breakdown (so view
  mappers `gradeCellState`, `formatGradeScore`, etc. are reused unchanged).
- `pagination.totalItems/totalPages` describe the **filtered** set before slicing.
- `summary` is course-wide and **independent of page, search, state and type**. It holds the same
  course totals (grade, XP, coins, and any other course-level fields) the unpaged
  `CourseGradeBreakdown` exposes today; backend reuses the existing authoritative calculations.
- Out-of-range `page` (>= totalPages and totalItems > 0, or > 0 when empty): HTTP 200 with
  `data: []` and the true `pagination` values. The frontend then jumps to the last valid page.
- No attempts at all: 200, `data: []`, `totalItems: 0`, `totalPages: 0`, `summary` still filled.

### Deep link and adjacent navigation

- With `challengeId` present, `page` is ignored: the response returns the page (of the same
  `pageSize`, same filters) that **contains** that challenge, and `pagination.page` tells the
  frontend which page that is.
- Additional field in the response when `challengeId` was sent: `"focus": { "found": true|false,
"page": <int>, "index": <int> }`. `found:false` means the challenge is not in the filtered
  attempted set (not attempted, filtered out, or not in the course); in that case behave like a
  normal request for `page`, and the frontend decides what to show (it may retry without filters).
- Adjacent navigation across page boundaries is done by the frontend with ordinary page requests:
  stable global ordering plus `pagination` metadata is enough (no adjacent-challenge endpoint).

## Compatibility

- `GET .../students/me/grade/breakdown` keeps its current response and behavior (consumers:
  `StudentProgressPageComponent`, `ChallengeIntroPageComponent`, theoretical `AttemptPageComponent`).
- Paged endpoint is purely additive.

## Frontend mapping notes

- Request inputs are signals: courseId, page (zero-based), pageSize, search (debounced by the page),
  state, type, challengeId. Changing search/state/type/pageSize resets page to 0.
- Use `HttpGenericService.resource()`/`httpResource` per `AGENTS.md`. Omit params that are empty/"all".
- Case conversion interceptor exists (`core/interceptors/`): check whether it affects these field
  names and enum values before assuming wire casing.

## Backend decisions (recorded by the backend orchestrator, confirmed by the human)

These refine the contract above. The backend repo has no `PaginatedResponse<T>`; existing paged endpoints
return `{content, page, size, total_elements, total_pages}`. The agreed shape is a new record that keeps
the contract's fields, in snake_case on the wire (the frontend case interceptor camelCases response bodies).

- **Query params (the interceptor does NOT convert them, send exactly these):** `page`, `page_size`,
  `search`, `state`, `type`, `challenge_id`. (Not `pageSize` / `challengeId`.)
- **Response wire (snake_case; the frontend sees the camelCase keys shown in the contract):**
  `data[]`, `pagination{page, page_size, total_items, total_pages}`, `summary{...}`,
  `focus{found, page, index}` (only when `challenge_id` was sent), `success`, `timestamp`.
- **Sort key:** the frontend's real `latestAttemptTime` is the max over attempts of
  `startedAt ?? submittedAt ?? completedAt` (not `completedAt ?? startedAt`). The backend follows the
  frontend so grading later does not reshuffle the list. Tie-break: `challengeId` ascending.
