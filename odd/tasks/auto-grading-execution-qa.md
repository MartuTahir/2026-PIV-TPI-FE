# auto-grading-execution-qa

Objective: fix the four confirmed QA defects of the auto-grading "Ejecución y límites" editor (frontend only; the Sandbox backend behaves correctly).
Branch: `fix/auto-grading-execution-qa` off `origin/develop` (b75a4a334b). Delivery: single-pr. Test runner: Vitest (`npm run test`), strict TDD (RED before GREEN per rule).

## Specs

Base path: `src/app/features/challenges/practical-challenges/auto-grading/`.

- **S1 — "Una por cada clase" respects whole-class tests.** QA: «Ignora las tarjetas de «Clase completa» y Sandbox responde 422 «tests repetidos entre pruebas».»
  - `findAvailableClassesWithFreeMethods` (`data-access/cards/class-distribution.ts`) must treat a card that selects its whole class as claiming every method of that class, so that class is not offered. A card selects the whole class when it compiles without `methods`: `typeId !== METHODS_CARD_TYPE_ID` or `methods.length === 0` (see `data-access/compile/compile-grading-yaml.ts:116`; the Sandbox `GradingOverlapValidator` registers such a suite as the whole class).
  - Cards with specific methods keep working as today (only those methods are claimed).
  - Acceptance: with a «Clase completa» card on class `A`, the dialog does not list `A`, and creating tests from the dialog produces no overlap with that card.
- **S2 — «Ninguno» also clears methods gone from the class.** QA: «Solo desmarca los visibles; quedan métodos huérfanos «(ya no está en la clase)».»
  - `onSelectNone` (`ui/class-methods-selector/class-methods-selector.component.ts`) must also deselect the visible gone methods (`visibleGoneMethods()`), keeping the current search filter semantics (methods hidden by the search stay chosen).
  - Acceptance: after «Ninguno» with no search, no method is chosen, including the «(ya no está en la clase)» ones; `methodsChange` emits the cleared list.
- **S3 — Invalid custom limits block saving.** QA: «El error sale en el campo, pero no se emite y se guarda el último valor válido.»
  - `ui/execution-limits-form/execution-limits-form.component.ts` must tell its container when a custom («Otro») timeout or memory value is invalid: not a whole number, below min, above max, or empty. Empty currently clears the error and does not emit; it must count as invalid too and show a field error.
  - The container (`pages/auto-grading-page/`) must keep «Guardar cambios» disabled while any custom limit is invalid, and re-enable it when the value becomes valid or a preset option is chosen again. The last valid value must not be saved silently.
  - Acceptance: typing an invalid custom value shows the field error AND disables «Guardar cambios»; fixing it re-enables saving and emits the new value.
  - (L7) Validity must follow the limits, not only typing: when the min/max of the custom timeout or memory change (e.g. another profile is chosen), the custom value is re-validated, so an error that no longer applies disappears and «Guardar cambios» re-enables, and a value that is now out of range shows its error and blocks saving.
  - (L7) Validity must stay in sync when the challenge changes: the page and the form must never disagree on whether a custom limit is invalid (a form still showing an error must keep «Guardar cambios» disabled). One source of truth for "a custom limit is invalid".
- **S4 — The "no tests" Sandbox error says what is missing.** QA: «Aparece «Este campo es obligatorio.» suelto, sin decir qué campo (error de Sandbox sin tarjeta asociada).»
  - The Sandbox sends `field: "suites"`, `rule: "REQUIRED"` (mapped to the totals target by `data-access/validation/field-error-map.ts`). Under the totals, that error must show a specific message telling the author to add at least one test, instead of the generic «Este campo es obligatorio.». Add the key in `src/assets/i18n/es.json`, `en.json` and `pt.json`, following the existing copy style of each file.
  - Other rules on `suites` and other fields keep their current texts.

## Tasks

| ID  | Specs              | Route                               | Status | Commit                                                                                                                                    |
| --- | ------------------ | ----------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1                 | delegated (user asked for a writer) | done   | e0484c47f4 — RED: expected [ {…}, {…} ] to deeply equal [ {…} ] (whole-class card still offered)                                          |
| T2  | S2                 | delegated (user asked for a writer) | done   | 7609cb41d8 — RED: expected [ 'testBorrado' ] to deeply equal []                                                                           |
| T3  | S3                 | delegated (user asked for a writer) | done   | df034d6512 — RED: expected undefined to be true (no customLimitInvalidChange emission; page blocker key undefined)                        |
| T4  | S4                 | delegated (user asked for a writer) | done   | ea4812bf96 — RED: expected 'grading.errors.REQUIRED' to be 'grading.errors.SUITES_REQUIRED'                                               |
| T5  | S3 (L7 follow-ups) | delegated (same writer)             | done   | c5ca62c24c — RED: expected false to be true (error/validity stale after max change); page flag disagreed with form after challenge change |

## Log

- L1 (2026-11-23, user request, verbatim): «okay, implementa los 4 puntos, hacelos con ODD y TDD estricto de una rama off develop actualizado mandando un writer con contexto acotado con sonnet 5.5. Quiero que entre todo en una misma PR»
- L2 (2026-11-23, QA report the four points come from, verbatim): «1) «Una por cada clase del repo…» Ignora las tarjetas de «Clase completa» y Sandbox responde 422 «tests repetidos entre pruebas». 2) «Ninguno» en el selector de métodos Solo desmarca los visibles; quedan métodos huérfanos «(ya no está en la clase)». 3) Límites personalizados inválidos El error sale en el campo, pero no se emite y se guarda el último valor válido. Es una inconsistencia, no corrupción de datos. 4) Sin pruebas Aparece «Este campo es obligatorio.» suelto, sin decir qué campo (error de Sandbox sin tarjeta asociada).»
- L3 (2026-11-23, analysis): verified on FE origin/develop b75a4a334b and Sandbox origin/develop 8ac4db49d; all four are frontend defects, backend rules (`GradingRootChecker` suites REQUIRED, `GradingOverlapValidator` whole-class) are correct. RDD is off (global), so no native review.
- L4: one writer (Sonnet 5.5) runs T1–T4 in order, one Conventional Commit per task, all on this branch for one PR.
- L5: T1–T4 done with strict TDD (RED observed per rule, then GREEN). Focused runner: `npx ng test --no-watch --include "<glob>"` (plain `npx vitest run` lacks the Angular TestBed setup). S3: empty custom value now counts as invalid and reuses `autoGrading.limitWholeNumber`; the form emits `customLimitInvalidChange` and the page adds save blocker key `limits` (`autoGrading.saveDisabled.invalidLimits`). S4: `serverErrorKey` maps field `suites` + `REQUIRED` to `grading.errors.SUITES_REQUIRED`.
- L6 (2026-11-23): user enabled RDD globally. Native review of base 53daa5dd..2e75f37740 (lenses readability, reliability) granted and APPROVED, acknowledged (lineage review-6862b22ab2819c88, authority burned). Advisory: R3-limits-bounds-stale (form validity only recomputed on input), R3-limits-state-desync (page resets its flag on challenge change while the form keeps `lastCustomLimitInvalid`/errors), R2-dual-invalid-state, R2-child-dom-coupling, R3-limits-focus-unproved. Full suite/lint failures reported by the writer came from stale `node_modules` (@2026-p4-fe/ui 0.21.0 installed vs ^0.24.0 required); reinstalled.
- L7 (2026-11-23, user, verbatim): «si, resolve 1 y 2 en esta misma PR» — 1 = R3-limits-bounds-stale, 2 = R3-limits-state-desync. Tracked as T5.
- L8: T5 done. The form derives each custom error as a computed from text + current min/max (an empty input counts only once edited; edit state resets when the limit or presets change from outside) and exposes `customLimitInvalid`, emitted through an effect. The page no longer keeps its own copy: it reads the form via `viewChild`, so both always agree.
