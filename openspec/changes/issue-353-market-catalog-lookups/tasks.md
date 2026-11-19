# Tasks: Market staff screens without reading the whole catalog (tpi-market#353, front)

One commit per task (code + specs + i18n + this change's progress), in English, without AI
attribution. Targeted specs per task; `npm run verify` runs only in the pre-push hook. UI work
follows `docs/design/SKILL.md` and the skillhub conventions (consulted before coding). Only kit
components; no English text on market screens.

## 1. T01 — Data access and edit offer (F1)

- [x] 1.1 `CatalogPurpose` type and `purpose` in `ManageCatalogQuery` / `catalogPageResource`
- [x] 1.2 `catalogOfferResource(courseId, offerId)` on `.../catalog/manage/{offerId}` (quiet, idle
      without ids) and a 404 predicate (`isMarketNotFound`)
- [x] 1.3 `edit-offer-page`: `catalogResource` + `.find` → `catalogOfferResource`; invalid id → no
      request; 404 → "offer not found"; 403 → forbidden; other errors → retry callout (new key
      `marketplace.manage.loadOfferFallback`, es/en/pt); class comment rewritten
- [x] 1.4 Specs: `catalog-manage.service.spec.ts` (URLs with `purpose`, GET by id),
      `edit-offer-page.component.spec.ts` (found, paused, 404, invalid id, 403),
      `market-api-error.spec.ts` (`isMarketNotFound`)

Done when: edit offer issues one request by id and every state of the spec works.

Result: the 3 specs above, 125 tests, 0 failures; ESLint and Prettier clean on the touched files.

## 2. T02 — Offer picker helper (D2)

- [x] 2.1 `data-access/offer-picker.ts`: `offerPicker(courseId, purpose, size)` over
      `catalogPageResource`, `debouncedTerm`, `lastLoaded`, `clampToLastPage`; page back to 0 on a new
      course, term or type; `unfiltered` for the "course has none" empty states
- [x] 2.2 `offer-picker.spec.ts`: query string, debounce, page reset, clamp, previous page kept while
      loading, reset on course change, error and reload, `GOAL_REWARD` size

Done when: the helper is covered on its own and not yet used by any screen.

Result: `offer-picker.spec.ts` 8 tests, 0 failures. The kept page relies on `lastLoaded`, a lazy
`linkedSignal`: the screen must read `offers()` while it shows (the template does).

## 3. T03 — Chest prize grid on the server (F2)

- [x] 3.1 Chest publish and edit pages: `offersResource` → `offerPicker(…, 'CHEST_PRIZE', 6)`;
      forbidden on 403; the edit page's load error is the chest's only; editor no longer waits on
      the catalog
- [x] 3.2 `ChestEditorComponent`: `catalog` → `prizePicker`; `pickedOffers` snapshot + `knownOffers`
      feeding `offerInfos`, `prizeValues`, `soldOutOfferIds`, `prizeItems`
- [x] 3.3 `ChestStepPrizesComponent`: search, type and page bound to the picker; client
      filter/slice removed; skeleton, error with retry, empty and filtered-empty states; fixed
      `excludedHint` and `loading` (es/en/pt); cards of equal size checked in the browser
- [x] 3.4 `chest-prize-offers.ts`: remove the browser prize rule and `blockedReason` of picker
      options; keep `savedChestPrizeBlock` (TTL copies); remove unused keys (`INCOMPLETE`,
      `editor.prizes.blocked`, `keptCopy`); `noEligible` reworded
- [x] 3.5 Specs: chest pages, `chest-editor` (prize from another page, sold-out warning, saved TTL
      copy), `chest-step-prizes`, `chest-prize-offers`, `chest-editor-prizes`; double
      `offer-picker.testing.ts`

Done when: the chest pages request one page of 6 with `purpose=CHEST_PRIZE` and the spec scenarios
of both chest requirements pass.

Result: 13 spec files, 138 tests, 0 failures; `check:fast` green. Browser (front of the worktree
against the platform, backend without PR 413, so `purpose` is ignored there): one request
`?purpose=CHEST_PRIZE&page=0&size=6`; cards 262.7×252.4 all equal; 6 placeholders 262.7×160 while
the first page loads (response delayed by hand); `q=escudo` sent to the server; a prize picked
before the search stays in the preview with its value. No course has more than 6 offers, so the
pager was checked only in specs. Found on the way, not ours: the data step loses the chest name when
the price is typed right after it with no change detection in between (automation only).

## 4. T04 — Goal reward picker on the server (F3)

- [x] 4.1 Goal publish and edit pages: `catalog` → `offerPicker(…, 'GOAL_REWARD', 20)`; edit reads
      the stored reward with `catalogOfferResource` (404 → `storedOfferMissing`); pages stop waiting on
      the catalog
- [x] 4.2 `GoalFormComponent`: `courseOffers` → `rewardPicker`, `storedOffer`, `storedOfferMissing`;
      `selectedOffer` / `pickedOffer` / `listedOffers`; `generic-search-field` + `generic-select` with
      the selected offer always listed; "refine the search" help when `total > 20`; "no eligible
      offers" only without a search; missing and paused/expired labels and notices kept; loading,
      failure and no-match lines (es/en/pt)
- [x] 4.3 Specs: goal pages and `goal-form` (search request, >20 help, selected outside results,
      missing stored offer, paused stored offer, preview, loading, failure)

Done when: neither goal page reads the whole catalog and the goal picker scenarios pass.

Result: `goal-form`, `publish-goal-page`, `edit-goal-page` specs, 125 tests, 0 failures;
`check:fast` green (one `explicit-function-return-type` warning on `rewardPreview`'s inner `item`,
already on develop). Browser, against the platform with PR 413 already deployed (merged
2026-11-19 01:01 UTC): publish asks `?purpose=GOAL_REWARD&page=0&size=20` (3 of the course's 5
offers), the search sends `q=escudo`, the picked shield stays selected, first in the list and in the
preview after searching `boost`; edit of goal 43 reads `/catalog/manage/122` and selects it.

## 5. T05 — Cleanup and close (F4)

- [x] 5.1 Remove `MarketplaceService.allOffers`, its spec cases, the fake in
      `catalog-page.testing.ts` and the mock in `course-goals-student-page.component.spec.ts`
      (the student goals page never injected `MarketplaceService`, so its provider goes too)
- [x] 5.2 `grep` confirms no market staff screen uses `catalogResource` (Accounting and Roadmap keep
      it); this change's `state.yaml` and checkboxes updated
- [x] 5.3 Manual pass in the browser (chest grid, goal picker, edit offer). No `market-local`
      needed: PR 413 was merged on 2026-11-19 and the platform already serves it
- [ ] 5.4 When the user asks: push (pre-push runs `npm run verify`) and open a PR to `develop` that
      names tpi-market PR 413; a draft only while the backend is not deployed where the PR is tested

Done when: the spec's last requirement holds and the PR is open.

Result: `marketplace.service`, `course-goals-student-page`, `catalog-page`, `market-dashboard-page`
and `shop-course-item` specs, 198 tests, 0 failures; `check:fast` green. Browser: edit offer 121
reads only `/catalog/manage/121` and fills the form; 999999 (404) shows "No encontramos la oferta"
with no error callout; `abc` shows it with no request.
