# Backend handoff: student attempt history pagination

## Goal

Provide server-side pagination for the student's `Mis intentos` course history. Today the frontend
requests the complete grade breakdown and performs filtering, sorting and slicing in the browser.
The paged capability should be opt-in so existing consumers of the full breakdown keep working.

## Existing endpoint and frontend usage

The frontend currently calls:

`GET /engine-challenge/courses/{courseId}/students/me/grade/breakdown`

It receives the full `CourseGradeBreakdown`, with challenges and their attempts. The current
frontend uses that full response on `StudentProgressPageComponent`, `ChallengeIntroPageComponent`,
and theoretical `AttemptPageComponent`, as well as `Mis intentos`. Do not silently change the
existing response to contain only one page; that would break those consumers and attempt
navigation.

## Proposed API contract (confirm with frontend before implementation)

Add an opt-in paged endpoint or paged mode dedicated to the attempt-history list. Keep the
authenticated student and course in the route/session scope; do not accept a student ID from the
caller.

Proposed query parameters:

| Parameter     | Meaning                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------- |
| `page`        | Zero-based page index, aligned with the frontend pager convention.                                               |
| `pageSize`    | Number of challenge rows. Support the frontend's current 8-row table and 6-card page sizes, with a safe maximum. |
| `search`      | Optional challenge-title search.                                                                                 |
| `state`       | Optional attempt/challenge state filter; publish the accepted values.                                            |
| `type`        | Optional challenge type filter (theoretical/practical); publish accepted values.                                 |
| `challengeId` | Optional focus target for opening a deep-linked challenge; resolve its page or provide an equivalent lookup.     |

The exact route, envelope, parameter names, filter semantics and error behavior must be agreed
before frontend integration. Prefer the backend's established pagination envelope and fields
equivalent to `page`, `pageSize`, `totalItems` and `totalPages`.

Response requirements:

- Return only the challenges on the requested page, with the attempt details needed by the drawer.
- Include pagination metadata for the filtered result set.
- Include course-wide grade, XP and coin summaries independent of page and list filters, or define
  how the frontend obtains those totals without downloading all challenge records.
- Keep the existing grade calculations and reward accounting authoritative.
- If supporting `challengeId`, return enough metadata to open its detail even when it lies outside
  the normal requested page, or define a challenge lookup that returns its page/index.
- Define how adjacent challenge navigation works across page boundaries (for example, stable
  ordering plus the ability to request the next/previous page or adjacent challenge).

## Filtering and ordering

Apply all filters on the complete course-scoped set before calculating counts and slicing. Exclude
challenges with no attempts from this attempt-history collection. Sort globally by the timestamp of
the latest relevant attempt, newest first; agree which timestamp is authoritative (`startedAt`,
`submittedAt`, or `completedAt`) and use a deterministic tie-breaker such as challenge ID and
attempt ID. Do not sort each page independently.

Document whether state applies to the challenge's latest attempt or to any attempt, and whether
search is case-insensitive/diacritic-insensitive. The frontend must not have to guess these rules.

## Compatibility and security

- Preserve the current unpaged grade-breakdown behavior for existing callers, or provide a clearly
  versioned/migrated contract with coordinated consumer changes.
- Enforce access to the authenticated student's own course history and course membership on the
  server.
- Validate page and page size; cap page size and define behavior for an out-of-range page.
- Keep summary totals consistent regardless of page, search, state or type filters.

## Acceptance criteria

- A normal paged request returns no more than the requested number of challenge records.
- `totalItems` and `totalPages` describe the filtered collection before slicing.
- Filtering and newest-first ordering happen server-side and are consistent across page boundaries.
- Challenges without attempts are absent from this collection.
- Course-wide grade, XP and coin totals remain complete and stable across pages and filters.
- A deep-linked challenge can be resolved when it is not on page zero.
- Existing consumers of the unpaged breakdown are not broken.
- Invalid pagination and unauthorized course/student access follow the service's standard errors.

## Verification

Cover authenticated student scoping, page bounds, filters-before-pagination, stable global sort,
totals independent of page/filter, empty results, out-of-range pages, deep-link lookup and backward
compatibility with the unpaged endpoint. Confirm with an integration/network check that the response
contains only the requested page rather than a full collection later sliced by the frontend.
