# Roadmap portion of audit #1332

Issue: https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/1332
Base: develop d9575654a. This change addresses only the three Roadmap findings.

- Badge catalog uses a port resource. The HTTP adapter implements it with
  HttpGenericService.resource and maps the existing envelope/domain types.
  Course and role changes cancel obsolete reads; students never request the catalog.
  Successful writes and retry reload the resource. Writes remain Observables.
- Inventory uses a port resource backed by httpResource in the HTTP adapter.
  The course query parameter is reactive; missing course and nonstudent sessions
  disable the query. HTTP and intercepted ApiError statuses retain safe error copy.
- Clone destinations reuse CoursesService.getMyCohortsResource without modifying
  Courses. The resource is created only when the dialog opens, destroyed on close,
  and reloadable on failure. Archived courses remain excluded, and the existing
  first-page size of 100 is retained. This is not a claim of complete pagination.
  Safe diagnostic metadata and session-specific recovery are preserved.

The in-memory ports use rxResource to preserve the mock/demo providers. Production
HTTP queries use httpResource; existing Observable methods remain for consumers
outside this audit. No shared/core, Courses, Challenges or backend files change.

## Validation

The original audit passed nine focused files (164 tests). Initial student inventory
loading and its empty-items state were confirmed visually. Static checks covered
TypeScript, Angular templates, changed-file lint/format, tokens/UI kit and UI review.

## Follow-up to 2026-P4-FE/2026-PIV-TPI-FE#1473

The follow-up starts from develop 6f918b928. Before the latest review corrections,
three focused files passed (99 tests), and full verify completed with local-verify
success on commit 1f21cd7285dc2874387733b87ccab4429199a357. That evidence applies to
that commit, not automatically to subsequent corrections.

Review corrections in 2026-P4-FE/2026-PIV-TPI-FE#1490:

- Only explicit badge retry reopens the Roadmap store to recover node options.
  Ordinary catalog reloads after writes or a 404 do not reload the graph.
  Initial loading and retry share the same course/student guard.
- Cancel, drawer openChange (including X/Escape) and successful cloning call the
  same synchronous close method. It destroys and clears the destination resource
  immediately; closing and reopening in one tick cannot reuse the old request.
- Regression tests cover guarded retries, catalog-only reload, both close routes
  followed by immediate reopening, and cleanup after successful cloning.

## Confirmed review-fix evidence

Commit a5a6754e1561e20c9f0dfe13ea01460ca78d1e18:

- Human runtime run: two files, 100 tests passed, duration 26.60 seconds.
- Focused TypeScript and Angular template compilation passed.
- Changed-file ESLint, Prettier and UI kit checks passed.
- UI review found no new suggestions in changed lines.
- The normal pre-push full verify passed: lint had zero errors (160 warnings),
  formatting, overlay-focus coverage, back links, tokens, UI kit and commits passed.
- Push completed and GitHub local-verify was confirmed as success on that commit.

The repository's current verify script runs lint:all and check:commits; it does not
run Angular tests. The 100-test result above is separate evidence supplied by the
human, not an inferred result from the hook banner.

## Recovery and lifetime contract

| Trigger                                        | Catalog                         | Roadmap nodes                                   | Destination-course query                         |
| ---------------------------------------------- | ------------------------------- | ----------------------------------------------- | ------------------------------------------------ |
| Open badge page as teacher with a course       | Resource loads                  | Store opens                                     | Not created                                      |
| Change badge course/role                       | Resource follows its parameters | Guarded store opening                           | Not created                                      |
| Badge create/edit/delete or 404 reconciliation | Catalog reloads                 | No extra store opening                          | Not created                                      |
| Explicit badge retry                           | Catalog reloads                 | Store opens only for a nonstudent with a course | Not created                                      |
| Open clone drawer                              | Unchanged                       | Unchanged                                       | Created lazily                                   |
| Retry destination loading                      | Unchanged                       | Unchanged                                       | Existing resource reloads                        |
| Cancel, X or Escape                            | Unchanged                       | Unchanged                                       | Destroyed and cleared synchronously              |
| Successful clone without unlinked items        | Unchanged                       | Unchanged                                       | Same synchronous close path                      |
| Successful clone with unlinked items           | Unchanged                       | Unchanged                                       | Drawer stays open to show the result             |
| Close then reopen before rendering             | Unchanged                       | Unchanged                                       | Old request cancelled; a new resource is created |

The drawer binds open as an input and handles openChange explicitly. Its X and
Escape actions therefore reach the host's single close method without waiting for
an effect to observe an intermediate false state. Programmatic success and Cancel
use that same method. Repeated closing sees an undefined resource, so an already
cleared query is not destroyed again.

## Additional regression coverage

The added tests exercise the real drawer close button and document Escape event,
then reopen before rendering and require a fresh destination request. Another test
navigates from a valid badge course to a route without an id and verifies that retry
does not reuse the previous course. The human rerun including these additions passed
two files and all 103 tests in 17.68 seconds. Focused TypeScript, changed-file ESLint,
Prettier and UI kit checks also passed for the additional coverage.

No production build or complete browser accessibility pass is claimed here.
The DOM Escape/button regressions do not replace a manual screen-reader or focus
review. No changes to shared/core, Courses, Challenges or other groups are needed.
