# us-11558-mercado-overlays — frontend (marketplace)

Taiga US #11558 "[G11] — Mercado: revisar los modales que no son confirmación (ícono de oferta y
detalle de compra)", origin: G13 overlay audit (US #9176). Tasks: T01 #11572, T02 #11574,
T03 #11576, T04 #11577.

## Objective

The student sees an offer's detail on its routed page and buys from a short purchase
confirmation; the purchase result is announced by toast and `app-order-status`, never by a modal
step. The professor picks the offer icon from an anchored popover instead of a modal.

## Problem and why

- `ui/offer-detail-modal` is a `md` modal that hosts the whole detail (card, effect, stock,
  validity) plus the purchase flow and a result step ("¡Compra exitosa!"). The result step was the
  only announcement of a success: `catalog-page` tried to toast `CONFIRMED`, but through
  `translateOrderStatus`, whose `describeOrderStatus` returns `null` for `CONFIRMED`, so that toast
  never fired.
- `ui/item-icon-picker` opens a `md` `GenericModal` for a single choice among 12–13 tiles.
- Rule (US #9176 and `docs/skills/overlays-and-disclosure/SKILL.md` §1): modals only for
  destructive or blocking decisions; detail goes to a page; results go to toast/callout.

## T01 — Container decision per case (approved by the human on 2026-10-20)

| Case                             | Before                                 | Decision                                                                                                                                                                                                                                        |
| -------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Catalog offer detail             | Inside `offer-detail-modal` (`md`)     | **Routed page** `offer-detail-page` (`/marketplace/course/:courseId/offers/:offerId`), reached from a "view detail" link on the card.                                                                                                           |
| Catalog purchase                 | Same modal, detail + buy + result step | **`GenericModal` `md` as a purchase confirmation only**: item, price, balance and remainder, cancel and buy.                                                                                                                                    |
| Purchase result                  | Result step inside the modal           | **Toast** only for a success (`CONFIRMED`); every other ending (a charge without the item `SETTLED_UNCREDITED`, rejected, cancelled, expired) stays in **`app-order-status`** in the tracking bar. The modal closes once the order is accepted. |
| Purchase request rejected (HTTP) | Error callout inside the modal         | Unchanged: **danger callout inside the confirmation** so the student can retry or cancel without losing context.                                                                                                                                |
| Offer editor icon picker         | `GenericModal` `md`                    | **`GenericPopover`** anchored to the current icon slot.                                                                                                                                                                                         |

### Why

- **`GenericDrawer` is discarded.** It is `@deprecated` in the installed `@2026-p4-fe/ui` 0.10.0
  ("use the table row detail or `generic-edit-view` instead … will be removed in a future major
  version"), and `docs/audits/ui-standardization/10-overlays.md` already states it cannot be the
  standard.
- **The purchase keeps a modal** under exception §1.1 (blocking decision): it spends the student's
  coins and the balance maths must be read before confirming. It is not `GenericConfirmModal`
  because the confirmation shows the item and the balance breakdown, not a single sentence.
- **The detail moves to the page** because it is entity detail (§1 row 1): shareable URL and Back
  work. The page already exists and is richer (explained effect rows, 404/403 states).
- **Buying stays in the catalog.** `offer-detail-page` does not buy ("Buying is out of scope here
  (US-138 / US-139)"); moving the purchase flow (idempotency, tracking, per-course reset, balance
  reload) into the page would double the scope of a 3-point story.
- **Popover for the icon picker**: it is one single choice, not a form; the audit
  (`10-overlays.md`, marketplace plan) recommends `GenericPopover`, which restores focus to the
  trigger. An inline grid would force a layout change in `offer-form`'s `pane-aside`.

### Behaviour that must survive

- Enter-to-buy shortcut of `app-offer-purchase` stays scoped to while the confirmation is open.
- Changing course resets the per-course purchase state and closes the confirmation.
- The tracking bar (`app-order-status` + `app-cancel-order`) shows the order in progress; balance,
  catalog and resources reload on every final status.
- Focus: trapped and `Esc` in the confirmation (kit `useDialogFocus` + `OverlayFocusDirective`),
  returned to the trigger; the popover restores focus to its trigger.

## Constraints

- GitFlow: branch `feature/g11-us-11558-mercado-modales` from `origin/develop` 3760f38ba.
- NO commit, push, PR, merge or deploy without explicit human authorization.
- Quality: `npm run verify` (no local `ng build`). UI kit `@2026-p4-fe/ui` 0.10.0.
- Scope: `src/app/features/marketplace/**` and `src/assets/i18n/{es,en}.json`.
- Parallel work: US #11557 edits `ui/cancel-order/*`, `ui/offer-status-toggle/*` and the same
  dictionaries (`marketplace.cancelOrder.*`, `marketplace.misc.statusToggle.*`). This story does
  not touch those components or keys.

## Tasks

- [x] **T01 #11572** — container decision per case (this document).
- [x] **T02 #11574** — detail link to the page; purchase confirmation without result step; result
      via toast / `app-order-status`.
- [x] **T03 #11576** — `item-icon-picker` to `GenericPopover`.
- [x] **T04 #11577** — remove the detail rows duplicated with the page, i18n es/en, Vitest specs.

## T02 implementation and evidence

### What changed

- **Detail link** (`ui/shop-offer-card`): new `detailLink` input. When set, the offer name inside
  the card's `h3` becomes `<a genericButton variant="link" [routerLink]>`, named by the visible offer
  name (no `aria-label`, so the heading keeps the name too). `catalog-page`
  passes `['/marketplace/course', offer.courseId, 'offers', offer.id]` (route verified in
  `marketplace.routes.ts`), so it also works in the dashboard showcase. The name is the link
  because the compact card has no free row: a separate "Ver detalle" button beside "Comprar"
  would break the measured 352px showcase width for seven-digit prices, and an extra row would
  overflow the fixed 224px card height. The link inherits the heading's font and weight (no faux
  bold on the pixel font) and draws its focus ring inside itself, so the clamped `h3` does not clip
  it.
- **Purchase confirmation without result step** (`ui/offer-detail-modal`, `ui/offer-purchase`):
  removed the `outcome` input, the result card (`generic-status-icon`), its live region and CSS,
  the "Listo" button (`done` output, its focus effect and Enter branch). The title is always
  "Confirmar compra"; the mascot is `idle`, or `oops` after a rejected HTTP request. Kept: price,
  balance, remainder/lack, item identity, facts rows (T04), danger callout with retry/cancel,
  processing-disabled buy button, Enter-to-buy while open, `OverlayFocusDirective`, close on
  course change.
- **Page flow** (`pages/catalog-page`): when the order is accepted, the confirmation closes (only
  if it still shows the bought offer). On the order's final status the state goes back to `idle`
  (`completed` state removed). Only `CONFIRMED` is toasted (success, with the texts of
  `describePurchaseOutcome`; the accepted state carries `offerName` for them). Every other final
  status, `SETTLED_UNCREDITED` included, gets no toast: the tracking bar keeps showing it. The catalog,
  `resourcesChanged` and `header.reloadAccount()` reloads on every final status are unchanged.
- **Tracking bar**: always mounted, so the live region of `app-order-status` exists before its
  text changes and announces "Compra en proceso" and any ending other than a success. With nothing to show (no
  order, or a confirmed one) the bar takes the kit's `tpi-sr-only` class instead of being removed.
  It is no longer hidden while a confirmation is open: that only kept the bar from repeating the
  removed result step, and the modal backdrop already covers it.
- **Finding**: the previous CONFIRMED toast never fired. `translateOrderStatus(i18n, event)`
  returns `null` for CONFIRMED unless `includeConfirmed` is true, so the success was announced only
  by the result step, not twice.
- **i18n**: removed `marketplace.shop.done` (only used by the "Listo" button; no dynamic usage
  found). No key added. No `cancelOrder.*` / `statusToggle.*` key touched.

### TDD evidence

- RED (4 spec files: catalog-page, shop-offer-card, offer-detail-modal, offer-purchase): **10
  failed / 150 passed**. Example:
  `closes the confirmation when the order is accepted (202) and keeps it processing while it runs`
  → `expected <div …> to be null` (the dialog stayed open). The card tests failed with
  `NG0303` (no `detailLink` input yet). The result-step tests of the modal and purchase specs were
  removed (pure deletions, no RED possible).
- One expectation was wrong on the first GREEN run: an event without `reason` uses the generic
  rejection detail ("No pudimos completar la compra…"). The spec was corrected, not the code.
- GREEN: touched specs **160 / 160**; all marketplace page/ui/data-access specs in scope
  **650 / 650 (48 files)**.
- `npm run check:fast`: exit 0. `npm run verify`: see "Verify" below.

### T02 review fixes (approved by the human on 2026-10-20)

- Toast only for `CONFIRMED`; every other ending (`SETTLED_UNCREDITED`, and failures including
  `CANCELLED_BY_STUDENT`) stays in the tracking bar. (`SETTLED_UNCREDITED` lost its warning toast
  in a later approved follow-up, below.)
- Tracking bar always mounted (live region present before its text changes), `tpi-sr-only` while
  empty.
- Card link: `font-weight: inherit`, no extra block padding, inset focus ring
  (`outline-offset: calc(-1 * var(--focus-ring-width))`), no `aria-label`;
  `marketplace.shop.viewDetailAria` removed from both dictionaries.
- New catalog specs: focus back on the card's "Comprar" after the confirmation closes on accept;
  changing course while an order is `accepted` resets the tracking and empties the bar.
- RED: catalog-page + shop-offer-card **8 failed / 124 passed**. Example: "keeps the status live
  region in place before the order exists…" → `expected null not to be null`. Two new specs were
  already green before the fix and stay as regression guards: the focus return (handled by
  `OverlayFocusDirective`) and the purchase/tracking reset on course change (its bar assertions
  were RED). The CSS of the link (weight, focus ring) is not observable in the unit-test DOM and has
  no RED.
- GREEN: catalog-page + shop-offer-card **132 / 132**; marketplace specs in scope **691 / 691 (49
  files)**; `core/i18n` (dictionary parity) **18 / 18**. `npm run check:fast`: exit 0.

### T02 follow-up (approved by the human on 2026-10-20)

- `SETTLED_UNCREDITED` gets no warning toast any more: the tracking bar carries it. The
  `OUTCOME_TOAST` map is gone; the page toasts `success` only for `CONFIRMED`.
  `describePurchaseOutcome` still describes the warning and failure endings, but only its success
  branch is used now.
- The `app-cancel-order` condition reuses `showsTrackedOrder()`, so a focusable cancel can never sit
  in the `tpi-sr-only` bar. Same behaviour.
- The class doc comment of `catalog-page` is re-wrapped to 100 columns.
- RED: catalog-page **2 failed / 109 passed**. "Warns in the tracking bar, not by toast…" and the
  terminal-events loop → `expected "warning" to not be called at all, but actually been called 1
times`.
- GREEN: catalog-page + marketplace `data-access` **574 / 574 (43 files)**. `npm run check:fast`:
  exit 0. Full verify was not re-run for this follow-up.

### Changed files

| File                                                         | +   | −   |
| ------------------------------------------------------------ | --- | --- |
| `data-access/order-status.text.ts` (doc comment)             | 1   | 1   |
| `data-access/purchase-outcome.ts` (doc comment)              | 2   | 2   |
| `pages/catalog-page/catalog-page.component.ts`               | 58  | 41  |
| `pages/catalog-page/catalog-page.component.css`              | 0   | 4   |
| `pages/catalog-page/catalog-page.component.spec.ts`          | 194 | 34  |
| `ui/offer-detail-modal/offer-detail-modal.component.ts`      | 63  | 109 |
| `ui/offer-detail-modal/offer-detail-modal.component.css`     | 0   | 32  |
| `ui/offer-detail-modal/offer-detail-modal.component.spec.ts` | 0   | 50  |
| `ui/offer-purchase/offer-purchase.component.ts`              | 27  | 70  |
| `ui/offer-purchase/offer-purchase.component.spec.ts`         | 1   | 29  |
| `ui/shop-offer-card/shop-offer-card.component.ts`            | 23  | 2   |
| `ui/shop-offer-card/shop-offer-card.component.css`           | 13  | 0   |
| `ui/shop-offer-card/shop-offer-card.component.spec.ts`       | 37  | 1   |
| `src/assets/i18n/es.json`                                    | 0   | 1   |
| `src/assets/i18n/en.json`                                    | 0   | 1   |

Paths are under `src/app/features/marketplace/` unless stated. Most of the modal's `−` is
re-indentation after removing the `@if (outcome())` wrappers.

### Verify

Run with `NODE_OPTIONS=--max-old-space-size=8192`. Without it, the first run died with a JavaScript
heap out-of-memory error inside `ng lint`. After the review fixes, `npm run verify` passes lint:all
(0 errors; 91 warnings, all outside T02 files), Prettier, overlay focus coverage, tokens, UI kit,
check:commits and ui-review. It ends with **exit 1** only because of the pre-existing
`courses/ui/student-course-card` failure (see Known limitations): 1036 / 1037 test files, 14415
passed, 1 failed.

## T03 implementation and evidence

### What changed

- **Popover instead of modal** (`ui/item-icon-picker`): `GenericModal` (`md`) is replaced by
  `GenericPopover` (`placement="bottom"`, `alignment="end"`, `width` 400, `viewportMargin` 16). It
  opens below the slot and towards the left, because the slot sits at the right edge of
  `offer-form`'s `pane-aside`. `offer-form` is unchanged.
- **Trigger**: the kit owns the trigger `<button>`. It sets `aria-label` from `triggerLabel`
  (`marketplace.offerForm.icon.changeAria`, "Cambiar ícono (actual: …)"), plus
  `aria-haspopup="dialog"` (correct: the panel is a non-modal `role="dialog"`), `aria-expanded`
  and `aria-controls`. Our own `<button genericButton>` and its `aria-haspopup` are gone. The 4rem
  slot (sprite, pencil, caption) is now a `<span popoverTrigger class="icon-slot">`. Its
  `:focus-visible` rule is removed because the kit trigger draws the focus ring.
- **Panel**: named by `panelLabel` (`panelTitle`, "Elegí el ícono"). It shows that title
  (`aria-hidden`, so it is not read twice) and the local preview note, then the same option grid:
  `role="group"`, `aria-pressed` on the picked one, options styled through `genericButton`
  `variant="quiet"`. The grid has a fixed `repeat(4, minmax(0, 1fr))`; a container query on the
  panel (`width < 20.25rem`, four 4.5rem slots plus three `--space-3` gaps) drops it to 3 columns
  on narrow viewports. The earlier `auto-fill` minimums (`5rem`, then `4.5rem`) rendered 5 columns
  in the browser despite the 4-column estimate, so the count is no longer left to `auto-fill`.
  Kinds with 12 variants fill 4 × 3; kinds with 13 (chest, XP boost) take a fourth row.
- **Focus**: from the kit. On open the focus goes to the panel, and Tab goes to the first option.
  Esc closes. Picking an option emits `variantSelect` and closes. Both return the focus to the
  slot. `OverlayFocusDirective` is no longer imported, since no `generic-modal`/`generic-drawer`
  is left in the component.
- **i18n**: `marketplace.offerForm.icon.modalTitle` / `modalSub` are renamed to `panelTitle` /
  `panelNote` in `es.json` and `en.json` (same values). No dynamic usage was found; the only
  dynamic key is `icon.variants.<id>`.

### TDD evidence

- RED (`item-icon-picker.component.spec.ts`, rewritten from 7 to 9 tests): **8 failed / 1
  passed**. Only "renders nothing for a kind without variants" passed. Example: "shows the current
  icon on a closed popover trigger that names it" failed with
  `expected undefined to be 'Cambiar ícono (actual: Clásico)'` (no `generic-popover` trigger yet).
  New tests cover:
  - the trigger's `aria-expanded`
  - focus moving into the panel
  - the panel's accessible name and note
  - a pick closing the popover and returning focus to the slot
  - Esc closing without a pick and returning focus to the slot
  - the kit trigger plus the `tpi-btn` options
- GREEN: item-icon-picker folder **16 / 16** (2 files). `offer-form`, `core/i18n` (dictionary
  parity) and offer pages: **220 / 220** (10 files). `npm run check:fast`: exit 0.

### Changed files

| File                                                     | +   | −   |
| -------------------------------------------------------- | --- | --- |
| `ui/item-icon-picker/item-icon-picker.component.ts`      | 69  | 74  |
| `ui/item-icon-picker/item-icon-picker.component.css`     | 26  | 12  |
| `ui/item-icon-picker/item-icon-picker.component.spec.ts` | 74  | 28  |
| `src/assets/i18n/es.json`                                | 2   | 2   |
| `src/assets/i18n/en.json`                                | 2   | 2   |

### Verify

`NODE_OPTIONS=--max-old-space-size=8192 npm run verify` passed:

- lint:all: 0 errors; 91 warnings, none in T03 files
- Prettier
- overlay focus coverage: OK, 599 components
- tokens and UI kit: OK; both report debt below baseline, baselines not touched
- check:commits and ui-review

It ends with **exit 1** only because of the pre-existing `courses/ui/student-course-card` failure
(`expected 3 to be 2`): 1036 / 1037 test files, 14417 passed, 1 failed. `git diff --check`: clean.

### Not checked / open points

- Not checked in a browser. Still to check by hand:
  - panel placement and flip next to `pane-aside`
  - the kit trigger's focus ring (`radius-control`) around the slot (`radius-card`)
  - hover and active lift of the slot inside the kit button
  - the panel's height (4 rows plus title and note)
  - 320px and 200% zoom, light and dark themes
  - NVDA reading the dialog name
- The kit focuses the panel, not the picked option. The panel has no description input, so the
  note is not announced on open. Neither blocks T03; both could become a UI-kit request
  (`initialFocus` / `panelDescription`).

## T04 implementation and evidence

### What changed

- **Rename**: `ui/offer-detail-modal` is now `ui/purchase-confirm-modal` (`git mv` of the 3 files),
  class `PurchaseConfirmModalComponent`, selector `app-purchase-confirm-modal`. `catalog-page`'s
  `isDetailOpen` signal is now `isConfirmOpen`. Spec names and comments are updated
  (`offer-purchase` doc comment, two `catalog-page` test names). `OverlayFocusDirective` stays,
  because the component still hosts `generic-modal`.
- **Slimmer confirmation**: the "Efecto" and "Disponibles" rows are removed. The catalog card
  already shows both: the effect line, and the stock note for a limited offer (an unlimited one has
  no limit to show). Kept:
  - item identity: art, type badge, name, description
  - the balance, price and remainder or lack maths
  - the mascot and the danger callout after a rejected request
  - the `[footer]` with `app-offer-purchase`
- **Validity kept (decision for the human)**: the compact card has a single notes slot. It shows
  the stock of a limited offer and the publication expiry only when the stock line is empty
  (an unlimited offer) or the offer is sold out. A limited offer that is about to expire never shows its
  validity on the card, so the confirmation keeps the "Vigencia" row. It is now the only fact,
  rendered only when the offer has an expiry.
- **Dead data-access code**: `data-access/purchase-outcome.ts` and its spec are deleted. Only the
  `CONFIRMED` branch was used, so `catalog-page` now toasts
  `marketplace.shop.purchaseSuccessTitle` / `purchaseSuccessDetail` directly. The warning and
  failure texts it re-read from `translateOrderStatus` stay covered by the `order-status` and
  `catalog-page` specs. `order-status.text.ts` keeps all its exports, which `app-order-status` uses;
  only its doc comment changed. Nothing in `offer-purchase`, `catalog-offer-view` or
  `shop-offer-view` became unused.
- **i18n**: removed from both dictionaries: `marketplace.shop.effect`, `noEffect`, `available`,
  `unlimited`, `of`. The search covered static keys, template literals
  (`marketplace.shop.${…}` in `lackWords`, `status.${state}`, `publicationStatus.${state}`) and
  the `'marketplace.shop.' + blocked()` concatenation. Every other `marketplace.shop.*` key is
  still used. No `cancelOrder.*` or `statusToggle.*` key was touched.

### TDD evidence

- Before: the focused specs (modal, catalog-page, shop-offer-card, offer-purchase, marketplace
  `data-access`, `core/i18n`) passed **645 / 645 (52 files)**. After the rename alone: modal,
  catalog-page and offer-purchase passed **143 / 143**.
- RED: in the modal spec, "shows the effect and the limited availability" and "shows 'Sin límite'…"
  became "leaves the effect and the stock to the card and the detail page". Result: **1 failed /
  16 passed**, with `expected [ 'Efecto', 'Disponibles', …(3) ] to not include 'Efecto'`.
- GREEN: modal **17 / 17**. The `purchase-outcome` deletion and the key removal are pure dead-code
  deletions. Focused specs plus `ui/order-status`: **678 / 678 (52 files)**.
  `npm run check:fast`: exit 0.

### Verify

`NODE_OPTIONS=--max-old-space-size=8192 npm run verify` passed:

- lint:all: 0 errors, 91 warnings
- Prettier
- overlay focus coverage: OK, 599 components
- tokens and UI kit: OK, baselines not touched
- check:commits (3 commits) and ui-review (85 / 85)

It ends with **exit 1** only because of the pre-existing `courses/ui/student-course-card` failure
(`expected 3 to be 2`): 1035 / 1036 test files, 14413 passed, 1 failed. `git diff --check`: clean.

### Changed files

| File                                                                                  | +   | −   |
| ------------------------------------------------------------------------------------- | --- | --- |
| `ui/offer-detail-modal/*` → `ui/purchase-confirm-modal/*` (`.ts`)                     | 13  | 31  |
| `ui/purchase-confirm-modal/purchase-confirm-modal.component.spec.ts` (renamed)        | 16  | 19  |
| `ui/purchase-confirm-modal/purchase-confirm-modal.component.css` (renamed, unchanged) | 0   | 0   |
| `pages/catalog-page/catalog-page.component.ts`                                        | 15  | 14  |
| `pages/catalog-page/catalog-page.component.spec.ts`                                   | 4   | 4   |
| `ui/offer-purchase/offer-purchase.component.ts` (doc comment)                         | 1   | 1   |
| `data-access/order-status.text.ts` (doc comment)                                      | 2   | 2   |
| `data-access/purchase-outcome.ts` (deleted)                                           | 0   | 45  |
| `data-access/purchase-outcome.spec.ts` (deleted)                                      | 0   | 39  |
| `src/assets/i18n/es.json`                                                             | 0   | 5   |
| `src/assets/i18n/en.json`                                                             | 0   | 5   |

T04 total: 11 files, +51 / −165 (before this document).

## Known limitations / follow-ups

- **Leaving the catalog mid-order** loses the final announcement and the reloads:
  `OrderTrackingService` is provided by `CatalogPageComponent`, so it is destroyed with the page
  (for example after opening an offer's detail page while an order runs).
- **Back from the detail page resets the catalog** filters, search, order and page: they are
  component signals, not query params.
- **Pre-existing failing spec** on `develop`: `courses/ui/student-course-card` › "renders the
  compact row in list view with the course actions" (`expected 3 to be 2`), likely from commit
  `ccb479e91` ("fix(courses): show the action name on the icon-only buttons"). It blocks the
  pre-push `npm run verify` and is unrelated to this story.
