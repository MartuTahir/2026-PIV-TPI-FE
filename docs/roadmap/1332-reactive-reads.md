# Reactive reads and recovery in Roadmap

Scope: the Roadmap portion of 2026-P4-FE/2026-PIV-TPI-FE#1332 and the follow-up
2026-P4-FE/2026-PIV-TPI-FE#1490. Other teams' findings remain outside this change.

## Read boundaries

- The badge catalog uses a data-port resource. The HTTP adapter uses
  HttpGenericService.resource; in-memory adapters use rxResource.
- Student inventory uses an HTTP-backed port resource. Its course query parameter
  is reactive; missing courses and nonstudent sessions disable the query.
- Clone destinations reuse CoursesService.getMyCohortsResource. The query is lazy,
  excludes archived courses and retains the existing first-page limit of 100.
  This is not complete destination pagination.
- Mutations remain Observables. API endpoints and payload contracts are unchanged.

## Recovery and lifetime contract

| Trigger                                     | Catalog                               | Roadmap nodes                                 | Destination courses                         |
| ------------------------------------------- | ------------------------------------- | --------------------------------------------- | ------------------------------------------- |
| Open badge page as nonstudent with a course | Resource loads                        | Store opens                                   | Not created                                 |
| Course or role changes                      | Resource follows parameters           | Guarded store opening                         | Unchanged                                   |
| Badge mutation or 404 reconciliation        | Catalog reloads                       | No additional graph read                      | Unchanged                                   |
| Explicit retry                              | Reload only if failed and not loading | Reopen only on error, with course/role guards | Unchanged                                   |
| Only node options fail                      | Catalog stays visible                 | Dedicated warning and retry button            | Unchanged                                   |
| Node retry in flight                        | Catalog stays visible                 | Labelled loading state replaces warning       | Unchanged                                   |
| Open clone drawer                           | Unchanged                             | Unchanged                                     | Created lazily                              |
| Retry destination loading                   | Unchanged                             | Unchanged                                     | Existing resource reloads                   |
| Cancel, X or Escape                         | Unchanged                             | Unchanged                                     | Destroyed and cleared synchronously         |
| Successful clone without unlinked items     | Unchanged                             | Unchanged                                     | Same synchronous close path                 |
| Successful clone with unlinked items        | Unchanged                             | Unchanged                                     | Drawer stays open to show results           |
| Close and reopen before rendering           | Unchanged                             | Unchanged                                     | Old request cancelled; new resource created |

The drawer binds open as an input and handles openChange explicitly. X and Escape,
Cancel and successful cloning reach closeClone(), the single cleanup owner.
No effect must observe an intermediate closed state. Repeated closing sees an
undefined resource and does not destroy it again.

## Concurrency and safe errors

Angular Resource/httpResource and rxResource own request identity and cancellation.
A changed course cancels obsolete reads; their late success or failure cannot
replace the current course's state. RoadmapStore separately uses its existing
reloadSeq and subscription cancellation mechanism.

Angular retains a previous error during resource reload. Loading has priority in
the presentation, and retry checks isLoading to avoid repeating an in-flight read.
The catalog is never reloaded merely to recover failed node options.

Server error text is not shown to the user. Session-specific recovery and safe
error metadata remain available. The node warning and loading label are translated
in es/en and use UI-kit components with status/loading semantics.

## Regression coverage

Tests exercise error -> loading -> success, disabled queries, route reuse, late
responses after course changes and duplicate retries. The node-only recovery test
clicks the rendered button while the catalog stays visible. Clone tests cover
Cancel, actual X/Escape, successful cloning and immediate reopening.

Runtime results, commit-specific checks and CI limitations belong in the PR body,
not this durable contract. DOM regressions do not replace manual keyboard and
screen-reader review.
