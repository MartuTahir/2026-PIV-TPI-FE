# fix-vitrina-cards-pagination

## Objective

Fix the vertical pager and the alignment/visual hierarchy of the vitrina cards on the
professor's marketplace picker (`/marketplace`, `/marketplace/manage`).

## Problem

- The `generic-pagination` renders its buttons stacked vertically.
- Vitrina cards misalign across a row when a title wraps to two lines, and the visual
  hierarchy puts the yellow progress bar above the course name and the key figure.

## Why

`generic-pagination` (kit 0.10.0) declares `container-type: inline-size`, so it has no
intrinsic width. `justify-self: center` in the page grid shrinks it to ~0px, its
`@container (max-width: 640px)` query fires and the pager collapses to one column.

## Scope

- `src/app/features/marketplace/pages/catalog-manage-list-page/` (pager, page heading)
- `src/app/features/marketplace/ui/vitrina-card/` (card layout and hierarchy)
- `src/assets/i18n/{es,en}.json` only if new copy is needed

Out of scope: page size (fixed by the backend query), server-side changes, the `enter`
mode card (`shop-course-item`), the roadmap.

## Constraints

AGENTS.md, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`,
`docs/skills/ui-standardization/SKILL.md`, `docs/skills/list-views/SKILL.md`. Kit
components and tokens only; any gap gets a `ui-kit#N` issue. No `Co-Authored-By`.

## Tasks

- [x] T1 — Pager laid out horizontally: give `generic-pagination` the full row width.
      Route: inline (one CSS line).
- [x] T2 — Card alignment (priority 1): title clamped to 2 lines with a fixed 2-line
      height and the full name as tooltip; status badge pinned top-right; blocks with a
      stable height; CTA anchored bottom-right.
      Route: delegated writer (template + CSS + spec).
- [ ] T3 — Card hierarchy (priority 2): strong title, key figure under the title in the
      accent color, secondary meta line, progress bar removed or reduced to a thin
      neutral stroke, secondary CTA, whole card clickable with visible hover/focus.
      Route: delegated writer.
- [ ] T4 — Page: heading in the UI font (no pixel font), lighter scope/view controls,
      single accent color for actions.
      Route: delegated writer.

## Acceptance criteria

- The pager shows its controls on one horizontal line at desktop widths.
- In a row, titles, dates, key figures and buttons line up across cards with 1 or 2
  title lines; the button is always in the same position.
- The course name is the first thing read on each card.
- A single accent color for actions.

## Checks

- `npm run check:fast`
- `npx ng test --no-watch` on the touched specs
- Visual check in the running app (`npm run dev`)

## Progress

- 2026-10-21: branch `fix/vitrina-cards-pagination` created from `develop` (`38423d1e5`).
- T1: `.pagination` uses `width: 100%` instead of `justify-self: center`; the kit grid
  (`1fr auto 1fr`) centers the controls. `check:fast` OK. No runnable RED: jsdom has no
  layout or container queries, so the browser check is pending.

- T2 (route: delegated writer): `.vit-head` is a `minmax(0, 1fr) auto` grid so the badges keep
  the top-right track; the title link is clamped to 2 lines (`line-clamp`) with a 2-line
  `min-height`, wrapped in `GenericTooltip` with the full name, enabled only when a
  `ResizeObserver` measures the clamp cutting it. Block order is now head → offers → period →
  progress → CTA; the offers block always renders (empty while loading) with two fixed grid rows;
  the CTA keeps `margin-top: auto`, right-aligned. Choice: no subgrid (conditional blocks and the
  list-view grid areas make it brittle); stable min-heights instead. Checks: RED observed (3 new
  or changed specs failed), GREEN 49/49 on the card and page specs; `check:fast` OK. Clamp and
  heights have no runnable RED in jsdom (no layout). Previous commit: T1 `9c7221d46`.

## Next step

T3.
