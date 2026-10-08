# Challenge version history

Visual reference: the local `feature/desafios-docente` branch of
`martinatahir/mock-ui-tpi`, including its unpushed merge, specifically
`#screen-versiones-desafios-profesor` in `tpi-redesign.html`.

## Route and data

The page is available at `/challenges/:challengeId/versions`, protected by the
existing `authorChallenges` permission. The catalog's existing history action
opens this route. All previously registered routes remain available.

`ChallengesService.getChallengeVersionsResource()` is unchanged. The additional
`getChallengeResource()` helper is the reactive equivalent of the existing
`getChallengeById()` call, so direct links can resolve the heading independently
of catalog pagination. Both use existing Motor endpoints:

- `GET /api/engine-challenge/challenges/{id}`
- `GET /api/engine-challenge/challenges/{id}/versiones`

No new backend endpoints, static catalog, example history, fallback challenge,
or mutations were introduced. Invalid IDs show an error with retry.

Changing the route ID refetches both resources even when Angular reuses the page
instance. Pending requests for the previous ID are cancelled. Rows and selected
details are cleared while the new resources load; returning to a previous ID
refetches it. A 404 response shows the existing generic history error with retry,
not an empty history or a dedicated 404 page. A successful empty array shows the
empty state. Neither case selects another challenge.

## Differences from the mock

| Mock                                      | Actual application                                                                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed `v1.2`, `v1.1`, `v1.0` rows         | Returned `versionNumber` values, sorted descending                                                                                                                         |
| Hardcoded names                           | The returned `createdBy` identifier; a display-name lookup is not available in this contract                                                                               |
| Narrative change descriptions             | A translated list of `changedFields`; the API has no narrative change-summary field                                                                                        |
| First row always highlighted              | A row is current only when its number equals the challenge's `currentVersion`                                                                                              |
| Invalid selection falls back to Fibonacci | No fabricated fallback; actual loading, empty, and error states                                                                                                            |
| View details only triggers a toast        | Read-only title, description, difficulty, mandatory status, retries, and threshold from the selected real version, preserving the existing history's available information |

The general catalog breadcrumb returns to `/challenges`. The contextual return
link retains the selected ID as `/challenges?challenge=<id>`. The current core
catalog uses cards and has no expandable-row contract. Expanding the corresponding
row remains an integration dependency of the separate catalog redesign; this
migration does not import or change that design.

## Presentation and validation

The page composes the UI kit's breadcrumb, back link, title, table, badges,
buttons, card, spinner, callout, and empty state. All new copy has Spanish and
English dictionary entries. The back arrow comes from `GenericBackLink`.

The secondary text token is bound within this page to keep breadcrumb and table
heading contrast accessible in both themes. No global styles or library versions
were changed.

Validation includes HTTP tests with the real service and case-conversion
interceptor, changing the route input, retries, empty/error states, selected
details, and the existing catalog action. Router integration tests cover the real
feature route, component reuse across A/B/missing IDs, separately arriving
responses, cancellation, and returning to A. Run `npm run verify` with Node 22.22.3.

Browser checks use test-only intercepted HTTP responses, not a live Motor
instance: desktop, 320px reflow, keyboard detail activation and focus restoration,
200% zoom, and achromatopsia emulation. Scoped axe checks reported no WCAG
A/AA violations in light and dark themes. A manual NVDA pass is still pending.

The initial screenshot interceptor returned the same versions for every ID, so
those captures did not establish route isolation. A subsequent browser check uses
an external loopback-only QA server with two explicitly different histories and
404 responses for unknown IDs. It verifies A to B navigation on the same component
instance, no stale table or detail while B is pending, B-specific details, and the
error state after navigating from B to an unknown ID. The QA server and proxy
configuration live outside the repository; no fixtures enter the application.
