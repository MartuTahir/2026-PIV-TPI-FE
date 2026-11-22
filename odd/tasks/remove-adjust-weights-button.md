# Remove "Ajustar a 100 manteniendo proporciones" from the tests section

Objective: on the "Ejecución y límites" screen (auto-grading tests section, "Pruebas"), only "Repartir en partes iguales" remains. Branch `fix/remove-adjust-weights-button` off `origin/develop`.
Delivery: one PR, not opened here. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN). No backend, `package.json` or `.github` changes.

## Why

"Ajustar" works in hundredths and can leave equal tests with different weights (10 / 10 / 10 becomes 33.34 / 33.33 / 33.33), can leave tests below the 1 % minimum that cannot be saved, and appears or disappears on conditions the teacher cannot see. Decision of the team (Jeronimo Guemberena and Martin).

## Specs

- S1 (no adjust action). With weights that do not add up to 100 the sum error is shown and there is NO "Ajustar a 100 manteniendo proporciones" button; "Repartir en partes iguales" is still there.
- S2 (rule kept). The weights must add up to 100 (tolerance +-0.01, `WEIGHT_TOLERANCE`); the notice "Los pesos suman X %: faltan/sobran Y %" stays; only its closing hint changes (see S2b). Fixing it is the teacher's job.
- S2b (way out in the notice). `autoGrading.totals.weightsMissing` / `weightsOver` now end with the exit, in es/en/pt: es "Los pesos suman 90 %: faltan 10 %. Corregilos o usá «Repartir en partes iguales».", en "... Fix them or use “Split evenly”.", pt "... Corrija-os ou use «Repartir em partes iguais».". The rest of the notice is unchanged. Covered by the exact-text assertions in `test-totals.component.spec.ts` and `test-cards-section.component.spec.ts` (RED before the copy change, GREEN after).
- S3 (dead code gone). `rescaleToTotal`, `adjustedPoints`, `onAdjust`, the `adjust` output, its CSS, the undo text `autoGrading.listTools.undo.adjust` and `autoGrading.totals.adjustWeights` are removed in es/en/pt. `splitEvenly` and decimals are not touched (PR #2966).
- S4 (other screens untouched). The grading-plan and course-calibration "Ajustar a 100 %" actions are different features and stay.

## Tasks

| ID  | Specs | Route  | Status | Evidence                                                                                                                                                                                                                                                                                                                                                                        |
| --- | ----- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1-S3 | inline | done   | RED: sum-notice texts and "no adjust button" spec failed on the old source (4 tests); GREEN: auto-grading suite, verify, ui:review:pr and build:prod pass (see PR #3087). Review follow-ups: page spec `translates the failure announcement again when the language changes` and `keeps the blocked-save announcement fixed when the hint changes afterwards` (RED then GREEN). |

## Log

- L1 (2026-11-22, user): decision to remove the button; the sum rule stays.
- L2: `rescaleToTotal` has no other user in the repo (checked with rg), so it is removed with its spec.
- L3: `odd/tasks/challenge-editor-execution-figma.md` S13 and `equal-split-five-decimals.md` S5 describe the old behavior; they are history and are left as is, superseded by this file.
