# HU-10.3-T8 follow-up: calmer feedback for the execution target

- Taiga: HU-10.3-T8 (verification of the "Ejecución y límites" screen), follow-up of PR #1160.
- Branch: `feature/g08-hu-10-3-t8-alerts-redesign` (from develop `0c5067739`).
- Scope: presentation only (`execution-limits-form` component, its spec, es/en i18n). No store, service or contract change.
- Test policy: strict TDD. RED first (two new specs fail), then GREEN.

## Problem

Seen in the browser on the mock, after #1160:

1. The refusal of the target (`422`, "ya no está disponible") and the save error were a compact danger callout glued under the selector, inside the field. It pushed the time and memory fields down and looked out of place.
2. The locked target (`409`, real student submissions exist) was a bare grey paragraph under a dimmed, disabled control: easy to miss, no title, and not clearly a state of the control.

## Decision

Only components of `@2026-p4-fe/ui` (checked in the installed types, 0.10.0), as `overlays-and-disclosure` asks (persistent in-context feedback is a callout, never a modal; a toast is for non-critical, transient messages).

| State                  | Before                                     | After                                                                                                                                                                                                                                                                          |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Target locked          | `<p class="execution-limits-form-hint">`   | `generic-status-label` with the warning tone and glyph: title "Destino bloqueado", the reason as its detail. Hidden while a refusal is shown, so the reason is not said twice.                                                                                                 |
| Refused or failed save | compact `generic-callout` inside the field | `generic-callout` (danger, comfortable density) with the title "No se pudo asignar el destino" and the message, as the **last row** of the form (`flex: 1 0 100%`): it never reflows the fields above it. It is its own live region (`role="alert"`), so it is announced once. |

`data-testid` values `target-locked` and `target-error` are kept.

## Not done, on purpose

- An action button in the callout ("Elegir otro destino"): it needs to know the kind of error (a locked refusal has no other target to choose) and one more input; the message already says what to do.
- Mobile / 320 px: there is no mobile view yet.

## Tests

- RED: `showsTheLockedReasonAsAStatusLabelWithItsOwnTitle`, `showsTheRefusalAsATitledCalloutInItsOwnRowAfterTheFields`.
- GREEN: the 38 spec files of `auto-grading` (661 tests) pass; `npm run ui:review:pr` has no blockers or suggestions; Prettier and ESLint are clean on the touched files.
- Visual check on the local mock in the four looks (arcade/sobrio x claro/oscuro): normal, locked and refused target.
- Not run here: the full `npm run verify` (it runs when pushing).
