# XP prizes in chests (DEC-031, DEC-033, DEC-035 H6)

## Scope

A chest prize can now be `XP` besides `ITEM` and `COINS` (see [coins prizes](./marketplace-chest-coin-prizes.md)). The backend side lives in `tpi-market` (PR #408), behind `market.chests.xp-prizes.enabled`, which is off by default. Roadmap credits the XP with the `MARKET_CHEST` source (tpi-roadmap#484), so both flags stay off until Roadmap deploys it.

## Wire contract the front reads

| DTO                                 | What an `XP` prize carries                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ChestPrizeRequest` (create / edit) | `rewardKind: 'XP'`, `xpAmount` (whole number, 1 to `MAX_CHEST_XP_PRIZE` = 999 999) and a **mandatory** `rarity`; no `sourceOfferId`, no `coinAmount`           |
| `ChestPrizeResponse` (professor)    | `xpAmount`; `itemValue` and `suggestedRarity` `null` (XP has no coin value); `sourceOfferId`, `itemType` and the item fields `null`; `name` is a Spanish label |
| `ChestStudentPrize` (student)       | `xpAmount`; `itemType` and `configuration` `null`                                                                                                              |
| `OrderChestReward` (`drawnPrize`)   | `rewardKind: 'XP'` and `xpAmount`; no `itemValue` nor item fields (the backend omits nulls)                                                                    |
| Roadmap XP history                  | `sourceType: 'MARKET_CHEST'` and `referenceId`, the Mercado `order_id`; no attempt, challenge, node nor status                                                 |

`isXpPrize(prize)` and `isItemPrize(prize)` (`data-access/chest.models.ts`) sit next to `isCoinsPrize`. `isItemPrize` is the check for "has an offer and an item type": a prize without `rewardKind` is still an item. `itemValue` and `suggestedRarity` are nullable on `ChestPrizeResponse`, and `itemValue` is optional on the drawn prize.

Mercado refuses with 400, before the draw, the purchase of a chest with an XP prize when the course or the student is not a UUID (Roadmap parses both as UUIDs). The front needs nothing for it: the error is told like any other purchase failure.

## Shared display

`data-access/chest-prize-display.ts` draws an XP prize with the kit's `xp` sprite (`chestPrizeKind`) and names it by its amount, "1.500 XP", grouped by thousands in the active language (`chestPrizeLabel`, `marketplace.chests.xpPrize.name`). The backend's Spanish label is only a fallback when an XP prize has no amount. The professor's cards, rows and detail, the student's prize cards and roulette, the step editor and the "you won" banner use it, as for coins.

## Professor screens

Before this change every prize that was not coins was read as an item. A chest with an XP prize broke the detail (`BigInt(null)` in the average) and lost the prize when the step editor saved it (an item without an offer is left out). Now:

- **Detail:** the type column says "XP" (`marketplace.chests.xpPrize.type`), the value column "Sin valor en monedas" (`marketplace.chests.manage.noCoinValue`) without the coin, and no "Rareza sugerida" is shown. The prize never gets the "worth more than the chest" mark.
- **Average return:** an XP prize counts as 0 coins (`chest-prize-groups.ts`, `chest-editor-rarities.ts`), as tpi-market does. The 1 XP = 1 coin of the step editor only places the prize in a rarity.
- **Step editor, load and save:** `chestEditorFormFromResponse` loads it as `kind: 'XP'` with its `xpAmount`; tpi-market sends no suggestion, so the editor suggests it from the amount and the price, and the prize is a custom one only when its rarity differs. `chestEditorFormToRequest` sends `{ rewardKind: 'XP', xpAmount, rarity }`. `chestPrizeSuggestionValue` judges it by its amount, so `resuggestChestRarities` and "Volver a lo sugerido" treat it as a coins prize. It is never marked as a sold-out offer.

## Step editor: adding XP (`ui/chest-editor`)

- `CHEST_XP_PRIZES_ENABLED` (`data-access/chest-xp-prizes.flag.ts`) reads `environment.chestXpPrizesEnabled` (on in every `environment*.ts`, production included). It only shows the card; a saved XP prize is loaded and shown either way.
- The prizes step shows an "XP" card under the coins one, also when the course has no offers: the `xp` sprite, the amount (digits, `maxlength` from `MAX_CHEST_XP_PRIZE`) and "Agregar XP", the same primary button as "Agregar monedas".
- The rarity is suggested as for coins (DEC-031), one XP judged as one coin: the field hint shows "Rareza sugerida: …" for the typed amount at the current price, and the professor moves the prize later in the rarities step if needed. An invalid amount shows "Ingresá un número entero de 1 a 999.999.". The form is `novalidate`, so the browser does not answer first.
- `addChestEditorXpPrize(form, amount)` adds it at the end in its suggested rarity (Común with no suggestion while the price is not valid) and `isCustomRarity: false`; the same amount can be added twice. `parseChestXpAmount` validates what is typed.
- The preview and the server error names count XP prizes like coins ones.

## Student opening (`pages/course-chests-student-page`)

- The "you won" banner names the XP by its amount and adds "El XP se suma a tu progreso en unos segundos." (`marketplace.chests.student.xpCreditedSoon`); the screen reader announcement carries the same notice.
- The prize does not fly to the wallet of the header (`WalletFlightService`): the header shows no XP.
- The account is read once when the roulette stops, for the chest price. There are no delayed reloads nor a late notice as for coins: nothing on the page shows the XP. If the XP turns out to take long in practice, a later change can read the student's progress.

## Wallet movements (`features/accounting`)

- `BackendXpMovement` has the optional `sourceType` and `referenceId` of tpi-roadmap#484. `xpMovementKind` reads a `MARKET_CHEST` row as `MARKET_CHEST`, named "Premio en XP de un cofre" (`accounting.movements.kinds.xp.MARKET_CHEST`).
- Its `transactionRef` is `order:<referenceId>`, the same one the chest debit (`DIRECT_PURCHASE_DEBIT`) has: Mercado sends the hold's order id to both Accounting and Roadmap. The purchase reads as one row, "Cofre de la tienda", with the coins it cost and the XP it gave. `partRank` puts the XP after the debit, and the XP alone tells the order is a chest, as the coins prize does.
- A Roadmap without `sourceType` reads as before: the row is "Otro movimiento de XP".

## Decisions (2026-11-18)

1. A front flag, `chestXpPrizesEnabled` in `environment*.ts` (on everywhere, production included), gates the professor's XP card. The backend flag (`market.chests.xp-prizes.enabled`) is off by default, so a professor sees the card but saving gets a 400 until Market turns it on.
2. An XP prize gets a suggested rarity as a coins prize does, one XP judged as one coin; the card asks only for the amount.
3. The front builds the prize label from `xpAmount` with an i18n key, as for coins.
4. No wallet flight and no reloads for XP.
5. The XP of a chest is joined to the chest purchase in the wallet movements.

## Progress

| Step                                                                                                | Status |
| --------------------------------------------------------------------------------------------------- | ------ |
| 1. Models, shared display, professor detail and editor load and save (safe before the backend flag) | Done   |
| 2. XP card in the step editor, behind `chestXpPrizesEnabled`                                        | Done   |
| 3. Student opening: notice, no wallet flight                                                        | Done   |
| 4. Wallet movements: `MARKET_CHEST` under the chest purchase                                        | Done   |

## Rollout

- The i18n keys live under `marketplace.chests.xpPrize`, `marketplace.chests.manage.noCoinValue`, `marketplace.chests.manage.form.xpAmount*`, `marketplace.chests.editor.prizes.xp`, `marketplace.chests.student.xpCreditedSoon` and `accounting.movements.kinds.xp.MARKET_CHEST`, in es, en and pt.
- `mock-server/professor-market-demo-api.mjs` has an XP prize in "Cofre de monedas".
- Step 1 must reach production before `market.chests.xp-prizes.enabled` is turned on, even with the front flag off: it is what keeps the detail from breaking and the editor from dropping the prize.
- `chestXpPrizesEnabled` (front) and `market.chests.xp-prizes.enabled` (tpi-market) are turned on together, only once Roadmap deploys tpi-roadmap#484; until then an XP prize would charge the chest and never credit the XP.
