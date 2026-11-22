# Equal split with five decimals ("option B")

Objective: on the "Ejecución y límites" screen (auto-grading tests section), "Repartir en partes iguales" gives every test exactly the same weight, `round(100 / n, 5)`, for any number of tests (3 tests: 33.33333 x 3 instead of 33.34 / 33.33 / 33.33). Branch `fix/equal-split-five-decimals` off `origin/develop` (74670a9f85).
Delivery: one PR, not opened here. Test runner: Vitest (`npx ng test --no-watch --include <spec>`), strict TDD (RED before GREEN). No backend or `.github` changes.

## Specs

- S1 (equal weights). `splitEvenly(n)` returns `round(100 / n, 5)` for every test, with no remainder handed out: 3 -> 33.33333 x 3, 7 -> 14.28571 x 7, 6 -> 16.66667 x 6, 4 -> 25 x 4, 100 -> 1 x 100.
- S2 (sum tolerance). The sum may be 99.99999 or 99.99997; `weightsSumError` accepts it with the existing `WEIGHT_TOLERANCE` (0.01), which does not change. The largest gap is about 0.0005 at 100 tests.
- S3 (five decimals). A weight typed by hand accepts up to 5 decimals and rejects 6 (`pointsDecimals`). The JSON import follows the same cap (`badPoints`). Texts in es/en/pt say "5" and keep the same keys.
- S4 (display). Summaries round to 2 decimals: the total of 99.99999 reads "100 %" and a card reads "Peso 33,33 %". The input keeps the full value.
- S5 (unchanged). `rescaleToTotal` ("Ajustar pesos") keeps its cents-based behavior.

## Tasks

| ID  | Specs | Route  | Status | Evidence                                                                                                            |
| --- | ----- | ------ | ------ | ------------------------------------------------------------------------------------------------------------------- |
| T1  | S1-S4 | inline | done   | RED: 6 files / 12 tests failed (auto-grading suite, 908 tests, exit 1); GREEN: 43 files / 908 tests passed (exit 0) |

## Log

- L1 (2026-11-21, user): Jeronimo Guemberena (owner of this screen, PR #2927) and Martin agreed on option B: every test weighs exactly the same for any number of tests.
- L2: `parse-import.spec.ts` had `2.555` as an "invalid" weight; with the cap at 5 decimals it became valid, so the fixture is now `2.555555`.
