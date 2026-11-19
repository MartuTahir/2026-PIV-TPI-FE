# Frontend handoff: student attempt history pagination

## Goal

Move pagination for `Mis intentos` from the browser to the backend. The page currently downloads
the full course grade breakdown, filters and sorts all challenges locally, then slices the result
into pages. The API contract must be agreed with the backend handoff before implementation.

## Current implementation

`CohortGradesService.ownBreakdown()` calls
`GET /engine-challenge/courses/{courseId}/students/me/grade/breakdown` without page parameters.
`CohortAttemptsPageComponent` derives attempted challenges, applies title/state/type filters,
sorts by latest attempt and slices them into 8-row table pages or 6-card pages. The pager therefore
changes rendering only; it does not reduce the response size.

The unpaged breakdown is also used by:

- `StudentProgressPageComponent` for course-level grade data;
- `ChallengeIntroPageComponent` to find a challenge and its attempt count;
- theoretical `AttemptPageComponent` to find attempts for the challenge and navigate between them.

Keep those consumers on the existing unpaged read unless they are deliberately migrated as a
separate change.

## Required frontend changes

1. Add a dedicated paged query/resource for `Mis intentos`; keep `ownBreakdown()` intact for the
   consumers above.
2. Make course, page, page size, search, state and type reactive request inputs. Use the agreed
   names and response envelope from the backend handoff; do not infer API fields locally.
3. Render only the returned page. Remove client-side filtering, sorting and slicing from the page
   data path. Use the returned pagination metadata for the pager and filtered-result count.
4. Reset to page zero when search, state, type or page size changes. Preserve the current page on
   refresh when valid; if the result shrinks, move to the last valid page and reload it.
5. Read XP, coins and grade totals from course-wide summary fields. These values must not be
   calculated from the current page or list filters.
6. Preserve challenge detail deep links. If a route points to a challenge outside the loaded page,
   use the agreed `challengeId` focus behavior or lookup, then load/open its page and drawer.
7. Preserve previous/next navigation in the challenge drawer across page boundaries, using the
   agreed adjacent-page or challenge lookup behavior.
8. Keep loading, empty, error, refresh and filter-reset states clear and accessible. Follow the
   repository UI/design skills and use `@2026-p4-fe/ui` components.

## API request/response dependency

The backend handoff proposes an opt-in paged read with `page`, `pageSize`, `search`, `state`,
`type`, and optionally `challengeId`. The backend must apply filters and global ordering before
slicing, exclude challenges without attempts, and return total pagination metadata plus course-wide
totals. Confirm exact query names, zero/one-based page indexing, envelope, filter values, sort
definition, and deep-link/navigation behavior before wiring the resource.

## Acceptance criteria

- Network inspection shows the `Mis intentos` request returns only one page of challenge records.
- Search and filters apply across the full matching collection before pagination.
- Ordering by newest attempt is stable across page boundaries.
- Page counts and total counts reflect the filtered collection.
- Course grade, XP and coin totals remain unchanged across pages and filters.
- Deep links open the correct challenge even when it is not on the first page.
- Drawer previous/next navigation works at page boundaries.
- Existing unpaged consumers continue to behave as before.
- Refresh handles a page that becomes invalid after records change.

## Verification

After the API is available, verify request parameters and response size in the browser network
panel. Add/update focused frontend coverage for reactive query changes, page resets, page metadata,
course-level totals, deep links, page-boundary navigation and refresh when the last page disappears.
Run the repository's required checks; do not use a local Angular build per `AGENTS.md`.
