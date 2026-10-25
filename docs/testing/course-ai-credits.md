# Professor AI credits

## Scope and integration

This increment adds course credits at `/courses/:cohortId/ai-consumption/credits` and student detail at `/courses/:cohortId/ai-consumption/credits/students/:studentId`. Both routes reuse cohort membership, professor and explicitly enabled AI guards. Read-only professors can consult reports. Credit-denominated administration is prepared for authorized professors, with real submission disabled until backend merge and deployment are confirmed.

The existing AI usage/budget screen retains its controls, tables, assignments and top-up behavior. A single Credits action links to the new report. There is no ADMIN slice restructuring.

## Shared prerequisite

This increment is the single source of `src/app/shared/ai-credits/` and of the `aiCredits` translation namespace. Following the PR review, both carry the final student version (opt-in inputs `exactOnlyWhenFractional`, `showInitialization` and `simple`, `hasCreditFraction`, and the student copy), so there are no two diverging copies. Their defaults keep this page's behavior. No student page or student routes are included. The student branch merges after this one and takes these files from develop instead of adding its own.

## Data sources

All reads use HttpGenericService and the real gateway session. No fixture or mock provider is imported by application code. The five professor JSON examples copied from llm-service are test inputs only.

| Surface                                   | GET endpoint below `/api/llm/courses/{cohortId}/ai-consumption/credits` | Fields                                                                                             |
| ----------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Course financial report                   | base                                                                    | `financial.student_accounts`, `balance`, `recorded_totals`, `financial_quality`, `as_of`, `policy` |
| Course physical report                    | base                                                                    | `physical.totals.usage`, `costs`, dynamic `domains`, `timeseries`                                  |
| Confirmed students with records           | `/students`                                                             | `items`, `unconfirmed_candidates`, `next_cursor`, `as_of`                                          |
| Student account and physical activity     | `/students/{studentId}`                                                 | `balance`, `recorded_totals`, `financial_quality`, `availability`, `physical`, `as_of`             |
| Cohort/student movements and reservations | `/history`                                                              | `view`, `items`, `student_id`, `coverage`, `next_cursor`, `as_of`                                  |

Names come from the existing Courses roster loader and its display-name helper. A failed roster query shows an explicit name-unavailable warning, never a fabricated identity. The credit list is not a full enrollment list: students without financial or physical records may be absent. Unconfirmed candidates are omitted by the backend and never shown by ID.

## Presentation and state

- Financial amounts remain decimal strings. The UI groups digits and shows reported credits, exact credit detail and USD without monetary conversion, addition or rounding.
- The current financial balance is independent of activity dates. Top-ups and adjustments are already included and are not added a second time.
- Physical cost is distinct from student charges. Institutional moderation/evaluation costs may exist without a student debit. Unknown costs/tokens show the reported known subtotal labelled incomplete; unknown does not become zero.
- The evolution chart plots known token subtotals only, explicitly labelled as potentially incomplete. Period detail retains exact USD and completeness. Only periods returned by the backend are shown; gaps are not synthesized.
- All backend domains are retained, including null and future keys. Labels have a safe fallback.
- Cohort and student history separate MOVEMENTS from RESERVATIONS. NOT_POSTED is never shown as a debit. Original, currently held and recorded released amounts remain distinct. A null release is not reconstructed.
- Opaque cursor paging uses Ver mas/Load more, including after an empty candidate page. There is no invented total or client page number. The last response timestamp is shown independently for each stream.
- Context changes cancel stale queries and reset records/cursors. Permission denials clear stored rows. Temporary continuation errors retain observed records and retry the same cursor; 422 retries restart at the first page.
- Both dates must form a valid inclusive UTC range of at most 366 days. Default dates are left to the backend. Granularity applies to physical summaries, not history.
- Empty/uninitialized accounts, disabled course AI, initial loading, continuation loading, unknown evidence, debt and server errors are distinct. Error copy follows HTTP status and never prints backend detail/title. 401/403 offer no misleading retry.

## Validation

Focused test and harness results are recorded at delivery. A focused pass does not certify the full repository verify gate, production deployment, coverage or deployed E2E. Real read checks must use an authorized professor enrolled in an AI-enabled course; a 403 is not an empty report. No remote course, enrollment, pricing or budget configuration is changed by this implementation.

### Local evidence (2026-10-24)

- `tsc --noEmit --project tsconfig.app.json` passed. The initial implementation suite passed all 167 tests across 19 spec files: contracts and casing, four GET endpoints, cursor continuation/reset/retry, both page containers, the three domain UI components, shared Student components, translations, route guards and regression of the existing consumption/budget page. It includes real Angular HTTP testing and actual kit components; fixtures are confined to specs.
- `check-fast` on all changed and untracked source files passed ESLint, Stylelint, Prettier, UI-kit usage and design-token checks, without altering rules or baselines.
- Impeccable `detect` returned no findings for the five new page/UI directories. Repository `ui-review --pr --json` reported no regressions. Its seven UI-058 suggestions are false positives: `[title]` is a visible heading input on `app-error-state` or `app-credit-token-usage`, not a native HTML tooltip. Replacing these with tooltips would remove visible headings.
- The shared dependency files and `aiCredits` dictionaries match Student. Professor JSON fixtures match backend examples verbatim. No existing translation namespace was changed.
- The installed Angular 22 resource implementation does not abort an in-flight loader when its query becomes undefined. The new containers/store explicitly clear their resources when session/cohort/student context disappears. Regression tests require cancellation and stability after logout and removal of the student parameter; they do not raise timeouts.

### Real-server manual flow

1. Start the front with the approved external proxy to `https://aulaquest.marketplace-utn.tech`.
2. Sign in as a professor authorized for a cohort with `ai_enabled: true`. Open its existing AI consumption page and follow Credits.
3. Confirm summary/student/history GET requests use the gateway, dates and the selected granularity. Verify physical costs are distinct from student charges, and compare the displayed exact amounts with the response.
4. Apply a valid UTC period, try an invalid/reversed period (no request), and clear dates. Open a student and verify its detail/history are filtered to that student.
5. Switch list/cards and MOVEMENTS/RESERVATIONS. Follow every available Load more cursor, including an empty candidate page. Temporary continuation errors must keep observed rows; a permission denial must clear them.
6. Check keyboard focus, chart/table alternatives, narrow screens and 200% zoom in both supported appearances.

The initial validation used Profesor 3, whose authorized cohort had AI disabled. In the subsequent visual pass, the user signed in as Profesor 1 and opened the real Progamacion III credit report and student detail. Both reports rendered gateway data. Keyboard arrow navigation between sections, empty history and the student links were checked. The roster-name request still fails, so the explicit name-unavailable state remains visible; this UI change does not modify that service. Narrow-screen, 200% zoom and assistive-technology checks remain pending. No flags, enrollment, budgets or other server data were changed. Full repository `npm run verify` and coverage remain separate pending gates before declaring a PR ready.

### Unified activity filters

Overview remains the current financial balance. Activity now owns one view selector (tokens/costs, credit movements or credit reservations) and one shared date form. Granularity is shown only for tokens/costs. The separate History tab and the nested movement/reservation tabs have been removed. Changing the view preserves the selected dates; changing the history view still restarts its opaque cursor through the existing store.

The token report has one disclosed breakdown and one table, selected by functionality or period. The compact period chart is shown only with the period breakdown. Reported tokens are labelled plainly; a partial known subtotal is never treated as the complete total. Reservations are explained as held credits for pending requests, separately from posted consumption. No money is combined or recalculated, no endpoint or shared Student source is changed.

The existing credit projections remain separate: tokens describe AI usage and reservations describe held credits. Combining their controls does not add reservations to consumption or equate tokens with charged credits. In-page selectors use the installed GenericSelect; page navigation retains GenericTabs and has no nested history tabs.

The balance grid retains four/two/one columns according to screen width. The chart uses the kit height input (280 px) inside a centered responsive frame capped at 42 rem. Disclosure content has token-based vertical spacing. UI-review UI-071 recommends a page max-width; the higher-precedence ui-standardization skill explicitly forbids it on page roots, so the shell continues to own page width.

Latest unified-filter verification: 19 tests passed across the two page containers, both changed UI components and dictionaries (five spec files). They cover the common date range, server history-view parameters, cursor restart, unchanged current balance, a single breakdown table and the absence of nested history tabs. The broader run had 168 passes and one assertion still expecting the previous read-only wording; that assertion was corrected and passed in the focused rerun. The source compiler passed. Full repository verify was not run.

### Updated develop baseline

The user authorized updating the feature from origin/develop. The checkout advanced directly to d5065ddfe, without a merge commit. All 59 pending files were backed up outside the repository and in a retained stash, then restored without conflicts. Existing upstream translations and both Credit namespaces were checked after restoration. No feature commit or push was created.

Dependencies were installed with Node 24.22.1; the installed institutional kit is 0.11.1. The professor specs now use the repository disclosure helpers rather than native details/summary markup. Application TypeScript checking passed and all 20 tests across six focused spec files passed on this baseline. The updated verify command runs lint:all and check:commits; it no longer includes local test execution.

## Student-first layout and automatic refresh

- The course opens on Students. Columns separate period AI cost (USD), accumulated consumed credits, current available credits and the server availability state. The course financial aggregate is a collapsed secondary section.
- Student details open on Features. A single selector switches Features, Evolution, Credit movements and Reservations; all use the same applied date range. Only Evolution shows granularity. No charged-credits aggregate per domain is derived from model cost.
- Current balance overview shows consumed and available credits. Allocations, exact precision and accumulated movements remain in disclosures. A nonzero held amount stays visible. Input/output tokens and evidence counters are secondary; incomplete/estimated/pending evidence remains flagged.
- Both credit pages re-read current summaries every 30 seconds while visible and on tab return. Existing content stays visible during refresh; a transient error keeps the previous snapshot with its observation time. Unauthorized responses hide it. Timer/listener cleanup occurs on page destruction.
- Course student refresh replays the loaded page window from the first page with fresh opaque cursors and replaces it atomically only on complete success. It neither adds displayed monetary values nor resets filters/view selection. Continuation uses the fresh next cursor.
- Movement/reservation history is not polled while reading. Re-entering that view restarts its first page; reading older pages stays uninterrupted.
- No backend, general course settings, participant management, or existing budget UI behavior is changed.

## Consumption and Credits sections

Follows the UX review of PR #1442 (`pr-1442-ai-consumption-credits-ux-review.md`) and the integration notes of the llm-service team. It replaces the earlier spend-first course view: spending moved to Consumption and Credits now shows credits only.

The course AI area has two sibling routed sections, linked by `app-course-ai-section-nav` (the kit's `GenericNavTabs`): **Consumption** (`/courses/:cohortId/ai-consumption`, the default entry from the course menu) and **Credits** (`/courses/:cohortId/ai-consumption/credits`; deep links keep working). The former Credits button and the back link were removed. The student detail (`.../credits/students/:studentId`) is unchanged and keeps its back link to Credits.

### Consumption — what the AI usage costs

| Region (in order)      | Shows                                                                                                                                                                                                                                                                           | Source                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Period filter          | Always visible next to the section title (no disclosure); the applied range is written out as `dd/mm/yyyy` UTC days. Default: the current month. It drives everything below except the budget.                                                                                  | —                                                                                                |
| Period cost            | Estimated cost of the period in USD, as the strongest figure.                                                                                                                                                                                                                   | llm-service `GET /courses/{id}/ai-consumption` (`costUsd`)                                       |
| Consumption by feature | Calls and estimated cost per feature.                                                                                                                                                                                                                                           | llm-service `GET /courses/{id}/ai-consumption/domains`                                           |
| Evolution              | Physical cost and tokens per day/week/month for the same range; changing granularity reloads only this report.                                                                                                                                                                  | llm-service `GET /courses/{id}/ai-consumption/credits` (`physical.timeseries`)                   |
| Spend per student      | Period cost in USD and the two most expensive features with recorded use ("+N" for the rest), in the shared student table (below). Roster students without usage show "No AI use in the period" and sort last. The name opens the student detail in Credits. No credit columns. | llm-service `GET /courses/{id}/ai-consumption/credits/students` (`physical`); names from Courses |
| Providers              | Technical provider detail, behind a disclosure.                                                                                                                                                                                                                                 | llm-service `GET /courses/{id}/ai-consumption` (`providers`)                                     |

Consumption is read-only. Its allocation UI and lifetime USD budget reads were removed; administration belongs exclusively to Credits. Provider detail is a visible kit section while issue #265 is open.

### Credits — balances and administration

| Region              | Shows                                                                                                                                                                                                                                                                                                                                                                                                                 | Source                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Course credits      | Allocated, consumed and available credits of all student accounts as reported by the backend (no addition in the browser). Reserved credits are secondary, in a disclosure that explains them and the conceptual equation _Available = Allocated − Consumed − Reserved_ (computed by the backend with exact amounts; the shown whole numbers may not add up). Debt and commitment shortfall appear only when nonzero. | llm-service `GET /courses/{id}/ai-consumption/credits` (`financial.balance`) |
| Credits per student | Student, allocated, consumed and available credits, and a status column only when some student needs it, in the shared student table (below). The name opens the detail.                                                                                                                                                                                                                                              | llm-service `.../credits/students`; names and roster from Courses            |

**Shared student table (Spend and Credits per student):** it looks and works like the student budget table, so a course of 150 students fits in the same space: name search above, sortable columns (name A to Z first; amounts highest first, compared as decimal strings, never as numbers; students without records last in both directions) and pages of 10 with "Showing 1–10 of N". To search and sort over everyone, every cursor page is read on its own (`limit=100`, so 150 students are two requests) before the table appears; there is no "Load more". A temporary error on a later page keeps the loaded rows with a retry notice.

There is no period filter: balances are current and do not depend on dates. No USD summary competes with the balances.

**Student states, never turned into zero:** a row with backend records shows the reported credits; its status says _Debt_, a limiting availability (_Insufficient balance_, _Account not initialized_, _Awaiting course budget_) or _Account not initialized_ when the account exists but `initialization_status` is not `READY`. A roster student without any llm-service record is listed as _No AI records_ with "—" values, and the table appears only once every credit page is loaded, so a student on a page not loaded yet is never shown as without records. Rows are keyed by student id: a student is never duplicated, the cohort comes from the route, and students with consumption but no allocation still come from the backend list. A visible zero is not a block: admission is decided by the backend.

### Units and evidence

- **Physical tokens and cost (USD)** describe model usage and appear only in Consumption and in the student detail; institutional features (moderation, evaluation) can have tokens and cost without any student charge.
- **Credits** are the student budget charged by the backend; they appear only in Credits. Nothing converts USD to credits or adds physical and financial amounts.
- USD uses one format everywhere (`formatUsd`, every significant decimal, never rounded to zero). An unknown total shows its known subtotal marked incomplete; null is never zero.
- Feature names come from the AI consumption labels (`domainLabel`) on both sections; an unknown key is shown as "Otro dominio" (Other domain), as in AI consumption.

### Errors and stale data

Credits keeps the last summary of the same query during a refresh or a temporary failure, with an inline notice and its observation time; 401/403 hide it. Changing course or identity clears the previous context. 503 shows temporary unavailability without values; 422 restarts cursors. Credit pages re-read every 30 seconds while visible and on tab return, at most once per 15 seconds.

### Credit administration: prepared, submission disabled

The backend handoff specifies credit-writing commands on the cohort AI budget:

- PUT `/courses/{cohort}/ai-budget/students/{student}/credit-allocation`: replace the absolute allocation.
- POST `/courses/{cohort}/ai-budget/students/bulk/credit-allocation`: atomically replace every selected allocation.
- POST `/courses/{cohort}/ai-budget/students/{student}/top-ups/credits`: increment one allocation.

All requests carry `credits` as a canonical positive integer string, multiple of 10, and a reason.
Bulk requests also carry `student_ids`. Nothing converts credits to USD or calculates a balance in
the frontend. Monetary history at the historical `students/{student}/credits` route is not used.

The professor chooses an active student through a searchable kit control or chooses all active
students for absolute allocation. A top-up is individual: the handoff supplies no bulk top-up API.
A complete roster, matching course/session context and write permission are required. Confirmation
freezes the reviewed command; changed recipients or amounts require another review. Repeated clicks
are blocked while saving. Successful commands invalidate the credit summary and student GETs,
including reads that started before the write.

Idempotency keys are UUIDs retained by a root service for the same uncertain command across page
navigation. The fingerprint includes identity, cohort, recipients, mode, credits and reason. Success
retires that key; the next action gets another. Keys are not persisted across a browser reload.

`COURSE_CREDIT_WRITES_ENABLED` defaults to false in both the form and command service. Fixtures can
override it. Do not enable it until the writing backend is merged and deployed and its final contract
is confirmed. The supplied branch was not found on the canonical backend remote during this review.
No real budget mutation was sent as part of browser validation.

### Disclosure workaround

[UI-kit issue #265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) tracks direct chevron
clicks and inherited nested-arrow state. Until the library is fixed, activity filters are visible
kit sections. Exact balance and accumulated movements use sibling GenericTabs panels with explicit
ARIA associations and keyboard navigation, avoiding nested disclosure arrows. USD in the financial
detail is the backend-reported secondary reference, never a frontend conversion.

### Current validation

The focused IA/credit suite passed 72 tests in 14 files. Full repository verify is separately
reported in `docs/review/pr-1442-professor-ia-implementation.md`; historical checks above do not
certify the current tree. The course and activity tables clamp pagination after a shrinking refresh,
and a progressively incomplete roster remains visible with a retry notice and blocks administration.
