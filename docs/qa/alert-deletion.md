# Monitoring alert deletion — 27 October 2026

## Behavior and scope

`/admin/alerts` now labels the monitoring timestamp “Fecha de Emisión”. Table rows have an Actions column with `GenericButton` ghost/sm/iconOnly/destructive and `GenericIcon` trash; cards expose the same operation. The kit generates its button classes. The accessible name identifies the indicator and course, and `GenericTooltip` supplies the visible hint.

`GenericConfirmModal` explains logical deletion and the possibility of another alert if the threshold remains breached. Cancel/Escape send no request. Confirmation closes before the command, disables deletion while pending, announces progress and reloads only the alert window and summary after success. Focus moves to the results container when the row disappears. Failure retains the list with translated retry guidance, without exposing server details.

The deletion request opts out of the shared Backoffice error banner with a new explicit context token, as well as the global toast: its page owns the error region. Other mutations keep the existing behavior; unrelated notifications are not cleared. This addresses a stale global error observed in the first browser pass after a successful retry.

ES, EN and PT dictionaries contain all new keys. No dependencies, shared core files, routing, budgets, polling cadence or manual-alert behavior were changed.

## Backend prerequisite

The companion BE branch `fix/tema-12-alert-soft-delete` adds ADMIN-only `DELETE /api/backoffice/reports/alerts/{id}` (204), migration V56 and logical deletion. Deploy BE first. The FE neither hides a failed deletion locally nor disables the associated threshold. Notices already sent are unaffected.

Tracking: [FE #1668](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/1668), Taiga #14159 / HU23 #10374.

## Browser evidence

The real app from this branch was served on isolated loopback port 4316. Playwright intercepted every API request with local fixtures; no production alert was deleted. Backend persistence is tested separately with PostgreSQL/Testcontainers.

| Case           | Theme         | Result |
| -------------- | ------------- | ------ |
| ES, 1365 × 576 | Light / sober | Pass   |
| EN, 1365 × 576 | Light / sober | Pass   |
| ES, 320 × 900  | Dark / arcade | Pass   |
| EN, 320 × 900  | Dark / arcade | Pass   |

Each case verified header copy, active/inactive deletion controls, keyboard activation, initial focus on Cancel, Escape and focus restoration, no DELETE on cancellation, disabled controls while pending, a simulated 500 retaining rows without private detail, successful retry, no stale shared banner, focus on results after removal, table/cards parity and empty state after the last item. There were no pageerrors or unhandled API paths. Axe returned no violations in the changed list in all four cases. See [machine-readable results](alert-deletion/browser-results.json).

Screenshots:

- [ES desktop table](alert-deletion/es-1365-table.png), [cards](alert-deletion/es-1365-cards.png), [confirmation](alert-deletion/es-1365-confirmation.png).
- [EN desktop table](alert-deletion/en-1365-table.png), [cards](alert-deletion/en-1365-cards.png), [confirmation](alert-deletion/en-1365-confirmation.png).
- [ES narrow table](alert-deletion/es-320-table.png), [cards](alert-deletion/es-320-cards.png), [confirmation](alert-deletion/es-320-confirmation.png).
- [EN narrow table](alert-deletion/en-320-table.png), [cards](alert-deletion/en-320-cards.png), [confirmation](alert-deletion/en-320-confirmation.png).

The table uses the existing horizontal scrolling wrapper at narrow widths; cards are the narrow alternative. Existing shell/navigation clipping at 320 px is outside this change. Native NVDA/VoiceOver, physical touch devices and browser 200% zoom were not independently tested; a 320 px emulated viewport is not a claim that those checks passed.

## Automated verification

- Initial alerts + i18n run: 247 passed / 1 failed. The failure is the pre-existing dictionary parity test: PT lacks `courses.parameters.restoreSuccessToast` and `courses.parameters.saveSuccessToast` in the unchanged base `dccf82ba5` too. A key comparison against HEAD proves the gap is identical before/after and every new key exists in all languages. No unrelated course translations were changed.
- Final alerts + resilience tests and repository gates are recorded in the PR description after completion. The original combined failure is retained as evidence rather than described as a green global suite.
- Final focused run (alerts + the changed admin interceptor): **241/241 tests passed, 14/14 files**, including duplicate-submit protection, cancellation, success/error/retry, contextual button names and preservation of unrelated global notifications.
- Expanded alerts + resilience run: 351 passed / 1 failed. The unchanged shell test expects AI navigation without the existing Credits tab, the same pre-existing mismatch documented in the earlier review work. Neither the shell nor its test is modified in this branch. The final focused command covers the alerts slice and the changed interceptor separately.
- No local production build was run for this UI change; the successful image rebuilt earlier is a different commit. `localhost:3000` keeps that image until the new changes are merged/deployed.

## Impeccable audit and Nielsen pass

Scoped technical audit: accessibility 3/4 (keyboard/axe pass, no native screen-reader claim), performance 4/4 (OnPush/signals, bounded reloads, no new dependency), theming 4/4 (kit primitives only), responsiveness 3/4 (action/confirmation usable at 320; existing shell clipping remains), implementation integrity 4/4. Total **18/20**, scoped to the changed operation, not a full-app certification. Mechanical detector output and UI-review results are recorded with the PR gates.

Nielsen: status visibility (busy/result), real-world language (issue date/action verb), user control (Cancel/Escape), consistency (institutional button/modal), error prevention (destructive confirmation), recognition (contextual accessible names), efficiency (same action in both views), minimalism (one compact action), error recovery (retained row/retry) pass for this flow. Help/documentation is unchanged; the confirmation states the consequence without introducing a new help definition.

No merges were performed. PR review and integrated deployment remain human steps.

UI-review reports no new harness blockers. Its UI-044 suggestion (replace the actions cell with an ellipsis menu) is intentionally not applied: the user explicitly requested a visible direct trash button. The cell composes only kit components and preserves accessible contextual names, busy state and a focusable tooltip. Impeccable detector: `[]`.
