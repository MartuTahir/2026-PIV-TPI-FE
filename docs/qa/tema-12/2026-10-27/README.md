# Monitoring alert deletion

Evidence for [FE #1671](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/pull/1671),
paired with [BE #286](https://github.com/2026-P4-BE/tpi-backoffice/pull/286).
Execution results and UI-review findings are recorded in the PR description.

## Checks

On `/admin/alerts`, use both table and cards:

1. Confirm the issue-date label and right-aligned table action.
2. Open deletion by keyboard. Cancel starts focused; Escape returns to the trigger and sends no DELETE.
3. Confirm deletion: the mounted, off-screen live region announces progress without adding a grid row;
   the panel is busy and both Delete and Notify are disabled.
4. Simulate failure: the row remains, results regain focus, and retry works without stale feedback.
5. Simulate a concurrent removal (404): the page reloads its window/counters and acknowledges removal.
6. Switch tabs or navigate away while pending: feedback stays in its context and the destroyed page unsubscribes.

The browser checks use local API fixtures; persistence, typed errors and regeneration are
tested separately with PostgreSQL. Native screen readers, physical touch and browser 200% zoom
are not covered by the emulated viewport checks.

## Captures

- [Spanish desktop table, 1365 × 576, light/sober](es-1365-table.png).
- [English desktop cards, 1365 × 576, light/sober](en-1365-cards.png).
- [Spanish confirmation, 320 × 900, dark/arcade](es-320-confirmation.png).
- [English confirmation, 320 × 900, dark/arcade](en-320-confirmation.png).

The title keeps the exact “Fecha de Emisión” wording requested by the user.
The direct trash button is intentional; the UI-review ellipsis-menu suggestion is documented
in the PR. Help definitions and deletion-actor tracking are unchanged.
