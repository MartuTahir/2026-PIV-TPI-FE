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

The updated runtime tests and full verify must be rerun for these corrections.
No production build or complete browser accessibility pass is claimed here.
