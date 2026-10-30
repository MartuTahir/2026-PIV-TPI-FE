# B3 — production Roadmap data boundaries

## Purpose

`ROADMAP_DATA_PROVIDERS` supplies HTTP adapters to routes that read Roadmap data.
`ROADMAP_PROVIDERS` extends that list with the Roadmap stores. A sibling route can
consume the shared list without inheriting the full Roadmap route injector.
Both lists must keep real progress and balances independent of the legacy bank.

B3 removes the `BankDataPort` binding to `InMemoryBankAdapter`. The existing HTTP
adapters remain the production implementations; there is no new balance client.
The backend remains responsible for enrollment, permissions and valid balances.

## Integrating the organization-aware application

Keep develop's authenticated shell, organization selection and HTTP interceptors.
Removing the legacy bank provider does not replace any of those boundaries. The
course still comes from the route or the embedding screen, and the student comes
from the authenticated session; neither identifier is inferred from a cached bank
entry. Do not add a fallback organization or select the demo student to make a
request succeed after the platform's empty-database cutover.

To check a deployment, sign in through the intended organization and open a
course where that student is enrolled. Compare Roadmap's progress and inventory
with the corresponding service responses, then change course and repeat. An
empty inventory is a valid result; it must not trigger a switch to the mock.
Likewise, an unavailable origin must retain the existing recovery state instead
of supplying local lives, coins or XP. Confirm the deployed revision separately:
a reachable login page or a successful public ping does not identify its code.

## Data sources

The following are the default course routes. Identifiers are supplied by the
caller; they are not recovered from a mock bank key or a fixture student.

| Read                                   | Production port and adapter                          | Gateway endpoint                                                    |
| -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| Student progress and course XP         | `RoadmapDataPort` / `HttpRoadmapAdapter`             | `GET /api/roadmap/courses/{courseId}/students/{studentId}/progress` |
| Inventory, lives and available balance | `InventoryDataPort` / `HttpInventoryAdapter`         | `GET /api/roadmap/courses/{courseId}/inventory`                     |
| Badge catalog                          | `BadgesDataPort` / `HttpBadgesAdapter`               | `GET /api/roadmap/courses/{courseId}/badges`                        |
| Teacher group progress                 | `GroupProgressDataPort` / `HttpGroupProgressAdapter` | `GET /api/roadmap/courses/{courseId}/groups/{groupId}/progress`     |

Roadmap records the XP reported by Motor. Inventory balances come from Accounting
through the Roadmap inventory endpoint. The browser's old bank cache cannot
replace either source. The inventory response identifies the authenticated
student; the inventory port takes a course ID, not a locally chosen student ID.

At the HTTP boundary, the existing case converter handles `snake_case` response
keys. The adapter-facing TypeScript models use their existing camelCase fields.
The provider tests now install that interceptor and supply wire-shaped fixtures,
so `xp_total`, `current_lives` and `available_balance` are exercised across the
same conversion boundary as production.

## Session and course context

`RoadmapStore` reads the current user from `AuthService.currentUser` and opens the
course supplied by the route or screen. Its existing tests cover student changes
and the absence of a session. The provider tests complement those cases by
sending real HTTP requests through the configured ports.

Two simultaneous progress reads can belong to different students and courses.
Each request must retain its identifiers and its own response, even when the
second response arrives first. These tests establish request isolation; they do
not replace the Gateway and backend authorization tests.

## Storage and recovery

The legacy `bank-mock-v2-<course>-<student>` entry may still be present in a user's
browser. B3 leaves it untouched. Tests deliberately give it a fresh timestamp and
implausible balances, so expiration cannot explain why the values are ignored.

Constructing the production ports and completing their progress/inventory reads
must work when `localStorage.getItem` and `setItem` throw. Neither read needs to
seed a browser bank or save the server balance in that legacy entry.

A 503, offline transport error or inventory permission refusal remains a typed
port failure. Returning a fictitious balance in those cases would hide the real
failure or give a different student/course's local data apparent authority.

A server-provided stale inventory snapshot is a different case: it is still an
HTTP response with provenance and recovery metadata. B3 preserves `stale` and
`retrievedAt`; it does not turn that snapshot into fresh local data or change the
backend's cache policy. A stale snapshot and an unavailable request are tested
separately.

## Regression coverage

`src/app/features/roadmap/roadmap.providers.spec.ts` defines twelve scenarios:

| Scenario                                              | Regression caught                                             |
| ----------------------------------------------------- | ------------------------------------------------------------- |
| Bind all four data ports                              | An in-memory adapter replaces a production HTTP binding       |
| Omit the bank from the production lists               | A mock bank becomes injectable again                          |
| Construct ports with storage reads blocked            | Startup depends on the legacy browser bank                    |
| Read progress with a poisoned cache                   | Mock XP or lives replace the HTTP response                    |
| Read inventory with a poisoned cache                  | Mock coins replace the server balance                         |
| Preserve a progress 503                               | A backend outage silently becomes mock success                |
| Complete both reads with storage reads/writes blocked | A request starts reading or seeding browser balances          |
| Resolve two contexts in reverse response order        | A response crosses student/course request boundaries          |
| Preserve an inventory 403                             | Cached data hides a permission refusal                        |
| Preserve an offline progress error                    | Losing the network activates a mock fallback                  |
| Preserve server stale metadata                        | A cached server snapshot is presented as fresh local data     |
| Read with only the shared provider list               | Correct full-route wiring hides a broken shared configuration |

The shared-list scenario configures a separate TestBed without the Roadmap-only
stores. It exercises a progress request and verifies that the bank is absent;
it cannot inherit a missing binding from the full production provider list.

The existing `roadmap.store.spec.ts` complements these checks at the session and
store boundary. No test changes are needed in Ranking, Accounting or Courses.
The browser storage cleared by these specs belongs only to their test fixture;
B3 adds no production storage cleanup.

## Validation and scope

Run the provider and store specs together when changing the provider list. A
successful run checks the exercised contracts, not the deployed platform or the
production build. In this branch, `npm run verify` runs lint and commit checks;
it does not replace the unit suites or a CI production build.

The in-memory adapters and seeds remain available for explicitly configured
isolated tests or demos. The inventory context/max-lives work of PR #1691 has a
different scope; B3 does not rewrite those fixtures or require that PR to merge
first. No component templates, styles, endpoint contracts or other groups'
modules change in this follow-up.
