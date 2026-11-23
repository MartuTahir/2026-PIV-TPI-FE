# Adding a component keeps the test weights at 100

Objective: in a practical challenge, "Agregar componente" applies a backend proposal that brings a new starter suite (`<component>-starter`, `points: 1`) into `tests/grading.yml`. Today that leaves the weights at 101 % (or any non-100 sum), "Ejecución y límites" reports the excess and "Guardar cambios" stays disabled. After this change the front leaves the weights adding up to exactly 100 when the proposal is applied, with no action from the professor.
Branch `Lantieri-Martin/pesos-agregar-componente` off `origin/develop` (679f952f77). Delivery: local only (no push, no PR). Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN).

## Specs

- S1 (no validation change). The weights of the tests must still add up to 100 to save. No "Ajustar" button is added back (removed on purpose in #3087), no sum other than 100 is accepted, and `weightsSumError` is untouched.
- S2 (scope). Only Contenido and "Ejecución y límites" (`auto-grading` module). The Rúbrica tab (`plan-total`, `llm-grading-rubric-tab`, `grading-plan-tab`), `.github`, Practical and Sandbox are not touched.
- S3 (rule). When the proposal is merged into the draft: every new suite (id not in the draft's `grading.yml`) gets an equal share `100 / N` (N = suites after the addition, same rounding as "Repartir en partes iguales": `splitEvenly`, at most 5 decimals); the suites that already existed are rescaled proportionally to fill the rest; if their sum was 0 (or there were none) all suites share equally; the last suite that is rescaled absorbs the rounding remainder so the sum is exactly 100.
- S4 (invalid previous weights). If the previous weights did not add up to 100 (e.g. 60), the same rule applies.
- S5 (undo). "Deshacer agregar componente" and Ctrl+Z bring the previous weights back. The weights live in `tests/grading.yml`, a draft file, so the undo snapshot (`captureUndoState().files`) already holds them: no second snapshot is introduced.
- S6 (announcement). The notice stack already announces the addition; a neutral info notice says the weights were shared when the rule changed any weight (es/en/pt).

## Tasks

| ID  | Specs      | Route  | Status | Evidence                                                                                                                                                                                                                |
| --- | ---------- | ------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | S1, S3, S4 | inline | done   | RED: 8 of 10 specs in `rebalance-proposed-weights.spec.ts` failed on the weight values (the 2 "unchanged" ones passed against the stub); GREEN: 10/10 plus `grading-yaml.util.spec.ts`                                  |
| T2  | S3, S5, S6 | inline | done   | RED: 3 page specs failed (`[100, 1]` instead of `[50, 50]`, `[50, 30, 20, 1]`, notice not shown); GREEN: page spec 530/530. The undo spec passed from the start: the weights are in the file the snapshot already holds |

## Log

- L1 (2026-11-22, coordinator): task brief received verbatim in the dispatch; reproduction on the deployed site: one test of 100 plus the starter of 1 gives 101 %.
- L2: the starter suite enters the draft inside the proposed `tests/grading.yml` (`REPLACEABLE_PATHS`), replaced wholesale in `mergeComponentScaffold`; the proposal is rewritten there, before the merge, so the file the draft, the undo snapshot and the save see is already balanced.
- L3: `splitEvenly` does not hand out the remainder (sum can fall 0.0005 short, tolerated by `weightsSumError`). The brief asks for an exact 100 with the last one absorbing the rest, so the helper reuses `splitEvenly` for the equal share and the last rescaled suite absorbs the difference.
