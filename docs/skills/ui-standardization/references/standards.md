# UI standards: one way per problem

Source: section 1 ("2b. UI standards") and section 0.3 of `docs/audits/ui-standardization/README.md`,
kit `@2026-p4-fe/ui` 0.10.0. Every visible text goes through `t`. Shared texts live under
`common.actions.*`, `common.states.*`, `common.forms.*`, `common.filters.*`, `common.toast.*` and
`common.pagination.*` (the keys that exist today are listed in `src/assets/i18n/es.json` under `common`).

## Contents

1. Page layout
2. Tables and lists
3. Pagination
4. Loading
5. Empty and error states
6. Filters and search
7. Selection controls
8. Forms
9. Buttons and actions
10. Overlays
11. Action feedback
12. Status and secondary navigation
13. Decisions that override older docs (audit 0.3)

## 1. Page layout

- The shell (`main.content`) owns the only outer padding, `--shell-pad-*` (top/inline/bottom
  22/32/32px; 18/16/84px at 820px and below). A page adds no padding and no intermediate layout adds
  any either. Never a `<main>` inside a feature.
- No page width: no `max-width`, no `margin-inline: auto` on the page. The former `wide` 75rem,
  `narrow` 64rem and `form` 32rem widths are gone; plan lines that still say "ancho `narrow`"
  (CC-06, PR-08) predate this decision. A standalone form may cap the form element (not the page)
  at 32rem.
- Page root: `<app-page>` from `core/layout/page` (T-06) on detail and inner screens, optional on a
  section's main screens (see `docs/design/navigation.md`), with
  `display: grid; gap: var(--page-gap)` (1.25rem, declared by the shell). Maps, the IDE and 3D views
  go edge to edge with `data-shell-mode="fullbleed"`.
- Header: handled by `<app-page>`: automatic back link to parent crumb (or explicit `[backLink]`),
  `GenericTitle` level 1 (level 2 only under a layout that already has the `h1`); optional
  `GenericSubtitle`; actions on the right in `<div actions>` with `flex-wrap`.
  Tabs that change the URL use `<generic-nav-tabs>` with `link` on each item.
- Sections: `GenericSectionCard` when titled, `GenericCard padding="md"` otherwise. Never a card made
  of border + radius + surface + padding in feature CSS.
- Spacing only with `var(--space-*)`, plus `var(--page-gap)` between top-level blocks.
  One page breakpoint: `@media (width <= 40rem)`.

```html
<app-page [title]="'x.title' | t" [backLink]="['/courses', id()]" [backLabel]="'x.back' | t">
  <div actions><generic-button>{{ 'x.create' | t }}</generic-button></div>
  <generic-section-card [title]="'x.section' | t" [headingLevel]="2">...</generic-section-card>
</app-page>
```

## 2. Tables and lists

- Records with 3+ comparable attributes: `GenericTable`. Feeds, histories, inventories:
  `GenericListItem` inside `role="list"`. Catalogs to browse: grid of `GenericCard`
  (`repeat(auto-fill, minmax(min(16rem, 100%), 1fr))`).
- `GenericViewToggle size="control"` only when the same collection is browsed (cards) and compared
  (table). Persist the choice with the shared helper (`persisted-view-mode`).
- `GenericTable` defaults: `caption` and `emptyMessage` always (translated), `rowKey="id"`,
  `searchable=false` (search lives in the filter bar), `[pageSize]="rows().length"` when the server
  paginates, `sortable` only when all data is on the client, `priority: 'secondary'` on every column
  that does not identify the row or its state, `align: 'right'` for numbers.
- Native `<table>`: until it migrates, every `th` has `scope="col"`.
- Row actions: one action, a `ghost sm` button in the `actions` cell (`<a genericButton>` if it
  navigates); two or more, or any destructive one: `[actions]` + `actionsMode="menu"`.
- Dates: only `dd/MM/yyyy` and `dd/MM/yyyy HH:mm`, through the shared formatter that reads the
  locale from `I18nPort`. Never a literal `'es-AR'`.

## 3. Pagination

- `GenericPagination` centered under the list, server side. Page size 10 (list) or 12 (cards);
  screens that must not scroll measure with `GenericFitPage`. `[pageSizeOptions]="[]"` unless the user
  needs it (`[10, 20, 50]` / `[12, 24, 48]`). Backoffice lists keep about 6 cards / 8 rows until T-01
  (see section 13).
- Page in the URL from 1 (`?page=2`, omitted on page 1). A change of search, filter, sort or size
  resets to the first page. On the market tabs and Movimientos (staff economy), show the pager whenever
  the list has items (`total > 0`), even when it all fits on one page; hide it only on the empty
  state. Every other list still shows it only when `total > pageSizeOptions[0]` (see the
  snippet below), pending a follow-up migration to the `total > 0` rule. An empty page with
  `total > 0` jumps to the last page. (URL and server behaviour are logic: see the scope rule in SKILL.md.)
- Always bind the `common.pagination.*` labels. Never the internal pager of `GenericTable` for real
  pagination, never a hand-made previous/next.

```html
@if (total() > pageSize) {
<generic-pagination
  [(page)]="page"
  [pageSize]="pageSize"
  [pageSizeOptions]="[]"
  [total]="total()"
  [noun]="'x.noun' | t"
  [showingLabel]="'common.pagination.showing' | t"
  [ofLabel]="'common.pagination.of' | t"
  [navLabel]="'common.pagination.nav' | t"
  [previousLabel]="'common.pagination.previous' | t"
  [nextLabel]="'common.pagination.next' | t"
  [pageLabel]="'common.pagination.page' | t"
  [pageSizeLabel]="'common.pagination.pageSize' | t"
/>
}
```

## 4. Loading

- First load of a detail, form, workspace or 3D view: `GenericPageLoading`, kept mounted and driven
  by `[loading]="res.isLoading() && !res.hasValue()"` (not wrapped in `@if`).
- First load of a list or section: `GenericSkeleton` shaped like the view (`card`, or `text` with
  `[lines]="1"` per row), as many as the page size; `[attr.aria-busy]` on the container and one
  `tpi-sr-only` status text in an always-mounted `role="status"`. Do not put `aria-*` on
  `generic-skeleton` itself.
- Reload (filters, page, `reload()`): keep the content, set `aria-busy`, announce in the same status
  region. Never swap the content for a spinner.
- Button action: `GenericButton [disabled]="saving()"` + a translated label change ("Guardando…").
  No spinner inside the button. `GenericSpinner` always has a translated `label`, and only `sm`
  outside `GenericPageLoading`.

## 5. Empty and error states

- Empty: `GenericEmptyState` with `title` and `description`; `[action]` (`primary sm`) only when there
  is a next step. Never `<p class="empty">`, never a `GenericCallout info`.
- Filtered empty: its own `GenericEmptyState` branch (`common.states.filtered.*`) with a `ghost sm`
  "Limpiar filtros" in `[action]`.
- Load error that leaves the region empty: `app-error-state` (`core/ui/error-state`, T-11, added by
  PR #921; check that it is in the code before using it). It wraps
  `GenericEmptyState` in `role="alert"` and draws the "Reintentar" (`ghost sm`) itself: pass
  `title`, `description` and `retryLabel`, bind `(retry)="resource.reload()"`, and use
  `[retryDisabled]` while the server asks to wait. The way out goes in a child with the `stateAction`
  attribute. Until T-11 is in the code: `GenericEmptyState` inside `<div role="alert">`, "Reintentar"
  (`ghost sm`) in `[action]`.
- Partial error (one section fails, other data stays): `GenericCallout tone="danger"` (`warning` if
  stale data is shown), retry in `[action]`, `density="compact"` inside panels.
- 403/404: `app-error-state` with `errors.byType.<slug>`, no `retryLabel` (no retry), and an
  `<a genericButton stateAction>` way out. Until T-11 is in the code: `GenericEmptyState` with the
  same texts and an `<a genericButton action>` way out.
- Projected children of `GenericEmptyState` need the `action` or `icon` attribute, or they are
  dropped.
- Once T-11 lands, feature-specific error components (`app-accounting-load-error`,
  `app-consumption-state`, `app-manage-forbidden-state`) move to `app-error-state`
  (`core/ui/error-state`).

## 6. Filters and search

- One bar above the list: `<div class="filter-bar" role="search" [attr.aria-label]>` (or
  `shared/ui/list-filter-bar`), in this order: `GenericSearchField` (debounce 300 ms when it queries
  the server, Enter applies now); `GenericSelect` with a visible label per single-choice filter
  (`GenericSegmented` for 2 to 4 short options); `GenericFilterChips [multiple]="true"` for
  multi-choice; `GenericCheckbox` for booleans; two `GenericInput type="date"` for a date range; sort
  (`GenericSelect`); then `GenericViewToggle size="control"`.
- More than 3 filters: the secondary ones go in a `GenericDisclosure`. End the bar with a `ghost sm`
  "Limpiar filtros (n)" (only with active filters) and a visible `role="status"` result count.
- Routed screens keep `q`, each filter, `sort`, `page` (from 1) and `size` in the URL
  (`replaceUrl: true`, defaults omitted). If the list paginates on the server, the filter runs on the
  server too. (Logic: out of scope unless asked.)

## 7. Selection controls

- Action, not a value: `GenericDropdown`. Never to hold a value (sort, filter, page size).
- Yes/no: `GenericSwitch` for a setting with immediate effect, or to show/hide part of a form;
  `GenericCheckbox` in forms, consents and filter bars.
- One option out of:
  - 2 to 4 that switch a view or mode: `GenericSegmented`
  - 2 to 5 in a form: `GenericRadioGroup`
  - 2 to 6 that decide what comes next and need a description: `GenericOptionCards`
  - 5 to ~15, or little room: `GenericSelect` (`groups` when categorized, `variant="listbox"` only
    for `badge`/`marker`)
  - more than ~15, or loaded from the server: searchable combobox (`app-searchable-select` until
    ui-kit#162)
- Several options: `GenericFilterChips multiple` in filters; `GenericCheckbox` list in a
  `fieldset`/`legend` in forms.
- Every control has an accessible name: visible `label`, or the `ariaLabel` input. Never
  `aria-label`/`[attr.aria-label]` on a `generic-*` host, never a wrapping `role="group"` as the only
  name. "All" is an explicit first option with value `''`.

## 8. Forms

- State with Signal Forms (`form()` + `[formField]`); shared rules and `errorOf` in `core/forms`
  (T-10). Only `Generic*` fields: `GenericTimeField`, `GenericDateTimeField`, `GenericColorField`,
  `GenericOtpInput`, `GenericInput type="password" revealable`. No native `type="time"`,
  `datetime-local` or `color`.
- Required: `required()` in the schema (the kit shows `*`) plus one `common.forms.requiredLegend`
  line above the first field.
- Errors appear on blur or on submit, whichever comes first, then update live. On submit with
  errors, focus the first `[aria-invalid="true"]`. Always the field `[error]` input, never a
  hand-made `<p class="field-error">`. Messages say what to do ("Ingresá tu email.").
- The submit button stays enabled; it is disabled only while sending, with "Guardando…".
  Footer: Cancel `ghost` on the left, action `primary` (or `danger`) on the right.
- Unsaved changes: `GenericEditView [dirty]` when editing a record; elsewhere the single
  `unsavedChangesGuard` in `core/guards` with `GenericConfirmModal`.

## 9. Buttons and actions

- Action: `<generic-button>`. Navigation: `<a genericButton routerLink>`. Back:
  `<generic-back-link [link]>`. Icon only: `iconOnly` + `ariaLabel` + `<generic-icon>`, never a
  character (✕ ‹ › ↑ ↓ + −) and never `title` as the name. Never `.tpi-btn` by hand.

| Intent                                     | variant                                               | size                                                     |
| ------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------- |
| Main action (one per region, on the right) | `primary`                                             | `md`; `sm` in cards, rows, toolbars; `lg` only in `auth` |
| Alternative                                | `secondary`                                           | same as the primary next to it                           |
| Row action, retry, cancel                  | `ghost`                                               | `sm` (cancel: same as the primary)                       |
| Destructive trigger in a row or list       | `ghost` + `destructive` (or menu item `danger: true`) | `sm`                                                     |
| Main destructive action of a screen        | `danger`                                              | `sm`                                                     |
| Confirm a destructive action               | `GenericConfirmModal destructive`                     | component default                                        |
| Reward or redeem (economy only)            | `gold` / `success`                                    | `sm` / `md`                                              |

- Legacy `cyan`, `magenta` and `green` are not allowed. A success message is never `gold`.
- Every action that deletes, revokes or discards data asks for confirmation.

## 10. Overlays

- Confirm: `GenericConfirmModal` (`destructive` when it deletes, revokes or discards; `confirmLabel`
  is a verb). When it waits for the server it stays a `GenericConfirmModal` with
  `[closeOnConfirm]="false"`, `[confirmDisabled]="busy()"` and `[cancelDisabled]="busy()"` (both,
  so Esc and Cancelar cannot drop the request) and `[(open)]`; the host closes it when the request
  answers. Exception: it asks for a value: `GenericModal size="sm"` with `[dismissable]="!busy()"`,
  buttons in `<div footer>` (not `slot="footer"`), always `(closed)` or `[(open)]` (never `(close)`).
  Still missing in the kit (K11): a live status while busy, so the "…ing" label of a disabled confirm
  button is not announced to screen readers.
- Create or edit: routed page, or `GenericEditView` for a record of a list. No new `GenericDrawer`
  (deprecated in 0.10.0). Row detail: `GenericTableRowDetail` or a page. Backoffice lists keep the
  `GenericDrawer` for add-flows and row details until T-01 (see section 13).
- Help: `GenericTooltip` for a one-line hint on a focusable trigger; `app-help-hint` to define a
  concept. Never the native `title` attribute for information. `<details>`: `GenericDisclosure`.
- Menus: `GenericDropdown`; account: `GenericAccountMenu`; anchored panel: `GenericPopover`; dense
  content: `GenericDisclosure`; uploads: `GenericFileModal`. Never open a modal on page load, never a
  modal just to say "OK".
- No `::ng-deep` to restyle kit components.

## 11. Action feedback

- One message, one channel. Success: toast `success` through `core/services/toast.service.ts`
  (never `ToastService` from the kit directly). Failure of a form or a load: `GenericCallout danger`
  next to what failed (the request carries `SKIP_ERROR_TOAST`). One-off action failure: the
  interceptor's `danger` toast, the screen adds nothing. Field error: the field `[error]`.
- A callout inside a host live region gets `[live]="false"`; no `role` on a callout host; no
  `aria-live` on `<main>` or page roots.
- Only current tones: `info`, `success`, `warning`, `danger` (`neutral` only in toasts).
- Announcements without a visible element go through `AnnouncerService` on `LiveAnnouncer` (T-13);
  hidden text uses `tpi-sr-only`, never a local `.sr-only`/`.visually-hidden`.

## 12. Status and secondary navigation

- State: `GenericBadge` with the shared map `core/ui/status/status-tone.ts` (T-09). Features map
  their enum to a family and never pick a color:

| Family                                   | tone      | appearance | icon           |
| ---------------------------------------- | --------- | ---------- | -------------- |
| done (finished well, current)            | `success` | `soft`     | `check`        |
| running (in progress, in use)            | `primary` | `soft`     | `clock`        |
| attention (waits for a person, warning)  | `gold`    | `soft`     | `alert`        |
| failed (failed, rejected, critical)      | `danger`  | `soft`     | `close`        |
| idle (inactive, draft, archived, queued) | `neutral` | `outline`  | none or `lock` |

- `size="sm"` in rows, lists and cards; `md` only in a detail header. Never `solid` or legacy
  tones. Always translated text (never a raw enum like `ACTIVO`); `GenericStatusLabel` when the state
  needs a detail line. Hand-made state pills (`.tpi-offer-state`) become `GenericBadge`.
- Tabs: the option changes the URL: `GenericNavTabs` with a `genericNavTabLink` template and
  `routerLink`; it switches panels of the same page: `GenericTabs` with `panelId()`/`tabId()` wired;
  it filters a list: not a tab (`GenericSegmented` or `GenericSelect`). Never `GenericTabs` inside
  `<nav>`.
- Back: `GenericBackLink [link]` with a label that names the destination; `href` only for external
  URLs. Breadcrumb items without `href` (navigate in `itemClick`).
- Steps: `GenericStepper` for wizards, `GenericProgress` for a read-only run.

## 13. Decisions of the audit (0.3) and their precedence

Precedence is the one in `docs/design/SKILL.md`: `AGENTS.md` > accessibility > skills. These
decisions win over `list-views`, `overlays-and-disclosure` and `ui-review/rules.md` until T-01
updates them. They never override `AGENTS.md`.

**Pending T-01:** `AGENTS.md` ("Design & UI Skills", Backoffice lists, LLM providers as the
reference) still asks for about 6 cards / 8 rows per page and a `GenericDrawer` for add-flows and row
details. On Backoffice lists follow `AGENTS.md`, and say in the PR that decisions 2 and 3 wait for
T-01. On every other screen, decisions 2 and 3 apply.

1. Load error: decided by the situation (empty region: `app-error-state` once T-11 is in the code,
   until then `GenericEmptyState` in `role="alert"`; partial: `GenericCallout danger`), not by the
   component.
2. Items per page: 10 in lists, 12 in cards (not 6/8, not 20 by default).
3. Drawer: no new `GenericDrawer`; page, `GenericEditView` or `GenericTableRowDetail`.
4. `GenericConfirmModal` exists and is the standard, also when it waits for the server
   (`closeOnConfirm` off, `confirmDisabled` and `cancelDisabled` while busy). Exception: it asks for
   a value: `GenericModal size="sm"`. K11 still owes a live busy status.
5. Cancel is `ghost`.
6. Submit button stays enabled while the form is invalid; disabled only while sending.
7. Boolean filter: `GenericCheckbox`. `GenericSwitch` only for saved settings or form toggles.
8. View toggle only on collections that are both browsed and compared, not on every list.
9. `GenericTabs` only to switch panels; never to filter.
10. Common i18n namespace: `common.actions.*` (cancel, save, saving, retry, clearFilters, back),
    `common.states.*` (filtered, loadError, network), `common.forms.*`, `common.filters.*`,
    `common.toast.*`, `common.pagination.*`.
11. `ui-kit#102` is a merged PR, not an open gap; stale `ui-kit#N` references are cleaned in T-18.
