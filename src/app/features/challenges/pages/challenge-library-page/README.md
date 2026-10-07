# Teacher challenge library

Route: `/challenges/library`, guarded by the existing `authorChallenges` permission.
The catalog breadcrumb returns to `/challenges`. Catalog navigation is a separate migration.

## Existing contracts only

The page uses `ChallengesService.getChallengesResource` with `status=PUBLISHED`, a zero-based
page and size 8. Motor's published listing includes all authors (including the current teacher).
Pagination uses the server's `page`, `size`, `totalElements` and `totalPages`; there is no bulk
download or client-side replacement of server pagination. Changing pages clears the local filter.
The title filter is explicitly limited to the current page: the existing contract has no global
title/author/topic search. Empty filtered pages retain the server pager.

Author names, topics and clone counts are unavailable in `Challenge`; those columns are omitted
and a single notice explains the missing metadata. `authorId` is not presented as a name.
Theoretical/Practical are the primary type labels. Preview renders only the selected list
snapshot as escaped text, with no extra request to the identity-only challenge lookup or to
ownership-restricted version history. It does not claim to show complete challenge materials.

Cloning has no backend contract. There is no repeated disabled action in the table; the preview
contains a readable coming-soon explanation. No mutation service, request, success toast or
feature flag is added.

The table receives the current row count as its internal page size, so every server row is shown
and its internal pager stays hidden. Only GenericPagination controls server requests. Breadcrumb
events navigate only for the catalog item. GenericModal alone handles Escape.

During server pagination, the last successful snapshot remains rendered while a compact loading
indicator is shown in reserved space. The table and server pager are not remounted, preserving
keyboard focus and container height until the next page arrives. Repeated page changes are ignored
while that request is in flight.

Loading, forbidden, other API errors, retry, empty pages and out-of-range page recovery are explicit.
No synthetic data is included in application code. Test fixtures belong only to the spec;
any local QA server, logs and browser evidence stay outside versionable application source.

## Verification

Run `npm test -- --include="src/app/features/challenges/pages/challenge-library-page/*.spec.ts"`
and `npm run verify`. Tests exercise the existing HTTP service and case conversion, server paging,
page-only filtering, unavailable cloning/no requests, preview/no requests, escaped content, errors,
retry, empty states, taxonomy, routing and catalog return.

UI uses 0.5.0 Generic components and existing tokens only. The preview has a CDK focus trap,
Escape dismissal and automatic focus restoration; the table has a keyboard-scrollable region.
Live regions announce loading and visible counts. The UI library, shell and catalog are unchanged.
QA with external synthetic responses establishes browser behavior, not live backend compatibility.

Review follow-up: the four typography/radius tokens are defined in UI 0.5.0 and resolve in the
browser. Component text uses the secondary token directly, without redefining shared tokens.
Removing those overrides exposes UI-kit light-theme contrast defects in breadcrumb links
(4.34:1) and table headers (3.86:1). These need a separate UI-kit fix; they are not hidden with
local token remapping. The theoretical badge passes automated contrast checks in light and dark.
Manual NVDA and live-backend integration remain pending.
