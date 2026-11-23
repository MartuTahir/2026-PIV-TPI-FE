# Sandbox screen ("Ejecución y límites"): verified copy and a11y fixes

Objective: fix seven verified problems of the auto-grading screen. Branch `fix/sandbox-screen-copy-and-a11y` off `origin/develop` (4b99ff9560).
Delivery: coordinator pushes; this worker does not push or open a PR. Strict TDD (RED before GREEN), runner Vitest.

## Specs

- S1. The "Ver YAML y cambios" banner must not say "Listo para guardar" while the page cannot save (empty class, empty methods, weights not adding to 100).
- S2. "Se van a crear 1 prueba." must read in the singular (es, pt).
- S3. `autoGrading.testTree.errors.methodsRequired` ends with a period in es, en, pt.
- S4. YAML line summary agrees in number and uses one verb ("eliminadas" / "removed" / "removidas") in `validWithDiff` and `lineSummary`.
- S5. Custom limit inputs (`timeout-custom`, `memory-custom`) get `inputmode="numeric"`, keeping `type="text"`.
- S6. "Volver arriba" in the embedded editor: only if the editor has no own control; otherwise report it.
- S7. Drop the redundant `role="group"`/`aria-label` inside the `<fieldset><legend>` of `class-methods-selector`.

## Tasks

| ID  | Spec | Approach                                                                                                                                                                                                                                   |
| --- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | S1   | Reuse the store's `canSaveGradingConfig`/`saveDisabledReason` (one source of truth: `hasLocalErrors` + `weightsSumError` + class/methods rule). The page passes it to the panel as `blockedReason`; the panel turns `danger` and shows it. |
| T2  | S2   | Singular key next to `summaryWillCreate`, chosen by the component like the noun.                                                                                                                                                           |
| T3  | S3   | Dictionary copy; test on the dictionary value.                                                                                                                                                                                             |
| T4  | S4   | Dictionary copy; panel spec asserts rendered text.                                                                                                                                                                                         |
| T5  | S5   | `inputmode="numeric"` on both inputs.                                                                                                                                                                                                      |
| T6  | S6   | Investigate first.                                                                                                                                                                                                                         |
| T7  | S7   | Remove redundant attributes.                                                                                                                                                                                                               |

## Log

- L1: T1 reuses `canSaveGradingConfig`/`saveDisabledReason` through `blockedReason` on the YAML panel (zero cards keep the "no tests" warning). RED: panel spec failed on the missing input, page spec 2 failing; GREEN after the panel and page change. A leaked `applyGradingYaml` mock emptied the cards in the page spec; fixed in the spec.
- L2: T2/T3/T4 are dictionary copy plus `summaryWillCreateOne` and `linesAdded/RemovedOne|Many`; the panel composes the two counts. RED: 3 panel specs, 1 by-class spec, 3 copy specs; GREEN.
- L3: T5/T7 RED then GREEN in the form and selector specs.
- L4: T6. The editor has no back-to-top of its own (`rg` over `practical-challenges/pages` and `ui` found none; `backToTop` belongs to the theoretical draft review). `app-save-bar` gets `barVisible`; the page always renders it. The bare button moves beside the assistant bubble, which covered it (seen in the browser).
- L5 (coordinator, extra): focus goes back to "Configurar" when the limits form closes with Cancel or Apply. RED: 2 specs; GREEN. In the browser Esc did not close the form (the kit edit view did not react), so that key is not covered.
