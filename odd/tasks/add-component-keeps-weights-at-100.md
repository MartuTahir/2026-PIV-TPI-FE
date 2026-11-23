# Adding a component keeps the test weights at 100

Objective: in a practical challenge, "Agregar componente" applies a backend proposal that brings a new starter suite (`<component>-starter`, `points: 1`) into `tests/grading.yml`. Today that leaves the weights at 101 % (or any non-100 sum), "Ejecución y límites" reports the excess and "Guardar cambios" stays disabled. After this change the front leaves the weights adding up to exactly 100 when the proposal is applied, with no action from the professor.
Branch `Lantieri-Martin/pesos-agregar-componente` off `origin/develop` (679f952f77). Delivery: local only (no push, no PR). Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (no validation change). The weights of the tests must still add up to 100 to save. No "Ajustar" button is added back (removed on purpose in #3087), no sum other than 100 is accepted, and `weightsSumError` is untouched.
- S2 (scope). Only Contenido and "Ejecución y límites" (`auto-grading` module). The Rúbrica tab (`plan-total`, `llm-grading-rubric-tab`, `grading-plan-tab`), `.github`, Practical and Sandbox are not touched.
- S3 (rule, rewritten by L4). When the proposal brings at least one new suite (id not in the draft's `grading.yml`), every suite of the proposed `grading.yml`, new and existing, gets `splitEvenly(N)` (N = suites after the addition): "el mismo efecto q si apretaras el boton de distribuir q sale ahi" (the "Repartir en partes iguales" button, `splitPoints` in `test-totals.component.ts`). No proportional rescaling and no remainder absorption: the weights are exactly what the button sets. When the proposal adds no suite, or the file cannot be read, it is left as it is.
- S4 (invalid previous weights, rewritten by L4). The previous weights do not matter (60, 0, 101, uneven): the same equal share applies.
- S5 (undo). "Deshacer agregar componente" and Ctrl+Z bring the previous weights back. The weights live in `tests/grading.yml`, a draft file, so the undo snapshot (`captureUndoState().files`) already holds them: no second snapshot is introduced.
- S6 (announcement). The notice stack already announces the addition; a neutral info notice says the weights were shared when the rule changed any weight (es/en/pt).

## Tasks

| ID  | Specs          | Route                                          | Status | Evidence                                                                                                                                                                                                                                                        |
| --- | -------------- | ---------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1, S3, S4     | inline                                         | done   | RED: 8 of 10 specs in `rebalance-proposed-weights.spec.ts` failed on the weight values (the 2 "unchanged" ones passed against the stub); GREEN: 10/10 plus `grading-yaml.util.spec.ts`                                                                          |
| T2  | S3, S5, S6     | inline                                         | done   | RED: 3 page specs failed (`[100, 1]` instead of `[50, 50]`, `[50, 30, 20, 1]`, notice not shown); GREEN: page spec 530/530. The undo spec passed from the start: the weights are in the file the snapshot already holds                                         |
| T3  | S3, S4, S5, S6 | delegated (user asked for a Sonnet 5.5 writer) | done   | RED: 6 of 12 specs in `rebalance-proposed-weights.spec.ts` and 1 page spec (uneven `[50, 30, 20]`) failed on the old proportional values; GREEN: 12/12, page spec 557/557, `grading-yaml.util.spec.ts` 17/17, `grading-totals.spec.ts` 22/22; commit 8695117f52 |

## Log

- L1 (2026-11-22, coordinator): task brief received verbatim in the dispatch; reproduction on the deployed site: one test of 100 plus the starter of 1 gives 101 %.
- L2: the starter suite enters the draft inside the proposed `tests/grading.yml` (`REPLACEABLE_PATHS`), replaced wholesale in `mergeComponentScaffold`; the proposal is rewritten there, before the merge, so the file the draft, the undo snapshot and the save see is already balanced.
- L3: `splitEvenly` does not hand out the remainder (sum can fall 0.0005 short, tolerated by `weightsSumError`). The brief asks for an exact 100 with the last one absorbing the rest, so the helper reuses `splitEvenly` for the equal share and the last rescaled suite absorbs the difference.
- L4 (2026-11-23, user): "esto pasa cuando agregas un componente, en la tab de sandbox, hay q hacer q automáticamente se distribuyan los pesos, es decir, el mismo efecto q si apretaras el boton de distribuir q sale ahi". The T1/T2 proportional rule differs from the button when the previous weights are uneven (`[70, 30]` + starter gave `[46.667, 20, 33.333]`; the button gives `[33.33333, 33.33333, 33.33333]`). S3 and S4 rewritten (L3 no longer applies); T3 reopens the rule. Follow-up (user): "implementalo con ODD y TDD estricto mandando un writer con sonnet 5.5, cuando termine hace RDD". Working branch `fix/practical-weights-on-add-component`, with `origin/develop` merged in locally.
- L5: T3 done by the writer: `rebalanceProposedWeights` now sets `splitEvenly(N)` on every suite when any suite is new (helpers `roundWeight`/`weightOf` and unused imports removed); specs rewritten RED first (6+1 failing), GREEN afterwards.
- L6: commit 8695117f52. RDD: assess medium, under_budget; review run on user request with lens reliability, consent granted, approved with no findings, acknowledged (authority burned).
