---
name: list-views
description: Rules for every list/collection screen (courses, challenges, marketplace, ranking, users, audits): cards/list view toggle, centered pagination, loading/empty/error states and filters, all built from `@2026-p4-fe/ui`. Use before creating or editing any screen that shows more than one item of an entity.
---

# List Views — TPI 2026 Frontend

Complements [`docs/design/SKILL.md`](../../design/SKILL.md), [`accessibility`](../accessibility/SKILL.md) and [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md). Reference implementations: `marketplace/pages/catalog-page`, `challenges/pages/challenge-list-page`, `challenges/pages/challenge-library-page`, `ranking/pages/ranking-page`.

## 1. Every list screen offers two views

**Every collection screen must let the user switch between _cards_ and _list_** (Nielsen: _flexibility and efficiency of use_, _user control and freedom_).

- Use **`GenericViewToggle`** — two-way `mode: ViewMode` (`'cards' | 'list'`). Do not build another switcher (`GenericSegmented` is not a replacement here).
- Place it in the list toolbar, aligned to the end, next to search/filters. All label inputs go through `t` (`groupLabel`, `cardsLabel`, `cardsTitle`, `listLabel`, `listTitle`).
- **Cards view** → responsive CSS grid of `GenericCard` (or the domain card composing `GenericCard`/`GenericTypeCard`/`GenericOfferCard`). Grid in the component CSS, no Tailwind classes:

  ```css
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
    gap: 1rem;
  }
  ```

- **List view** → `GenericTable` (+ `GenericTableCell`, `GenericCellName`) for tabular/dense data, or a `<ul>` of rows for narrative items. Same data, same actions, same order in both views — a view is a presentation change only.
- **Default view**: `cards` for visual/browsing content (courses, marketplace, challenges); `list` is allowed as default for dense admin data (audit, accounts, whitelist). State the default in the page’s JSDoc.
- **Remember the choice** per screen as a UI preference: `localStorage` key `tpi.view.<feature>.<screen>`, wrapped in `try/catch`, validated against `'cards' | 'list'`, falling back to the default. This is allowed under `AGENTS.md` rule 10, which only forbids `localStorage` for auth tokens/roles — same precedent as [`core/i18n/lang-preference.ts`](../../../src/app/core/i18n/lang-preference.ts) (read/write pair, try/catch, validated). There is no shared view-preference helper yet, so each screen writes its own small read/write pair following that pattern; put it in a small store/signal, not in the template.
- Both views keep: same filters, sort, page and selection when toggled (don’t reset to page 1 on toggle).
- If a screen genuinely needs a third mode (grid-compact), **open a UI-kit issue** to extend `ViewMode`; don’t fake it locally.

## 2. Pagination: `GenericPagination`, centered

**Every list with more than one page uses `GenericPagination`.** No hand-made prev/next buttons, no “load more” links, no custom `.pagination-bar` (the legacy ones in `whitelist-admin-page`, `admin-audit-page` are debt — migrate when touched).

- Placed **below** the list, **centered horizontally** in the content column, for both views and all breakpoints.
- Centering is done by the **page’s wrapper** with tokens/plain CSS — never `::ng-deep` into the library:

  ```css
  .pagination {
    display: flex;
    justify-content: center;
    padding-block: var(--space-4, 1rem);
  }
  ```

  If the library’s internal layout (summary line + size select + pager) can’t be centered through its host, **open a UI-kit issue** (“GenericPagination: expose centered layout”) and leave `// TODO(ui-kit#N)`.

- Bind every input; none of the labels may be left at its default if the default isn’t translated. **Pending**: `common.pagination.*` below doesn't exist yet in `es.json`/`en.json`; add it (in both files, or `dictionaries.spec.ts` fails) the first time you wire up `GenericPagination`:

  ```html
  <!-- Hide only when everything fits on one page AND there's no size select to offer
       (§2 below); passing pageSizeOptions, as here, means it stays visible. -->
  @if (total() > pageSize() || pageSizeOptions.length > 0) {
  <div class="pagination">
    <generic-pagination
      [(page)]="page"
      [(pageSize)]="pageSize"
      [pageSizeOptions]="[10, 12, 20]"
      [total]="total()"
      [noun]="'challenges.noun' | t"
      [showingLabel]="'common.pagination.showing' | t"
      [ofLabel]="'common.pagination.of' | t"
      [pageSizeLabel]="'common.pagination.pageSize' | t"
      [navLabel]="'common.pagination.nav' | t"
      [previousLabel]="'common.pagination.previous' | t"
      [nextLabel]="'common.pagination.next' | t"
      [pageLabel]="'common.pagination.page' | t"
    />
  </div>
  }
  ```

- `page` is **zero-based** in the component; the backend `PaginatedResponse<T>` / `PaginationMeta` page base must be mapped in the data-access layer, not in the template.
- Page size options are multiples that fill the card grid evenly (12/24/48 for 3- and 4-column grids). Pass `[]` to hide the size select when the server fixes it.
- Items per page follow the kit: 10, 12 or 20.
- Changing filters, search or page size resets `page` to 0. Changing **only** the page must scroll/move focus to the top of the list (focus the list heading or container with `tabindex="-1"`) and announce the new range via the live region (Nielsen: _visibility of system status_).
- Hide the pager when `total` fits in one page and there is no size select to show.
- Server-side pagination for any collection that can exceed one page; never fetch “all” and slice on the client unless the dataset is bounded and tiny.

## 3. States every list must implement

| State        | Component                                                             | Rules                                                                                             |
| ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Loading      | `GenericSkeleton` shaped like the active view (cards vs rows)         | `aria-busy="true"` on the list container; avoid layout jump; no spinner-only screens.             |
| Empty        | `GenericEmptyState`                                                   | Explains why and offers the next step (“Create your first challenge”, “Clear filters”).           |
| Filtered-out | `GenericEmptyState` with a “Clear filters” `GenericButton`            | Distinct copy from the truly-empty state.                                                         |
| Error        | `app-error-state` with “Retry” (T-11; until then `GenericEmptyState`) | Plain-language message and how to continue; retry calls `resource.reload()`. No raw status codes. |
| Loaded       | Cards grid or table + pagination                                      | Result count announced in a live region when filters change.                                      |

## 4. Toolbar & items

- Toolbar order (start → end): search (`GenericSearchField`) → filters (`GenericSelect`/`GenericSegmented`; many filters go in a `GenericDisclosure`, not a modal) → sort → `GenericViewToggle`.
- Item primary action = one obvious target (the title link / card button). Secondary actions in a `GenericDropdown`. Destructive actions confirm per [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md).
- Cards expose the same data as table columns; long per-item detail goes in a `GenericDisclosure` or a detail page — not a modal.
- Status/grade/difficulty use `Generic*Badge` with **text or icon, never color alone**.

## 5. Checklist

- [ ] `GenericViewToggle` present; both views render the same data/actions; choice remembered (`tpi.view.*`).
- [ ] `GenericPagination` used, wrapped in a centered container, all labels translated; page zero-based mapping in data-access.
- [ ] Filters/search/page-size reset page; page change moves focus and announces.
- [ ] Loading (`GenericSkeleton` + `aria-busy`), empty, filtered-out and error states implemented.
- [ ] Table has `<th scope>` and caption/`aria-label`; cards list is a `<ul>`/`role="list"` with a heading per card.
- [ ] Works at 320px and 200% zoom in both views; keyboard-only pass done.
- [ ] No new modals for detail/edit/filter; no custom pagination.
