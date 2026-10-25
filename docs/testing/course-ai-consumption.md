# Course AI usage and student budgets

The professor view is available at `/courses/:cohortId/ai-consumption`, through the **IA / AI** tab next to course settings. The tab and page are hidden unless Courses explicitly reports `aiEnabled: true`. Students do not see the tab. Existing cohort membership and professor guards still apply; backend authorization remains authoritative. Direct links wait for the requested cohort to finish loading and redirect to General when its AI flag is false or unspecified; a previous cohort never decides access.

## Approved interface

- Cohort lifetime budget: total, estimated consumed and available to allocate. Available to allocate is not the students' remaining usable balance.
- Inclusive UTC range, up to 366 days, for usage by feature and the always-visible provider breakdown.
- Named student rows only; no card mode, selection checkbox or timeseries. Search ignores case and accents across the loaded roster; the progress notice makes an incomplete roster explicit. Once loading finishes, it covers the whole cohort. Numeric columns sort highest first, then lowest, using exact decimal ranks for the ten visible rows in dedicated `allocatedRank`/`consumedRank`/`remainingRank` keys and the kit's accessible sort state. Original decimal strings and unknown amounts are preserved. Filtering and sorting apply to the entire roster before taking a page; the kit and external pager share `pageSize = 10`, so only one pager is visible.
- Ten students per page, translated pager, focus return to the heading and an announced range.
- Amount errors belong to their input and receive focus; section load errors use the shared error state and offer retry. Help uses the shared `app-help-hint` with the approved three-step definitions. Field help comes from the reviewed UI and the allocation/top-up contracts; Spanish and English texts were approved through this task's preview review.
- A read-only professor can consult data. Eligibility and display names reuse the Courses helpers `isParticipantActive` and `getParticipantDisplayName`. Active membership includes normalized ACTIVE, VALIDATED, CONFIRMED and ENROLLED states. Inactive students retain history but cannot receive new assignments; their disabled row action explains why. Allocations whose student ID is absent from the current roster remain visible as read-only history with a warning. They still count in the pool and never join mass writes; missing membership is not inferred from an allocation record.

## Real endpoints

All requests use `HttpGenericService` and the gateway session. No example cohort IDs, invented identity headers or ADMIN usage routes are used by this page.

| Action                                                              | Endpoint under `/api/llm/courses/{cohortId}`   |
| ------------------------------------------------------------------- | ---------------------------------------------- |
| Summary                                                             | GET `/ai-consumption`                          |
| Usage by feature                                                    | GET `/ai-consumption/domains`                  |
| Cohort budget                                                       | GET `/ai-budget`                               |
| Existing allocations                                                | GET `/ai-budget/students`                      |
| Replace one allocation                                              | PUT `/ai-budget/students/{studentId}`          |
| Set one amount for all active students                              | POST `/ai-budget/students/bulk`                |
| Add funds to one active student as part of the all-students command | POST `/ai-budget/students/{studentId}/top-ups` |

Courses supplies the paginated roster at `/api/course/course-cohorts/{cohortId}/participants?role=STUDENT`. The current LLM budget endpoint returns only allocated students and UUIDs, without names or `page`, `size`, `q` or `sort`. The backend controller and OpenAPI were checked at `tpi-llm` develop `6f6887271`; silently adding those query parameters would not implement server pagination.

The audit's bounded-concurrency fallback is implemented with Angular `rxResource`, because this read composes multiple HTTP responses. Single-request summaries, domains, budgets and assignments retain `HttpGenericService.resource()` / `httpResource`. There is no manual subscription, promise bridge, `firstValueFrom` or hand-built abort listener in the roster loader. After the first page establishes the count, at most four remaining pages run concurrently. Native resource cancellation unsubscribes active HTTP requests and prevents queued requests from starting when the cohort changes or the view is destroyed.

Valid pages become visible progressively in deterministic backend page order, even when requests finish out of order. Later page failures retain successful rows, show a translated partial-data notice with retry, and disable every allocation until completeness is established. A missing-page student is never classified as historical. First-page HTTP errors remain resource errors. Changed pagination metadata, missing students and duplicates cannot produce a complete snapshot. An explicit retry obtains a fresh roster; there is no automatic retry loop.

The view receives a `CourseAiRoster` snapshot with students, expected count, pending/failed pages and completeness, rather than falsifying a paginated response as one giant page. Local search and global monetary ordering remain necessary for the current contracts. Only ten visible rows are ranked for the kit. **This fallback still reads the full roster and retains client pagination**; eliminating that work requires a joined backend endpoint with names, membership, budgets, pagination, search and sorting. Mass commands must retain whole-cohort semantics independently of the visible page.

`Fijar monto a todos` replaces the total allocation uniformly and uses the atomic bulk endpoint. It is capped at the backend limit of 500 active students. `COURSE_AI_BULK_LIMIT` names this contract constraint; see the bulk operation description and `BulkAllocationInput` in the [LLM OpenAPI contract](https://github.com/2026-P4-BE/tpi-llm/blob/6bd6664bbdf138a834859c149bf4b77b7ad9edf1/docs/contracts/llm-service.openapi.yaml#L2554). The UI also uses that cap for a single top-up run; top-ups themselves remain individual commands.

`Sumar saldo a todos` uses true financial top-up commands with `amount_usd`, a reason and a UUID per student. It does not read an old amount and guess a replacement total. There is no atomic bulk-top-up endpoint: requests have concurrency three and return individual outcomes. Confirmed top-ups are retained; the screen reports confirmed/pending counts and retries only pending students with their original keys while the operation remains mounted. Closing the editor preserves a visible pending-operation notice and changes the action to Resume. Reopening restores the original amount and shows progress before confirmation. Changing that amount or recipient set is blocked while a run remains pending, preventing a second intent from replacing uncertain credits. The help explicitly explains partial results. Reloading/leaving the screen does not constitute a guarantee that an in-flight write did not happen; check backend records before beginning a new operation after an uncertain interruption.

The professor budget and allocation endpoints are defined in the same [versioned LLM OpenAPI contract](https://github.com/2026-P4-BE/tpi-llm/blob/6bd6664bbdf138a834859c149bf4b77b7ad9edf1/docs/contracts/llm-service.openapi.yaml#L2499); top-ups have their own [operation](https://github.com/2026-P4-BE/tpi-llm/blob/6bd6664bbdf138a834859c149bf4b77b7ad9edf1/docs/contracts/llm-service.openapi.yaml#L2622). These operations authorize active teachers with the corresponding course permissions, independently of the admin endpoints. The deployed LLM version must expose `/top-ups`. Reports alone, an informative enforcement marker or the earlier reporting PR do not prove that this financial API is deployed. A missing or unavailable endpoint is reported as a failure; it is not simulated and there is no unsafe fallback to guessed absolute writes.

Money remains decimal text. Inputs accept up to four decimals; consumption/minimum comparisons preserve reported precision. The backend enforces available cohort capacity, active membership, minimum amounts and idempotency. A 409 with `budget_exceeded` explains insufficient capacity; an idempotency conflict asks the professor to review the operation result, and an unrecognized 409 remains a generic conflict rather than a misleading budget error.

Changing cohorts clears editor feedback and selection state and ignores late results from the previous cohort. Query errors are never interpreted as zero usage or an empty successful roster.

## Focused local validation

```sh
npm test -- --include="src/app/features/courses/data-access/course-ai-consumption*.spec.ts" --include="src/app/features/courses/data-access/cohort-ai-enabled.guard.spec.ts" --include="src/app/features/courses/pages/cohort-ai-consumption-page/*.spec.ts" --include="src/app/features/courses/ui/cohort-professor-nav/*.spec.ts" --include="src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.spec.ts" --include="src/app/features/courses/courses.routes.spec.ts" --include="src/app/core/i18n/dictionaries.spec.ts"
npm run check:fast
```

The regression specs use controlled HTTP/resources. They include actual clicks on the UI-kit sortable headers, decimal values beyond floating-point precision, sorting across pages, partial-credit cancellation/resumption, off-roster history, date-error focus and asynchronous AI route access.

Local integration was also exercised against isolated Courses and LLM services through the Angular proxy: reads, individual assignment, idempotent retry, individual top-up and an atomic allocation to 12 students. Courses returned VALIDATED memberships. Those local checks use test data and do not certify a production deployment or the production gateway configuration.

For the previously published head `582ae165`, the author ran `npm run verify`; its `local-verify` status refers to that tree. A later code change requires fresh validation for its own tree. Focused checks while editing are not equivalent to full verify or CI. Production endpoint availability, actual gateway authorization and coverage above 90% must not be inferred from the local regression suite; no coverage measurement was produced by these checks. Before merging, check the current commit's verification and build statuses separately.

The local `.angular/ai-consumption-preview/` is an ignored visual experiment. Its bootstrap, sample names, mock balances and translations are not production deliverables. The approved interface is implemented in `src/app/features/courses/pages/cohort-ai-consumption-page/`.

## Consumption and Credits sections (PR #1442)

This page is now the **Consumption** section of the course AI area, next to **Credits**. Its allocation, top-up, permission and validation logic is unchanged; the template order changed (period filter and cost first, then features, evolution, spend per student, providers in a disclosure, and the cumulative budget with the student budgets). See `course-ai-credits.md`, section _Consumption and Credits sections_, for what each section shows, its endpoints and the pending credit-denominated administration.

## Roster audit regression checks

```sh
npm test -- --include="src/app/features/courses/data-access/course-ai-consumption.service.spec.ts" --include="src/app/features/courses/data-access/course-ai-consumption.models.spec.ts" --include="src/app/features/courses/pages/cohort-ai-consumption-page/cohort-ai-consumption-page.component.spec.ts" --include="src/app/core/i18n/dictionaries.spec.ts"
```

The focused checks cover the four-request bound, out-of-order completion, cancellation of active and queued pages, first-page failures, later partial failures, duplicate/missing rows, changed pagination, empty cohorts and retry. Page regressions preserve monetary sorting across pages, active-membership rules, historical allocations, bulk limits and idempotent financial operations, while checking that incomplete rosters cannot submit writes. No production reads or writes are part of this validation.

UI review with kit 0.12.0 found zero harness blockers. Existing scanner suggestions were checked against the approved screen: `HelpHint`/error-state titles are semantic inputs rather than native title tooltips; primary actions belong to separate zones; the visible row action and row-only layout are intentional; course-tab width follows its parent; loading/error/empty states already exist. The added partial-data state uses a kit callout with a translated retry button. No new colors, styles, overlays or help definitions were introduced. A live screen-reader, mobile or zoom pass has not been performed for this change.

### Audit-fix validation result (2026-10-24)

On branch `fix/cohort-ai-roster-loading`, created from frontend develop `288cac245`, the final service/page run passed 89 tests in two files. The unchanged model and dictionary specs passed in the preceding scoped run. Only adjusted specs were repeated. Scoped `check:fast`, formatting, UI-kit review and `git diff --check` passed. The native resource regression explicitly verifies that the first page is available while later HTTP requests remain pending.

An explicit roster retry returns the table to its first page while preserving search and sort. No production request, backend modification, full repository test suite, local production build, push or PR creation was performed as part of this fix. Commit hooks remain enabled.
