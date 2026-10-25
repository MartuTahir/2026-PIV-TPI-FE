# Professor AI credits

## Scope and integration

This increment adds read-only course credits at `/courses/:cohortId/ai-consumption/credits` and student detail at `/courses/:cohortId/ai-consumption/credits/students/:studentId`. Both routes reuse cohort membership, professor and explicitly enabled AI guards. Read-only professors can consult the reports; no budget mutations are introduced.

The existing AI usage/budget screen retains its controls, tables, assignments and top-up behavior. A single Credits action links to the new report. There is no ADMIN slice restructuring.

## Shared prerequisite

The shared files under `src/app/shared/ai-credits/` and the `aiCredits` translation namespace are copied unchanged from `feature/student-ai-credits` with explicit user authorization. This keeps the professor branch executable while that PR is pending. No student page or student routes are copied, and no merge or cherry-pick was performed. This professor increment merges first and brings the shared base with it; the student branch merges later and, where the shared files differ, keeps its own version (its new inputs are opt-in and keep this page's behavior).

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

## Spend-first course view

The professor's question is how much each student spent and on what, for courses with many students. The Students tab is ordered by that:

1. **Course spend strip:** period cost of the course (an unknown total shows its known subtotal, flagged incomplete), the three features that cost the most with their cost, and one local "updated" time.
2. **Spend per student:** a compact table with a sticky header and its own scroll (max 32 rem), so long lists do not push the page. Rows are ordered by period cost, highest first, comparing the backend's decimal strings digit by digit; nothing is converted to a number or added. Columns: student (a link to the detail; the whole row also opens it), spent (USD), on what (the two most expensive features with recorded use, plus "+N"), and credits consumed. A notice column appears only when some student has debt or an availability that limits them; "no limit" is one course-level line instead of a value repeated on every row.
3. **Name search:** filters the loaded rows by name, ignoring case and accents. It also searches the Courses roster, so a student whose row is not loaded yet (or who has no records) can still be opened directly.
4. Activity (features, evolution, credit movements, reservations) stays in its tab, which now also holds the course credit balance disclosure.

Removed from the Students tab: the coverage paragraph, the unconfirmed-candidates notice, the loaded-count and UTC observation lines (the count is announced to screen readers only), the available-credits column (still in each student's detail), the list/cards toggle and the course balance disclosure.

**Refresh bursts:** some hosts fire `visibilitychange` many times per second. The pages used to re-read everything on each event, which aborted the slow student list (about 4 s on the server) and the roster before they finished, so names never loaded. Both credit pages now share `refreshCourseCreditsAutomatically`: a read every 30 seconds while visible and on tab return, at most once per 15 seconds.
