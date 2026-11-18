# Proposal: Market staff screens without reading the whole catalog (tpi-market#353, front)

> Branch `feature/353-market-catalog-lookups` from `origin/develop` @ `3544ab02c5`.
> Depends on tpi-market PR 413 (`feature/353-catalog-lookup-endpoints`): the PR stays a **draft**
> until that backend is deployed, then it is marked ready for review.
> Follow-up of tpi-market#354 and FE #2248 (the Marketplace listing already pages on the server).

## Why

Five market staff screens still load the whole course catalog with
`CatalogManageService.catalogResource`, which walks every page of 100 with no limit, and then
search, filter, page or apply domain rules in the browser:

- **Edit offer** loads everything to `.find` one offer by id.
- **Publish / edit chest** pass the whole catalog to the chest editor. The prize grid filters by type
  and name and pages by 6 on the client, and `chest-prize-offers.ts` duplicates `ChestPrizeResolver`
  (TTL boosts, incomplete configuration), without the server flags.
- **Publish / edit goal** pass the whole catalog to the goal form, which filters it with
  `isRewardItemAllowed` and lists every eligible offer in a `generic-select` without search.

That neither scales with large catalogs nor stays correct when a rule or a flag changes. PR 413 adds
the two contracts these screens need.

## What Changes

**Backend contract used (PR 413, not touched here):**

- `GET /api/market/courses/{courseId}/catalog/manage/{offerId}` → the management row of one offer
  (paused, expired and legacy deleted included); 404 for an unknown id or another course.
- `GET .../catalog/manage?purpose=CHEST_PRIZE|GOAL_REWARD` with `item_type`, `q`, `sort`, `page`,
  `size`. Ineligible offers are excluded on the server, so `total_elements` counts only selectable ones.

**In (front, market feature only):**

- **F1** `CatalogManageService`: `purpose` in `ManageCatalogQuery` and a resource for one offer by id.
  Edit offer reads that resource; 404 shows the existing "offer not found" state.
- **F2** Chest prize grid: server search, type filter and paging (`purpose=CHEST_PRIZE`, size 6).
  The editor remembers every offer it has seen, so chosen prizes keep their name, icon, price and
  sold-out flag after the grid moves to another page. Blocked cards disappear; a fixed hint explains
  that duration boosts and incomplete offers cannot be prizes. Saved prizes keep being judged by
  their frozen copy (DEC-032).
- **F3** Goal reward picker: `generic-search-field` with server `q` (debounced) plus a
  `generic-select` with the first 20 matches (`purpose=GOAL_REWARD`), a "refine the search" note
  when there are more, and the chosen reward always listed. The stored reward is read with the GET by
  id; a 404 keeps today's "missing offer" option.
- **F4** Cleanup: remove `MarketplaceService.allOffers` (no real use), its spec, its fake in
  `catalog-page.testing.ts` and its mock in `course-goals-student-page.component.spec.ts`; drop the
  browser copy of the chest prize rule.

**Decisions taken with the user (2026-11-18):**

- Blocked chest offers are removed from the grid, with a fixed explanatory hint.
- Goal picker = search field + select of the first matches (the kit `generic-combobox` filters only
  in the browser and emits no query).
- AI credits offers: the front shows whatever `CHEST_PRIZE` returns (the server reads
  `market.ai-credits.chests.enabled`); the type filter keeps its 4 types, AI credits show under "Todos".
- Draft PR until PR 413 is deployed.

**Out:**

- `CatalogManageService.catalogResource` and `loadAllCatalogPages` stay: Accounting (staff economy)
  and Roadmap (4 screens) still use them and are not ours.
- Accounting and Roadmap screens, the inventory, and B3 (paging of student chests and auctions).
- The backend repository.

## Impact

- Code: `features/marketplace` only (data-access, 5 pages, chest editor, prizes step, goal form) and
  the market keys of `assets/i18n/{es,en,pt}.json`.
- No new UI kit component. No route or permission change.
- Risk: the screens break against a backend without PR 413 (unknown `purpose` → 400, GET by id → 404
  or 405). Mitigated by the draft PR until the deploy.
