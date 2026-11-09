# Follow-up: professor gradebook pagination is client-side

Status: **not started**. Found while working on `student-attempt-history-pagination-*` (2026-11-06).
Out of scope of that change; needs its own backend contract.

## Problem

`CohortGradesPageComponent` (`src/app/features/courses/pages/cohort-grades-page/`) pages only in the
browser, the same defect "Mis intentos" had:

- `CohortGradesService.loadGradebook()` downloads the **whole roster** (loops every page of the
  participants endpoint with `expand`) and then the **whole cohort matrix** in one request
  (`POST /engine-challenge/courses/{cohortId}/grades/matrix`, no page parameters).
- `filterGradebookRows()` filters locally; `pageRows` / `shownRows` slice by `PAGE_SIZE`.
- The drawer counter ("student X of N"), previous/next student and page jumping all use the full
  local `visibleRows()` list.

The pager therefore changes rendering only; it does not reduce the response size. Cost grows with
students × challenges.

## What does NOT need fixing

`studentBreakdown()` / `breakdown()` (`POST .../students/{studentId}/grade/breakdown`) are used by the
gradebook drawer, `StaffStudentProgressPage`, `staff-economy-page` and `evidence-panel-page`. They
fetch one student, so the size is bounded by the course's number of challenges. Keep as is.

## Why it is not a quick fix

The table, summary, heatmap, group filter and course-wide obligatoriness read the **full** matrix.
Server-side pagination needs a new contract, at least:

- a paged roster/matrix read with `page`, `page_size`, search, group/state filters and a stable
  global order (and a deterministic tie-breaker);
- a course-wide summary independent of page and filters (heatmap and summary cards currently derive
  from the full set);
- deep-link / focus behaviour for a student, and adjacent-student navigation across page
  boundaries for the drawer.

The backend today exposes only the unpaged `POST .../grades/matrix` (checked in `routes.txt`).

## Suggested plan

1. Measure first: matrix response size and load time on a real course, to see if it is worth it.
2. Write an agreed contract (same method as
   `student-attempt-history-pagination-contract.md`: snake_case query params, camelCase after the
   case interceptor, `PaginatedResponse` plus `summary`, zero-based `page`).
3. Backend orchestrator implements the opt-in paged endpoint, keeping the unpaged matrix for
   existing consumers.
4. Frontend: new paged resource, remove local filter/sort/slice from the data path, summary from the
   server, reset to page 0 on filter changes.
