# Professor course IA changes — PR #1442

## Scope

Branch: `feature/course-ai-credits`. Existing PR: [#1442](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/1442).
Only the professor IA area of a course is changed. The earlier UX review document is preserved.

## Implemented changes

- The IA entry continues to open Consumption first.
- Consumption contains period filters and usage queries, without allocation forms or lifetime USD budget reads.
- Credits contains balances, student search and the credit administration form.
- Administration supports absolute allocation to one student or all active students and an individual additive top-up.
- All command amounts are canonical positive integer strings, multiples of ten. No rounding, USD conversion or balance calculation occurs in the browser.
- Absolute allocation and top-up have separate labels, explanations and confirmation messages.
- Active membership, complete roster, session/course context and write permission gate administration.
- Confirmation preserves the reviewed command. Changed recipients or amounts require another review.
- The root command service retains a UUID idempotency key for an uncertain retry across navigation. A successful command retires it. Browser reload persistence is not implemented.
- A successful command invalidates the credit GETs; its response is never substituted for an available balance.
- Course and consumption student tables clamp pagination after their result set shrinks.
- A progressively incomplete roster remains consultable, shows a retry notice and blocks administration.
- Narrow layouts constrain grid tracks so the student table scrolls within its own container and the search/form stay within the IA column.
- Existing approved credit help remains available. The lifetime consumption definition is not reused for a period total because its wording would be incorrect.

## Backend integration gate

The user supplied a provisional handoff. Its backend PR has not been created yet. The branch is
`feature/s03/llm-s03-creditos-escritura`; merge and deployment are unconfirmed.

The form and command service both enforce `COURSE_CREDIT_WRITES_ENABLED = false`. Drafts can be
prepared, but no real command can be submitted. Enable only after confirming the published final
contract, authorization and deployed endpoints. No production allocation or top-up was made.

| Method | Path below `/api/llm`                                              | Meaning                   |
| ------ | ------------------------------------------------------------------ | ------------------------- |
| PUT    | `/courses/{cohort}/ai-budget/students/{student}/credit-allocation` | Replace total allocation  |
| POST   | `/courses/{cohort}/ai-budget/students/bulk/credit-allocation`      | Replace totals atomically |
| POST   | `/courses/{cohort}/ai-budget/students/{student}/top-ups/credits`   | Add one top-up            |

Requests carry `credits`, `reason`, and `Idempotency-Key`; bulk requests also carry `student_ids`.
No bulk top-up contract was supplied, so the interface does not offer that command.

## Disclosure fix and UI-kit dependency

[UI-kit #265](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/265) documents chevron hit targets
and nested open-state styling. No dependency internals or global styles were patched.

Activity filters and secondary evidence use visible `GenericSectionCard` sections. Exact balance
and accumulated movements are sibling `GenericTabs` panels, with associated tab/panel IDs and
keyboard navigation. This avoids misleading nested arrows while the library issue remains open.

## Validation and evidence

- Focused IA/credit tests: **72 passed in 14 files**, including dictionaries, endpoint/body/header contracts, idempotent retries, permission/deployment gates, roster changes, pagination and keyboard tab selection.
- Browser: real gateway session, credit draft preparation and disabled submission; inactive students excluded from administration. No Telegram code was needed for the existing session.
- Responsive check: the available browser viewport was 319 CSS pixels. The IA grid/form root boxes fit their column after correction. The surrounding course shell has a separate horizontal overflow outside this scope.
- Full repository tests encounter existing Golden Set Runs spec compilation errors (`getRun` was removed; `selectedRun` is read-only). A temporary focused TypeScript config was used to compile the relevant feature specs; the repository-wide gate was not bypassed or changed.
- Final changed-file checks (`npm run check:fast`), repository formatting, Stylelint, overlay/back-link coverage, tokens, UI-kit usage and branch commit-message checks passed.
- Full `npm run verify` was executed. It stopped at ESLint with 14 errors in those unchanged Golden Set Runs specs and two errors in the new form effect. The two form errors were corrected; final focused checks are recorded in the task result. The full gate must not be described as green.
- `npm run ui:review:pr`: no UI-kit/token harness blockers. Scanner suggestions about semantic component titles are false positives, not native tooltips. Existing curated financial tables remain row views; page width belongs to the course shell. Each changed query has its loading/error/empty handling.
- Impeccable 4.7 audit: source detector returned no findings for the changed containers/financial view. This source scan does not measure rendered contrast or certify accessibility.
- No local production build, hook bypass or force push was used.

## Design audit

Impeccable technical audit scores are provisional, based on source inspection, fixture tests and the
available narrow browser view. They are not a WCAG certification.

| Dimension                | Score (0–4) | Evidence or remaining limit                                                                                                 |
| ------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Accessibility            | 3           | Named kit controls; financial tabs exercised with the keyboard. Full screen-reader and 200% zoom passes remain unperformed. |
| Performance              | 3           | Removed unnecessary administration queries from Consumption; existing full-roster joins still require all pages.            |
| Theming                  | 3           | Institutional components and tokens; dark browser view checked, light theme not inspected.                                  |
| Responsive design        | 3           | IA column verified at 319px; wide viewport and physical touch not exercised.                                                |
| Implementation integrity | 3           | Distinct credit commands and explicit deployment gate; dependency workaround linked.                                        |

Nielsen severity scores use 0 = no observed problem, 4 = critical: status visibility 1; domain language
0; user control 1; consistency 1; error prevention 1; recognition 1; efficiency 1; minimalism 2;
error recovery 1; help 1. Visible secondary panels are an intentional temporary density tradeoff
until UI-kit #265 is resolved. The backend deployment gate is a release dependency, not a successful
end-to-end mutation test.

## Final follow-up

The user explicitly excluded custom admin repairs. The branch integrates current upstream develop
without feature conflicts; no custom admin changes were made. The student header now exposes a
keyboard-accessible link styled with the institutional button directive back to the course Credits
list. Browser navigation was exercised in both directions. The proposed USD/credits selector was
explicitly cancelled by the user, so Consumption continues to report backend USD costs.

Final verification and publication status are recorded in the PR description; the earlier local
verification failures above describe the pre-update baseline, not a passing final gate.
