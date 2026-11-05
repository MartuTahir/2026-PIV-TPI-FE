# 722-points-as-weights-front — frontend (2026-PIV-TPI-FE, practical-challenges auto-grading)

## Objective

The `points` of each test card become **relative weights**. The Sandbox normalizes them to 100
(`weight / sum * 100`), so the teacher no longer has to make them add up to 100. Equal weights are
worth exactly the same for any number of tests (3, 6, 7...). Depends on tpi-sandbox#722 (back, done by
another worker on `feature/722-suite-points-as-weights`).

## Problem and why

Today the front forces the sum to 100 (`TARGET_POINTS`, `totalsStatus`, the `points` save blocker,
the "N / 100 puntos" counter, the "faltan/Reducí N" messages) and "Repartir equitativamente" splits
100 in cents (33.34/33.33/33.33), which is never exactly equal. With weights, none of that is needed.
The implicit 100-test cap (each card >= 1 point and sum = 100) disappears, so it must be explicit.

## Decisions (approved by Martin on 2026-11-04, not reopened)

- Input keeps 2 decimals (`step` 0.01) and minimum 1: no card validation rule changes.
- "Repartir equitativamente" sets weight `1` in every card.
- Each card shows its effective percentage (`weight / sum * 100`, 2 decimals, `≈ 33,33 %`).
- The 100-based counter and the `points` save blocker are removed; the header says how the weights
  add up and that they are normalized to 100.
- Cap of 100 tests stays, explicit. The total is the source of truth: rounded percentages may add up
  to 99.99 and the UI does not fix that.

## Scope

- `data-access/totals/grading-totals.ts`: `splitEvenly(n)` -> `n` times `1` (null for 0 or over the
  cap); remove `TARGET_POINTS`, `totalsStatus`, `TotalsStatus`; add `effectivePercentage(weight, total)`
  (null for null weight or a total <= 0); `MAX_SPLIT_CARDS` -> `MAX_TESTS`, single source of
  the cap (replaces `MAX_TEST_CARDS` of the cards slice and the copy in `test-totals`); new
  `tooManyTests` limit error in `totalsLimitErrors` (covers imported / compiled YAML with > 100 suites).
- Store: drop the `'points'` blocker and its message; the cap is a blocker through `totalsLimitErrors`.
  `addCard`, `duplicateCard`, `batchAddCards` already refuse past the cap in the slice.
- UI: `test-totals` (weights line, no 100 status, split button), `test-card` (label as weight,
  percentage next to the field and in the collapsed header; total weight comes as an input from
  `test-cards-section`), `auto-grading-page` and `grading-yaml-panel` (the "points != 100" blocker and
  warning), i18n es/en/pt (remove unused keys, add new ones).
- YAML round-trip: confirm with tests that decimals and sums != 100 compile/import unchanged.
- Out of scope: back, `package.json`, `.github/`, theory quizzes' own "splitEvenly", other features.

## Steps

1. RED: update `grading-totals.spec.ts`, `auto-grading.store.spec.ts`, `test-totals`, `test-card`,
   `test-cards-section`, `auto-grading-page`, `grading-yaml-panel` and YAML round-trip specs.
2. GREEN: implement the scope above.
3. `rg` for dead symbols / i18n keys, `lint:all`, full unit tests, `ui:review`.
4. Screenshots (3 equal cards, weights 1/2/3, 100-test cap) in
   `C:/Users/lantieri/orca-handoff/tasks-pesos/screens/` (not committed).

## Verification

Focused Vitest specs while working; at the end `npm run lint:all` and `npm run test` with real
numbers, compared against `origin/develop` if develop is red. Local commits only, no push, no PR.

## Round 2: compact inline test card

Why: the expanded card was a tall block of three bordered columns stretched to the tallest one, with
the manual-class warning wrapping into five lines in a narrow column and the percentage on its own line.

What changed (template and CSS only; same behavior, texts, `data-testid`s and i18n keys):

- The three boxed fieldsets are gone. One flat, wrapping flex row (`align-items: flex-start`, no
  stretching): name, class, weight with its percentage inline, scoring mode. Phones stack it, keeping
  weight and mode on one line.
- The manual-class warning is rendered by `test-card` as a full-width one-line callout (same key and
  condition); `class-methods-selector` still shows it in mode `all`, no longer in `class-only`.
- "What the student sees" is one line: the radio group legend inline, the three options side by side
  (`orientation="horizontal"`), wrapping only when the width runs out. It stays a real radio group.
- Vertical gaps use the smaller spacing token.
- Spec adapted: `test-card.component.spec.ts` asserted the three `.test-group` fieldsets; it now
  asserts the flat row and the single named radio group.

Result (first expanded card, same mock, 1100 px): 603 px to 421 px.

## Round 3: notice once, no redundant sub-line

- The manual-class warning depends on the template tree status (`treeStatus() !== 'tree'`), shared by
  every card, so it is rendered once at the top of `test-cards-section` as one tight line (small
  icon, `--fs-small`, light warning tint, no kit callout box) and removed from each card. The
  per-field `classManualHint` stays under the class input.
- The "Peso N · ≈ x %" sub-line under the title is only rendered while the card is collapsed; expanded,
  the percentage already sits next to the weight input.
- Specs: one test per change (single notice for two cards; no meta line or callout in an expanded
  card); the class-path spec now asserts the meta line is absent while expanded.

## Round 4: back to develop, plus the minimum (supersedes the shared-component edits of rounds 2-3)

Why: the compact layout had restyled things outside the expanded card. The baseline is `origin/develop`:
everything outside the interior of the expanded card must look as on develop, except the weights text,
the effective percentage and the single notice. Desktop only (1100 and 1440 px).

What was wrong (verified against a true develop baseline, same mock state, same widths):

- The totals line said "Los pesos suman 6 y se normalizan a 100." (about 3x longer than develop's
  "100 / 100 puntos"), which pushed the buttons under the counters. Now the line is `Pesos: 6` and the
  "relative weights, the Sandbox normalizes them to 100" explanation is a `generic-tooltip`
  (`autoGrading.totals.weightsHint`, es/en/pt). `.test-totals-head`/`.test-totals-split` CSS is untouched.
- `visibility-selector` and `class-methods-selector` were edited globally. Both are reverted to
  `origin/develop` (`git checkout origin/develop -- <css, html>`). Their only consumer is `test-card`
  (`rg "app-visibility-selector|app-class-methods-selector" src`; the bulk-apply and by-class dialogs do
  not use them). The compact look now lives in `test-card.component.css`, scoped to the card
  (`.field-visibility`, with `::ng-deep` only on the kit radio group and the help slot).
  One additive input, `showManualNotice` (default `true`, so nothing changes elsewhere), lets the card
  turn the per-card notice off because the section says it once.
- The one-line notice moved from above the totals to just above the first card, so the title row, the
  counters, the buttons and the toolbar keep develop's exact coordinates.
- Visual files kept vs develop: `test-card.component.{html,css,ts}` (interior row, percentage),
  `test-totals.component.html` (short weights line + tooltip), `test-cards-section.component.{html,css}`
  (notice), `class-methods-selector.component.{html,ts}` (additive input only). The CSS of
  `class-methods-selector`, `visibility-selector` and `test-totals` is develop's, apart from the dead
  `.tone-*` rules removed with the status icon.

Develop vs branch (mock: profile selected, 3 cards, one with several methods, one collapsed; screenshots
in `screens/v4/`, `develop-*` and `branch-*`, light and dark, 1100 and 1440 px):

| Region                                                  | Develop                                                                    | Branch                                                                                              | Verdict                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Title row                                               | y 32, h 24                                                                 | same                                                                                                | identical (0 differing pixels)                       |
| Counters + buttons                                      | one line; "Repartir en partes iguales" at x 663 (1100) / 1003 (1440), y 72 | same x, y, size                                                                                     | identical, buttons on the right on the same line     |
| Weights text                                            | "⚠ 6 / 100 puntos. Faltan 94 para llegar a 100"                            | "Pesos: 6" + tooltip                                                                                | intended (#722)                                      |
| Toolbar (search, "Solo con errores", "Aplicar a todas") | y 134, h 54                                                                | same                                                                                                | identical (0 differing pixels)                       |
| "Aplicar a todas" menu and dialog                       | rendered                                                                   | rendered                                                                                            | dialog box pixel-identical; menu identical           |
| Collapsed card                                          | h 80, "2 pts"                                                              | h 80, "Peso 2 · ≈ 33,33 %"                                                                          | identical except the percentage text (intended)      |
| Notice (manual mode)                                    | callout inside every expanded card                                         | one tight line above the first card                                                                 | intended; cards below move down 45 px, nothing above |
| Expanded card interior                                  | 514 px: three boxed columns                                                | 318 px: name, class, weight + %, mode on one row; visibility on one line; methods box as on develop | only region allowed to change (-38 %)                |
| Methods block, labels, fields                           | develop styles                                                             | develop styles (shared CSS reverted)                                                                | identical look                                       |

Pixel check: crops of the top 200 px (title, counters, buttons, toolbar) of every develop/branch pair
(light/dark, 1100/1440) differ only inside the weights text box (x 204-537, y 82-98).

Specs adapted where the DOM really changed: `test-card` (the visibility keeps a named `fieldset`
around the shared radio group, so two fieldsets), `test-totals` (short line; the split tooltip is no
longer the first tooltip; new test for the weights tooltip), `class-methods-selector` (new test for
`showManualNotice`).
