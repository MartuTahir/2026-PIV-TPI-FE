# Kit gaps (K1 to K15)

Source: section 4 of `docs/audits/ui-standardization/README.md`. The `Kn` labels are drafts; when an
issue is published in `2026-P4-FE/2026-PIV-TPI-UI-KIT`, cite it as `ui-kit#N` instead of `Kn`. To open
one, use `npm run ui-kit:issue`. Never hardcode a workaround silently.

## How to handle a task blocked by the kit

1. Do every part of the task that does not need the missing feature.
2. For the part that does, keep the current behaviour and add `TODO(ui-kit#N)` (or `TODO(ui-kit#Kn)`
   while unpublished) next to it, with one line on what is missing.
3. Say in the PR which parts wait for the kit.

## Already solved in 0.10.0: adopt, do not ask

| Old request                                                               | Now                                        |
| ------------------------------------------------------------------------- | ------------------------------------------ |
| confirmation modal                                                        | `GenericConfirmModal`                      |
| `routerLink` in `GenericBackLink` (#104)                                  | `[link]`                                   |
| groups and `ariaLabel` in `GenericSelect` (#105), badge per option (#116) | `groups`, `ariaLabel`, `variant="listbox"` |
| `control` size of the view toggle (#113), visible search label (#114)     | available                                  |
| date and time picker (#82)                                                | `GenericDateTimeField`                     |

Workarounds and comments that cite these (`ui-kit#103`, `#104`, `#113`, `#114`, `#116`) are stale and
go away with the swap.

## Open gaps

| #   | Draft title                                                                                        |
| --- | -------------------------------------------------------------------------------------------------- |
| K1  | app-level default labels for kit components (i18n)                                                 |
| K2  | server-side mode and controlled pagination for `GenericTable`                                      |
| K3  | per-row actions, selection, grouping, stacked mobile layout and loading in `GenericTable`          |
| K4  | pagination: single-page hiding, alignment, compact variant, unknown total                          |
| K5  | accessible loading regions for lists, tables and sections                                          |
| K6  | button busy state, icon input, pressed state, missing icons                                        |
| K7  | empty state: error tone, live region, heading level, default slot                                  |
| K8  | filters: debounced search, filter bar, date range, multi-select                                    |
| K9  | accessible names and states on choice controls                                                     |
| K10 | Signal Forms support, required affordance, form actions (`touch`)                                  |
| K11 | busy confirm, cancellable close, drawer replacement, context menu                                  |
| K12 | toast title, action and dedupe key; dismissible callout                                            |
| K13 | badge icon, translatable domain badges, router links in breadcrumb and nav tabs, read-only stepper |
| K14 | drag to reorder (no issue)                                                                         |
| K15 | `GenericPageHeader`, page width tokens, actions slot in `GenericSectionCard`                       |
| K16 | stacked segments in `GenericProgress`, tone of the status of `GenericSectionCard`                   |

Existing issues referenced by the plans: `#152`, `#161`, `#162` (searchable combobox; until then
`app-searchable-select`), `#163`, `#164`.
