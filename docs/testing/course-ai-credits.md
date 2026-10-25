# Professor course AI credits

## Product scope and temporary capability withdrawal

The professor IA area opens **Consumption** first. **Credits** contains current student balances, student search and administration drafts. Student details include a link back to the course credit list. Shared credit presentation has a single implementation in src/app/shared/ai-credits; no student routes are introduced here.

This PR deliberately removes the previous working USD allocation and top-up controls. It is a product change, not a behavior-preserving refactor. Their unused data-access methods, models, root top-up store and associated obsolete tests are removed too. There is temporarily no real professor allocation/top-up submission in this area: credit submission remains disabled until the final backend contract is published, merged and deployed. There is no fallback to USD writes.

## Reads and units

All endpoints below are relative to /api/llm/courses/{cohortId}/ai-consumption/credits and use the real gateway session through HttpGenericService:

| Resource | Endpoint              | Purpose                                                   |
| -------- | --------------------- | --------------------------------------------------------- |
| Course   | base                  | Reported financial balance and physical usage             |
| Students | /students             | Cursor-paged student credit and physical reports          |
| Student  | /students/{studentId} | Current account and dated physical usage                  |
| History  | /history              | MOVEMENTS or RESERVATIONS, optionally scoped to a student |

Courses provides names and membership. Pending invitations without accounts do not invalidate a roster page and are excluded from student accounts. A missing IA record is shown as a dash, never a manufactured zero. Names are searchable without accents; exact amounts sort as decimal strings; tables display ten rows per page and clamp the current page when results shrink.

Credit balances are current and independent of the activity range. Physical costs are USD evidence, not student credit charges. All financial values remain exact backend strings: no browser conversion, monetary addition, rounding or reconstructed balance. Course Credits contains no competing USD totals; student physical evidence remains separately labelled.

## State, refresh and errors

- Initial student loading follows opaque cursors (limit 100) to support whole-course search and sorting. Repeated cursors fail visibly instead of leaving an endless loading state.
- Automatic refresh every 30 seconds while visible and on tab return reloads only the course summary or the selected student detail. It does not scan the roster or all student pages. The explicit refresh action reloads the roster, loaded student window and visible history when applicable.
- Student-window refresh starts from the first page with fresh cursors and publishes atomically. Temporary failures retain the previous observations; 401/403 hide them. Context changes cancel obsolete reads, using the abort reason rather than manufacturing a refresh failure.
- History is requested only when Movements or Reservations is selected. Leaving history pauses its query; returning starts at the first cursor. History is not polled.
- Inline request errors use the core userErrorMessage mechanism and shared errors.byCode/byType/byStatus dictionaries. Raw backend detail/title and technical Error.message are never displayed.
- Both activity dates must be present or both empty. A complete inclusive UTC range is limited to 366 days; partial/reversed ranges do not replace the applied query. Optional wire fields allow omitted default dates, not a partial-date UI. Observation timestamps use medium UTC formatting on both pages.

## Credit write integration gate

The user supplied a provisional backend handoff for feature/s03/llm-s03-creditos-escritura, not a published deployed contract. COURSE_CREDIT_WRITES_ENABLED defaults to false and is not overridden in production. Both form and service block submission. Read-only professors cannot administer drafts.

| Method | Path below /api/llm                                              | Meaning                   |
| ------ | ---------------------------------------------------------------- | ------------------------- |
| PUT    | /courses/{cohort}/ai-budget/students/{student}/credit-allocation | Replace absolute total    |
| POST   | /courses/{cohort}/ai-budget/students/bulk/credit-allocation      | Replace totals atomically |
| POST   | /courses/{cohort}/ai-budget/students/{student}/top-ups/credits   | Add an individual top-up  |

Requests contain credits and reason, plus student_ids for bulk. Credits are canonical positive integer strings in multiples of ten, exactly as the provisional handoff specifies. An 18-digit input guard prevents unbounded entries; it is a provisional UI limit, not a claimed backend maximum. Reconcile it against the published contract before enabling submission. No bulk top-up endpoint was supplied.

Each action uses a UUID Idempotency-Key retained across uncertain retries and retired after success. The command result never replaces available balance: successful commands refresh the relevant GETs. Field validation marks only the fields named by ApiError.errors; a generic 422 is an inline form error, not automatically an invalid amount.

## UI-kit dependency and manual checks

UI-kit issue [#265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) tracks disclosure hit targets and nested chevron state. Visible GenericSectionCard sections and sibling keyboard-accessible financial tabs avoid the broken interaction without patching dependency internals.

Manual review: open an AI-enabled course as an authorized professor; check Consumption/credits navigation and the student back link; compare reports to GET responses; search, sort and paginate; select history and verify its first request is lazy; refresh and compare retained rows; test keyboard use, narrow screens, 200% zoom and both themes. Do not enable or send real writes before backend publication/deployment confirmation.

## Validation record

The single current validation record is the PR description, tied to the final pushed SHA and local-verify status. Focused fixture tests cover the area and core inline error behavior; they do not certify deployed mutations, all repository tests, screen-reader behavior or full accessibility. No local production build or hook bypass is used. Historical test counts from earlier layouts are intentionally omitted.
