# Add-component dialog: compact framework cards, framework first

Branch: fix/component-stack-cards · Base: origin/develop @ 14169c40a · Runner: `npm run test` (never `ng build`)
Delivery: work-unit commits on the branch; no push, no PR without explicit authorization.

## Specs

S1. **The framework cards are smaller inside the add-component dialog.** `app-web-stack-selector`
gains an optional `size` input with values `'md' | 'sm'`, default `'md'`. `'md'` renders exactly as
today (wizard untouched, existing specs unchanged). `'sm'` renders every card as one compact row:
art slot `24px` (brand image or glyph), card padding `--space-1 --space-2`, title and persistence
on one line each, persistence in words only when it is not `none`, and `min-height` no greater than
`40px`. No literal colours and no literal font sizes: only `--tpi-*`, `--fs-*`, `--space-*`.

S2. **The framework block is reordered to come first.** In `component-add-dialog` the framework
block is rendered **above** the technology cards. Choosing a framework selects the technology that
framework is written in, because the stack already names the language; the technology cards stay
visible and reflect that choice. Choosing "no specific stack" leaves the technology choice free.
The remaining order stays function → framework → technology → name → root path → examples.

S3. **The block fits without scrolling.** With the five cards the dialog renders at `'sm'`, the grid
is two columns and `grid-auto-flow: row` (three rows), independent of the viewport width, so the
whole block fits inside the modal without an inner scrollbar at 200% zoom.

S4. **Accessibility is unchanged.** Still a labelled `fieldset` with one native radio per card, one
roving tab stop, arrow keys skipping disabled cards, the disabled reason read through
`aria-describedby`, visible `:focus-visible`, and no information carried by colour alone. The compact
variant keeps every one of those; keyboard navigation specs keep passing.

S5. **The wire contract is untouched.** The request still carries `stack_id` only when a stack is
chosen, `technology_id` of the chosen technology and `include_examples`; the store and the models do
not change shape.

S6. **Every existing spec keeps passing** (`npm run test`), including
`web-stack-selector.component.spec.ts` and `component-add-dialog.component.spec.ts`.

## Tasks

| ID  | Specs      | Route  | Status |
| --- | ---------- | ------ | ------ |
| T1  | S1, S3, S4 | inline | done   |
| T2  | S2, S5     | inline | done   |
| T3  | S6         | inline | done   |

## Log

L1 (2026-11-03) — User report, verbatim: "reordenar la pantalla con cards mas chicas de los
frameworks dentro de la creacion del componente".

L2 (2026-11-03) — Current state: `web-stack-selector` already draws compact one-row cards in a
2-column × 3-row grid, but its breakpoint is a viewport media query (`max-width: 900px`), so inside
the dialog's narrow modal the cards keep the wizard padding and the block is tall. The dialog
renders the block between the technology cards and the name field
(`component-add-dialog.component.ts`, `stackChoices()` filters by `technologyId`).
