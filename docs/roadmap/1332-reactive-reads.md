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

Regression tests cover stale-read cancellation, route reuse, disabled queries,
reload and closing/reopening clone destinations. Angular tests are run by the human
with a 3072 MB Node heap. Results remain pending until their output is received.
No production build or full-project verification is claimed by this document.

Static checks passed: focused Angular template compilation, TypeScript for all five affected specs, changed-file ESLint, Prettier, token/UI kit checks and UI review (kit 0.12.0, no new findings). Runtime tests and full verify remain pending.

Human test run: 163 passed, one BDD assertion expected the refresh GET synchronously after the POST. Updated that scenario to synchronize Angular with TestBed.tick() before asserting the resource request; its rerun is pending.

## PR preparation

Updated to origin/develop d1ee3fc98. Preserved its HttpGenericService inventory
migration and implemented the resource through that service. Only Roadmap files
and this document are changed. The prior human run had 163 passing tests; the BDD
rerun passed all three tests after awaiting the reactive refresh. Initial student
inventory loading and its empty-items state were confirmed visually. These results
precede this integration, so the focal suites need a rerun on this base. Full verify,
remote local-verify status and CI build remain pending for the PR.

## Follow-up to merged PR #1473

The badge retry/refresh again opens the Roadmap store so the form can recover its
node options as well as the catalog. Student and missing-course guards are kept.
Clone query cleanup is owned solely by the close-state effect, including Cancel,
drawer closing and the successful-clone path. Regressions cover retrying both reads
and cancellation/reopening through both Cancel and the drawer state.
This follow-up starts from develop 6f918b928. Its focused runtime tests are pending.

Human focused rerun on this follow-up: 3 test files, 99 tests passed. TypeScript/templates, changed-file lint/format and UI review passed. Full verify and push remain for the human.
