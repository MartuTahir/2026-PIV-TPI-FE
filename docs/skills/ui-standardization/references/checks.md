# Self-check before the PR

Source: section 5 of `docs/audits/ui-standardization/README.md`. Today the harness only blocks
`check:tokens` (colors, `font-size`, `font-family`, unknown tokens) and `check:ui-kit` (native
controls); `npm run ui:review -- <feature>` suggests more. The rules below are proposed and not
enforced yet, so check them yourself on the files you touched. Grep is enough for most of them.
Exclude `src/app/features/roadmap/**` from every search: the roadmap is outside this skill.

## Templates (`.html` and inline `.ts` templates)

| Rule                       | Look for                                                                                                                           | Fix                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `select-name`              | `<generic-select>` without `label` or `ariaLabel`                                                                                  | add one                            |
| `host-aria-label`          | `aria-label` / `[attr.aria-label]` on a `generic-*` host that has `ariaLabel` or `label`                                           | use the input                      |
| `back-link-href`           | `<generic-back-link>` with `href` starting with `/` or an array                                                                    | `[link]`                           |
| `unknown-output`           | an output not declared in the `.d.ts` (e.g. `(close)` on `generic-modal`); `slot="footer"`                                         | `(closed)`; `footer` attribute     |
| `modal-open-without-close` | `generic-modal` with `[open]` but no `(closed)`, `(openChange)` or `[(open)]`                                                      | wire one                           |
| `empty-state-child`        | direct child of `generic-empty-state` without `action` or `icon`                                                                   | add the attribute                  |
| `spinner-label`            | `<generic-spinner>` without `label`                                                                                                | translated label                   |
| `legacy-tone`              | `cyan`, `magenta`, `green`, `red` in `variant`/`tone`; `appearance="solid"`; `tone` on `generic-modal`; `.ts` maps returning those | current tones                      |
| `hand-made-confirm`        | `generic-modal` with a `danger` button and a cancel button                                                                         | `GenericConfirmModal`              |
| `native-title`             | `title="..."` on native elements other than `iframe`/`abbr`                                                                        | `GenericTooltip` / `app-help-hint` |
| `button-navigates`         | `generic-button` with `routerLink` or a `(click)` that calls `navigate`                                                            | `<a genericButton routerLink>`     |
| `char-icon`                | a button whose only content is ✕ ‹ › ↑ ↓ ▲ ▼ + − ? ⠿ ←                                                                             | `<generic-icon>` + `ariaLabel`     |
| `icon-only-name`           | `iconOnly` without `ariaLabel`                                                                                                     | add it                             |
| `nested-main`              | `<main` inside `src/app/features/**`                                                                                               | `section.page`                     |
| `tabs-in-nav`              | `<generic-tabs>` inside `<nav>`, or without `role="tabpanel"` panels                                                               | `GenericNavTabs` or wire panels    |
| `callout-in-live-region`   | `generic-callout` without `[live]="false"` inside `aria-live`/`role="status"`/`role="alert"`; `role` on the callout host           | `[live]="false"`, drop the role    |
| `table-caption`            | `generic-table` without `caption` or `emptyMessage`                                                                                | add both, translated               |
| `pagination-labels`        | `generic-pagination` without `[navLabel]`                                                                                          | bind all `common.pagination.*`     |
| `page-size`                | literal `pageSize` other than 10, 12, 20; options other than `[10, 20, 50]` / `[12, 24, 48]`                                       | 10 / 12                            |
| `i18n-literal`             | fixed text or `label`/`title`/`placeholder`/`aria-label` in the template                                                           | the `t` pipe                       |
| `stale-kit-ref`            | `ui-kit#N` pointing to a closed issue or a PR                                                                                      | remove the workaround              |

## CSS

| Rule         | Look for                                                 | Fix                       |
| ------------ | -------------------------------------------------------- | ------------------------- |
| spacing      | `padding`/`margin`/`gap` with literal `px`/`rem`         | `var(--space-*)`          |
| `ng-deep`    | `::ng-deep` in features                                  | kit input or token        |
| `sr-only`    | local `.visually-hidden` / `.sr-only`                    | `tpi-sr-only`             |
| page padding | `:host { padding }` or horizontal padding on a page root | remove; the shell pads    |
| breakpoint   | `max-width: 640px`-style media queries                   | `@media (width <= 40rem)` |
| kit classes  | `.tpi-btn`, `.tpi-empty` written by hand                 | the component             |

## TypeScript

- No `ToastService` imported from `@2026-p4-fe/ui` in features: use `core/services/toast.service.ts`.
- No new `GenericDrawer` import.
- No `confirm()` / `alert()`.
- No literal `'es-AR'`.
- No `new ResizeObserver` for page size: `GenericFitPage`.

Then run `npm run check:fast` and the specs of the touched feature (`npm run test`). A harness
baseline may go down, never up.
