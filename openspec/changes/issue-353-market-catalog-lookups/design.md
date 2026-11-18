# Design: Market staff screens without reading the whole catalog (tpi-market#353, front)

## Context

`CatalogManageService` (`features/marketplace/data-access/catalog-manage.service.ts`) already has
`catalogPageResource(query)` (one server page, `httpResource`, quiet errors) and the paging helpers
of `catalog-paging.ts`: `debouncedTerm`, `lastLoaded`, `clampToLastPage`. The catalog, auctions and
chests manage lists use them. This change moves the five remaining market screens onto them and onto
the two contracts of tpi-market PR 413.

## D1. Data access (F1)

- `ManageCatalogQuery.purpose?: () => CatalogPurpose | undefined`, with
  `type CatalogPurpose = 'CHEST_PRIZE' | 'GOAL_REWARD'`, sent as `purpose` by `catalogPageResource`
  (`withQuery` already drops `undefined`).
- `catalogOfferResource(courseId: () => string | undefined, offerId: () => number | undefined)`:
  `httpResource` on `.../catalog/manage/{offerId}`, quiet context, idle while either id is missing.
  It returns the same `RawManageOffer` as a listing row, so `mapOffer` is reused.
- `isMarketNotFound(error)` in `market-api-error.ts` tells a 404 apart from a load failure.

Edit offer: `catalog` becomes `offerResource`; the id is parsed once (`Number`, positive integer) and
an invalid id issues no request and shows "offer not found". 404 → the same empty state, 403 →
forbidden, any other error → the load-failed callout with retry. The class comment that says there is
no GET by id is rewritten.

## D2. Offer picker helper (shared by F2 and F3)

A small factory in `data-access/offer-picker.ts`, called in the injection context of the **page**
(container) and passed to the presentational components as one input:

```ts
interface OfferPicker {
  readonly term: WritableSignal<string>; // raw text of the search field
  readonly itemType: WritableSignal<ItemType | undefined>;
  readonly page: WritableSignal<number>; // zero-based
  readonly size: number;
  readonly offers: Signal<readonly ManageOfferRow[]>; // lastLoaded page content, [] while none
  readonly total: Signal<number | undefined>; // total_elements of the current answer
  readonly loading: Signal<boolean>;
  readonly error: Signal<unknown>;
  readonly unfiltered: Signal<boolean>; // no applied search and no type: empty = course has none
  reload(): void;
}
function offerPicker(
  courseId: () => string | undefined,
  purpose: CatalogPurpose,
  size: number,
): OfferPicker;
```

It wires `catalogPageResource({ courseId, purpose, q: debouncedTerm(term), itemType, page, size })`,
`lastLoaded` (no flicker, keeps the search focus), resets `page` to 0 when the term or the type
changes, and `clampToLastPage`. `sort` is not sent: without one the server already puts active
offers first, as the client ordering did.

## D3. Chest prize grid (F2)

- Pages `chest-publish-manage-page` / `chest-edit-manage-page`: `offersResource` → `offerPicker(
courseId, 'CHEST_PRIZE', CHEST_PRIZE_PAGE_SIZE)`. The editor no longer waits for the catalog; a 403
  of the picker still turns the page into the forbidden state; the conflict reload calls
  `picker.reload()`.
- `ChestEditorComponent`: input `catalog` → `prizePicker: OfferPicker`. A `knownOffers` map
  (`linkedSignal` reset when `courseId` changes) accumulates every offer of every page answered, so
  `offerInfos`, `prizeValues`, `soldOutOfferIds` and `prizeItems` resolve a chosen prize even when it
  is not on the visible page. `pickerOffers` maps only the current page.
- `ChestStepPrizesComponent`: search, type and page bind to the picker signals; `filtered`, `total`
  and the client `slice` go away; `generic-pagination` uses `picker.total()`. States:
  - loading without a previous page → skeleton cards with the grid size (cards keep equal size);
  - error → danger callout with retry (`picker.reload()`);
  - `total === 0` with no term and no type → today's "no eligible offers" empty state + create link;
  - `total === 0` with a term or a type → today's filtered empty state + "clear filters".
  - A fixed hint under the toolbar (new key `marketplace.chests.prizeOffers.excludedHint`, es/en/pt):
    duration boosts and incomplete offers cannot be prizes, so they are not listed.
- `chest-prize-offers.ts`: `chestPrizeEligibility`, `hasDeliveryConfiguration`, `PRIZE_ITEM_TYPES`
  and the `blockedReason` of `ChestOfferOption` are removed; `toChestOfferOptions` becomes a plain
  mapper (state + sold out). `savedChestPrizeBlock`, `ChestPrizeBlock` (`TTL_BOOST`) and its key stay
  for saved copies (DEC-032); the `INCOMPLETE` key and the `hasEligible` callout go if unused.
- AI credits offers returned by the server render as any other card under "Todos"; the type filter
  keeps `LIFE`, `SHIELD`, `BOOST_XP`, `BOOST_COINS`.

## D4. Goal reward picker (F3)

- Pages `publish-goal-page` / `edit-goal-page`: `catalog` → `offerPicker(courseId, 'GOAL_REWARD',
GOAL_REWARD_PICKER_SIZE = 20)`. Edit also reads `catalogOfferResource(courseId,
goal.rewardItem.sourceOfferId)`; its value and a `storedOfferMissing` flag (404) go to the form.
  The pages stop waiting on the catalog; they wait on the goal, the templates and the stored offer.
- `GoalFormComponent`: `courseOffers` → `rewardPicker: OfferPicker`, `storedOffer`,
  `storedOfferMissing`. A `knownOffers` map (current page + stored offer + any picked one) feeds
  `rewardPreview`, `offerStates` and `offerStatusNotice`. Template:
  `generic-search-field` (label and placeholder in i18n) above the existing `generic-select`; the
  options are the current page plus the selected offer when it is not on it; when `total > 20` a help
  line says "Se muestran 20 de N; refiná la búsqueda". `missingStoredOfferId` = the stored id when
  `storedOfferMissing()`, so the "(ya no existe)" option and its notice keep working.
- "No eligible offers" warning only when `total === 0` with an empty term.
- `isRewardItemAllowed` stays: templates and the submit validation still use it.

## D5. Cleanup (F4)

Remove `MarketplaceService.allOffers`, its spec cases, the `allOffers` fake of
`catalog-page.testing.ts` and the mock in `course-goals-student-page.component.spec.ts`. Keep
`catalogResource`, `loadAllCatalogPages` and their tests (Accounting, Roadmap).

## Testing

Targeted specs per task (Vitest, `HttpTestingController` for URLs): the query string carries
`purpose`, `q`, `item_type`, `page`, `size`; 404/403 mapping; the known-offers cache; grid and
select states. No full suite by hand: `npm run verify` runs in the pre-push hook. Visual check of the
chest grid (equal card sizes, skeletons, hint) and the goal picker in the browser before the PR.

## Risks

- Backend without PR 413 → 400 on `purpose`: draft PR until the deploy.
- A chosen chest prize from a page never answered in this session cannot exist (it is picked from a
  page), and saved prizes come from the chest response, so the cache has no gap.
