# Coins prizes in chests (DEC-031, DEC-034, DEC-035 H6)

## Scope

A chest prize can now be `COINS` besides `ITEM` (`XP` came later: see [XP prizes](./marketplace-chest-xp-prizes.md)). The backend side lives in `tpi-market` on `feature/chest-coin-prizes`, behind `market.chests.coin-prizes.enabled`, which is off by default. Accounting credits the coins with a new movement that is not built yet, so both flags stay off until Accounting confirms the `CHEST_REWARD_CREDIT` contract.

## Wire contract the front reads

| DTO                                 | What a `COINS` prize carries                                                                                                                          |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ChestPrizeRequest` (create / edit) | `rewardKind: 'COINS'`, `coinAmount` (whole number, 1 to `MAX_CHEST_COIN_PRIZE` = 999 999), no `sourceOfferId`                                         |
| `ChestPrizeResponse` (professor)    | `coinAmount`, `itemValue` equal to it; `sourceOfferId`, `itemType` and the item fields `null`; `name` is a Spanish label built by the backend         |
| `ChestStudentPrize` (student)       | `coinAmount`; `itemType` and `configuration` `null`                                                                                                   |
| `OrderChestReward` (`drawnPrize`)   | `rewardKind: 'COINS'` and `coinAmount`; no item fields (the backend omits nulls). Draws stored before coins prizes have no `rewardKind` and are items |

`isCoinsPrize(prize)` (`data-access/chest.models.ts`) is the single check every screen uses; a prize without `rewardKind` is an item. `itemType` is optional on the three prize models; `sourceOfferId` keeps its item type until the forms get their coins branch, so read it only after `isCoinsPrize` is false.

## Shared display

`data-access/chest-prize-display.ts` is the one place that decides how a prize looks:

- `chestPrizeKind(prize)`: the `GenericItemIcon` kind, `coin` for coins, the item type's sprite otherwise.
- `chestPrizeLabel(prize, itemName, i18n)`: coins are named by their amount with `marketplace.chests.coinsPrize.nameOne` / `nameMany` ("1 moneda", "1.500 monedas"), grouped by thousands in the active language; an item keeps its name. The backend's Spanish label is only a fallback when a coins prize has no amount.

They are used by the professor's chest cards, rows and detail (including its warning texts and the "Monedas" type, `marketplace.chests.coinsPrize.type`), the student's prize cards and roulette, and the "you won" banner. The offer-keyed lookups of the form and the step editor skip coins prizes, which have no offer.

The coins arrive a few seconds after the order is `CONFIRMED`: Market asks Accounting for the credit after the charge and does not wait for it (DEC-034).

## Student opening (`pages/course-chests-student-page`)

- The "you won" banner names the coins by their amount and adds "Las monedas se acreditan en tu saldo en unos segundos." (`marketplace.chests.student.coinsCreditedSoon`); the screen reader announcement carries the same notice. An item prize has no notice.
- The account is read again when the roulette stops, as for any prize. For coins it is also read at 2, 5 and 10 seconds after the stop (`CHEST_COINS_CREDIT_RELOADS_MS`), and the remaining reads are dropped once the balance shows the coins (balance before the opening, minus the chest price, plus `coinAmount`). A new opening or leaving the page drops them too.
- If the balance still lacks the coins 15 seconds after the stop (`CHEST_COINS_CREDIT_LATE_MS`, the last read plus its answer), the note changes to "Las monedas todavía no se acreditaron. Revisá tu saldo en unos minutos." (`marketplace.chests.student.coinsCreditLate`) and the screen reader hears it. It goes back to the first note as soon as the coins show up.
- The professor's detail, warnings, cards and rows needed nothing beyond the shared display: no text there says "ítem" for a prize, and the counts do not depend on the prize kind.

## Classic form (`ui/chest-form`)

- `CHEST_COIN_PRIZES_ENABLED` (`data-access/chest-coin-prizes.flag.ts`) reads `environment.chestCoinPrizesEnabled` (on in every `environment*.ts`, production included). It only shows "Agregar premio de monedas"; a saved coins prize is loaded and shown as one either way.
- A coins row (`PrizeFormEntry.kind === 'COINS'`) shows the coin and an amount field (digits, `maxlength` from `MAX_CHEST_COIN_PRIZE`) instead of the offer select; rarity, suggested rarity and probability work as for an item, with `coinAmount` as the value.
- The amount is required, 1 to 999 999. A chest with only coins prizes has prizes.
- It is sent as `{ rewardKind: 'COINS', coinAmount, rarity }`; item rows without an offer are still left out, so `prizes[i]` counts the sent rows only.
- `prizes[i].coin_amount` marks the amount, and `prizes[i].reward_kind` (the 400 of tpi-market with its flag off) says coins prizes are not enabled yet. Neither shows the backend text.

## Step editor (`ui/chest-editor`)

- `ChestEditorPrize` has `kind` and `coinAmount`; `chestEditorFormFromResponse` loads coins prizes as such and `chestEditorFormToRequest` sends `rewardKind` on every prize, coins with their amount and no offer.
- `addChestEditorCoinsPrize(form, amount)` adds one with the rarity its amount suggests; the same amount can be added twice. `parseChestCoinAmount` validates what is typed (1 to 999 999). `resuggestChestRarities` judges a coins prize by its amount.
- The prizes step shows a "Monedas" card above the offer grid, behind the same flag, with the amount, its suggested rarity and "Agregar monedas". It is there even when the course has no offers.
- The preview names the coins prize by its amount with the coin; it is removed like any other prize.

## Student orders

The drawn prize (`drawnPrize`) is only shown by the chest opening, from the order stream or `getOrder`, and it already uses the shared display. No other screen reads it: the movements history names a chest purchase by the Mercado order (`customName` is the chest name and, without an `itemType`, the sprite is the chest), which is right for the coins spent on the chest itself. `StudentOrdersService.history` has no page yet.

## Accounting movement (`features/accounting`)

- `CHEST_REWARD_CREDIT` is in `BackendCoinMovementType` and in `COIN_KIND_KEYS`, shown as "Recompensa de un cofre" (`accounting.movements.kinds.coins.CHEST_REWARD_CREDIT`, es / en / pt), and in the staff economy screen (`staff-economy.ts`) with the chest chip. `develop` brought the type, the label and the chip with the staff movements screen; this branch only adds the spec that it counts as coins gained.
- The name is the provisional one of the Accounting issue: if Accounting confirms another, rename the type, the key and its three translations. Until then, or if it ships with another name, the list does not break: an unknown type is shown as "Otro movimiento de monedas" (`UNKNOWN_KIND_KEYS`).
- It is not in `ORDER_KINDS`, so its detail does not read a Mercado order: whether its `sourceReferenceId` is the `order_ref` the order endpoint takes is not confirmed yet.

## Decisions (2026-11-01)

1. A front flag, `chestCoinPrizesEnabled` in `environment*.ts` (on everywhere, production included), gates the professor's coins option. The backend flag (`market.chests.coin-prizes.enabled`) is off by default, so a professor sees the option but saving gets a 400 until Market turns it on.
2. The classic form (`ui/chest-form`) comes first; the step editor (`ui/chest-editor`) follows.
3. The front builds the prize label from `coinAmount` with an i18n key, instead of showing the backend's Spanish `name` / `rewardName`.

## Progress

| Step                                                                                             | Status                                                                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| 1. Models: `coinAmount`, `rewardKind` on the drawn prize, `MAX_CHEST_COIN_PRIZE`, `isCoinsPrize` | Done                                                                                        |
| 2. Shared prize icon (`coin` from the UI kit) and label                                          | Done                                                                                        |
| 3. Classic form behind the flag                                                                  | Done                                                                                        |
| 4. Step editor                                                                                   | Done (the editor still cannot save, Taiga #14156)                                           |
| 5. Professor detail, warnings, cards and rows                                                    | Done (covered by step 2)                                                                    |
| 6. Student view and opening: credit notice and delayed balance reload                            | Done                                                                                        |
| 7. Student orders                                                                                | Done (nothing to change: only the chest opening shows the drawn prize)                      |
| 8. Accounting movement label                                                                     | Done with the provisional name `CHEST_REWARD_CREDIT`; rename if Accounting confirms another |

## Rollout

- The i18n keys live under `marketplace.chests.coinsPrize`, `marketplace.chests.manage.form`, `marketplace.chests.editor.prizes.coins`, `marketplace.chests.student.coinsCreditedSoon`, `marketplace.chests.student.coinsCreditLate` and `accounting.movements.kinds.coins.CHEST_REWARD_CREDIT`, in es, en and pt.
- Each step has its specs: the models and the shared display, the classic form, the step editor, the professor detail, the student prize card, roulette and opening, and the movements history.
- `npm run ui:review:pr` reports nothing new on the lines of this branch.
- `chestCoinPrizesEnabled` (front) and `market.chests.coin-prizes.enabled` (tpi-market) are turned on together, only once Accounting deploys the `CHEST_REWARD_CREDIT` credit; until then a coins prize would charge the chest and never credit the coins.
