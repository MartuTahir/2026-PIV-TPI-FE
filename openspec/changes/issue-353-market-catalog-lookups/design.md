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
  of the picker still turns the page into the forbidden state; the edit page's load error is the
  chest's only (its retry reloads the chest), the prizes step shows and retries the offers' own.
- `ChestEditorComponent`: input `catalog` → `prizePicker: OfferPicker`. `pickedOffers`
  (`linkedSignal` reset when `courseId` changes) keeps each offer as it was when `toggleOffer`
  picked it from the visible page; `knownOffers` = picked ones refreshed by the visible page, and
  feeds `offerInfos`, `prizeValues` and `soldOutOfferIds`, so a chosen prize resolves even when it
  is not on the visible page. A snapshot at pick time, not every page answered: the lazy
  `lastLoaded` could skip a page nobody read. `pickerOffers` maps only the current page.
- `ChestStepPrizesComponent`: search, type and page bind to the picker signals; `filtered`, `total`
  and the client `slice` go away; `generic-pagination` uses `picker.total()`. States:
  - loading without a previous page → 6 skeleton cards in the grid cells (equal size);
  - error → danger callout with retry (`picker.reload()`);
  - `total === 0`, no term, no type and no request running → the "no eligible offers" empty state +
    create link (not while loading: right after "clear filters" the old total is still 0);
  - `total === 0` with a term or a type → today's filtered empty state + "clear filters".
  - A fixed hint under the toolbar (new key `marketplace.chests.prizeOffers.excludedHint`, es/en/pt):
    incomplete offers, and duration boosts while `market.offers.ttl-boost.enabled` is off, are not
    listed (PR 413 lists TTL boosts while the flag is on, its default). `noEligible` no longer says
    "no time boosts".
- `chest-prize-offers.ts`: `chestPrizeEligibility`, `hasDeliveryConfiguration`, `PRIZE_ITEM_TYPES`
  and the `blockedReason` of `ChestOfferOption` are removed; `toChestOfferOptions` becomes the plain
  mapper `toChestOfferOption` (state + sold out). `savedChestPrizeBlock`, `ChestPrizeBlock`
  (`TTL_BOOST` only) and its key stay for saved copies (DEC-032); the `INCOMPLETE`,
  `editor.prizes.blocked` and `keptCopy` keys, `keptOfferIds` and the `hasEligible` callout go.
- AI credits offers returned by the server render as any other card under "Todos"; the type filter
  keeps `LIFE`, `SHIELD`, `BOOST_XP`, `BOOST_COINS`.

## D4. Goal reward picker (F3)

- Pages `publish-goal-page` / `edit-goal-page`: `catalog` → `offerPicker(courseId, 'GOAL_REWARD',
GOAL_REWARD_PICKER_SIZE = 20)`. Edit also reads `catalogOfferResource(courseId,
goal.rewardItem.sourceOfferId)`; its value and a `storedOfferMissing` flag (404) go to the form.
  The pages stop waiting on the catalog; they wait on the goal, the templates and the stored offer.
  A failure of the reward offers shows in the form (callout + retry next to the select); a failure
  of the stored offer other than 404 holds the form back with the page's retry callout.
- `GoalFormComponent`: `courseOffers` → `rewardPicker: OfferPicker`, `storedOffer`,
  `storedOfferMissing`. `selectedOffer` = the visible page's, else `pickedOffer` (snapshot taken in
  `onOfferSelected`, the select's `valueChange`), else `storedOffer`; it feeds `rewardPreview`;
  `listedOffers` (selected first when the page lacks it, then the page in server order) feeds
  `offerStates` and `offerSelectOptions`. Template: `generic-search-field` (label, placeholder and
  clear in i18n, hidden while the reward is locked) above the existing `generic-select`; when
  `total > 20` a help line says "Se muestran 20 de N ofertas. Refiná la búsqueda…"; a search with no
  match says so and keeps the select. `missingStoredOfferId` = the stored id when
  `storedOfferMissing()`, so the "(ya no está en la vitrina)" option and its notice keep working.
- "No eligible offers" warning only when `total === 0` without a search, no request running, and no
  selected or missing stored offer. Loading and failure have their own lines (`offersLoading`,
  `offersLoadFailed`).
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
