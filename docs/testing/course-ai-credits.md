# Course AI credits (V1)

## Product scope

The professor IA area opens **Consumption** first. **Credits** contains current student balances, student search and the credit administration (top-ups, for one student or many). Student details include a link back to the course credit list and a **Cargar créditos** action that returns with that student chosen. Shared credit presentation has a single implementation in src/app/shared/ai-credits. The student reads their own credits in **Mis créditos de IA**.

This is Credits V1 (llm-service `/ai-budget` commands and `/ai-consumption` reads). The former USD allocation and top-up controls are gone and there is no fallback to USD writes. Market purchases, B8 and `/v2/credits/**` are out of scope.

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
- Every credit page updates on its own, with no refresh button, like the other live screens: `pollEvery` reads again silently every 15 seconds (`COURSE_CREDITS_POLL_MS`, the same as the market coin balance), not while the tab is hidden, at once when it comes back, and never on top of a read still running. It reloads only the course summary or the selected student detail, never the roster. When the course balance changes the student pages are read again in the background; when a student's account changes, the first page of their history is read again. The admin course credits page reads its pool, budget and accounts the same way, except while the budget is being edited or a write is being checked.
- Student-window refresh starts from the first page with fresh cursors and publishes atomically. Temporary failures retain the previous observations; 401/403 hide them. Context changes cancel obsolete reads, using the abort reason rather than manufacturing a refresh failure.
- History is requested only when Movements or Reservations is selected. Leaving history pauses its query; returning starts at the first cursor. History is not polled on its own: it is read again only when the account it belongs to changed.
- Inline request errors use the core userErrorMessage mechanism and shared errors.byCode/byType/byStatus dictionaries. Raw backend detail/title and technical Error.message are never displayed.
- Both activity dates must be present or both empty. A complete inclusive UTC range is limited to 366 days; partial/reversed ranges do not replace the applied query. Optional wire fields allow omitted default dates, not a partial-date UI. Range days are UTC days (the service filters by UTC day); observation and movement times are shown in the platform time zone (SYS-02) without a zone suffix, like the rest of the front.

## Credit writes

Writes are enabled and follow the published llm-service contract (`CreditTopUpInput`, `CreditBulkTopUpInput`). The professor can only **add** credits: replacing a student's total (`credit-allocation`, individual or bulk) is deliberately not offered, so credits a student may get elsewhere (for example, buying them in the market) are never overwritten by the course. They are allowed only to a professor who can write in the cohort according to Courses, with the complete roster and a configured pool (`configured: true`); read-only professors see the balances but cannot submit.

| Method | Path below /api/llm                                            | Meaning                                |
| ------ | -------------------------------------------------------------- | -------------------------------------- |
| POST   | /courses/{cohort}/ai-budget/students/{student}/top-ups/credits | Add to one student                     |
| POST   | /courses/{cohort}/ai-budget/students/bulk/top-ups/credits      | Add the same delta to many, atomically |

One student uses the individual route and two or more the bulk one (up to 500, deduplicated). Requests contain `credits` and `reason`, plus `student_ids` for bulk. Credits are positive integer strings, multiples of ten, of up to 13 digits (the USD limit of the service times 100 000). The reason is required and at most 500 characters. A bulk command is all or nothing: a rejection applies to every chosen student.

Each command uses a UUID `Idempotency-Key` kept, with its exact payload, across timeouts (30 s), network failures, 5xx and `idempotency_conflict`; it is retired after a success or a definitive 4xx, and no other command starts while one is unresolved. The command result never replaces available balance: successful commands refresh the pool, the summary, the students and the history. After a success a toast confirms it with the amounts the service answered (the student and their new allocated total, or the students reached and the total of a bulk); a failure keeps the form as typed and shows the reason in place. `budget_exceeded` shows `available_credits` when sent. Field validation marks only the fields named by ApiError.errors; a generic 422 is an inline form error, not automatically an invalid amount.

## Student credits

**Mis créditos de IA** reads `GET /me/ai-consumption` and `/me/ai-consumption/history` (MOVEMENTS) for the course; the student id comes from the session and no USD is shown.

- The balance is read again silently with the same poll as the professor pages. A temporary failure (5xx, network, timeout) keeps the last balance of that course with a notice and a retry; 401/403 hide it. Kept data never crosses to another course, and the page holds it only while it is open.
- Everything updates on its own, with no button, like the other live screens (`pollEvery`). Opening the page reads everything; an automatic refresh that brings a different balance or a different number of unsettled uses reads the first page of the history again too, so a use of the tutor shows up by itself. The history is not polled otherwise.
- While `financial_quality.pending_attempts` is above zero the page says some uses are still being confirmed and the balance may change: a tutor turn answered as unavailable is not read as a zero charge.
- Reservations are not listed for the student: they are told only while some credits are held.

## UI-kit dependency and manual checks

UI-kit issue [#265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) tracks disclosure hit targets and nested chevron state. Visible GenericSectionCard sections and sibling keyboard-accessible financial tabs avoid the broken interaction without patching dependency internals.

Manual review: open an AI-enabled course as an authorized professor; check Consumption/credits navigation and the student back link; compare reports to GET responses; search, sort and paginate; select history and verify its first request is lazy; wait for a poll (15 s) and check that rows and filters stay; test keyboard use, narrow screens, 200% zoom and both themes. Send real writes only in a test cohort, with amounts the course owner approved. With the individual economy OFF the writes persist but the tutor neither reserves nor charges; checking a real charge needs ENFORCE for that cohort.

## Validation record

The single current validation record is the PR description, tied to the final pushed SHA and local-verify status. Focused fixture tests cover the area and core inline error behavior; they do not certify deployed mutations, all repository tests, screen-reader behavior or full accessibility. No local production build or hook bypass is used. Historical test counts from earlier layouts are intentionally omitted.
