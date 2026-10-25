# Professor course AI consumption

## Current scope (2026-10-25)

The professor course IA entry opens Consumption at `/courses/:cohortId/ai-consumption`.
Consumption is read-only. It groups the applied date range, estimated period cost, feature usage,
evolution, spend per student and provider detail. The same applied range drives these reports.
An invalid draft range leaves the applied query unchanged.

Allocation and top-up forms belong exclusively to Credits. Consumption no longer reads the
lifetime USD budget or student USD allocations to administer them. The existing monetary service
methods and root top-up store are legacy data-access code, not a fallback for credit writes.

## Data and presentation

- Costs and physical token evidence come from the backend, never from credit conversion.
- Courses supplies names. Missing usage is distinct from a reported zero.
- Name search, exact decimal sorting and pagination cover all loaded students.
- When the roster/report shrinks after refresh, the current page is clamped to a valid page.
- Errors never become an empty successful result or expose raw backend detail.
- Provider detail uses a visible kit section while UI-kit issue #265 remains open.

## Validation

The focused professor IA suite covers reporting, credit commands, course/student containers,
financial/physical/history presentation, cursor state and both translation dictionaries.
The current run passed 72 tests in 14 files. No real allocation or top-up was sent.

The repository-wide test compilation and full verify encounter existing Golden Set Runs spec
errors: removed `CalibrationRunsService.getRun` and attempts to write the read-only
`selectedRun` signal. These files were not modified in this scope. See the implementation report
in `docs/review/pr-1442-professor-ia-implementation.md` for the final gate status.

No local production build is run, as required by AGENTS.md. The development server uses the
real community gateway proxy; fixture tests do not certify production authorization or deployment.
