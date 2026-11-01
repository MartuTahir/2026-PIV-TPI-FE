# Coins prizes in chests (DEC-031, DEC-034, DEC-035 H6)

## Scope

A chest prize can now be `COINS` besides `ITEM` (`XP` is still rejected). The backend side lives in `tpi-market` on `feature/chest-coin-prizes`, behind `market.chests.coin-prizes.enabled`, which is off by default. Accounting credits the coins with a new movement that is not built yet, so both flags stay off until Accounting confirms the `CHEST_REWARD_CREDIT` contract.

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

## Decisions (2026-11-01)

1. A front flag, `chestCoinPrizesEnabled` in `environment*.ts` (off in production), gates the professor's coins option. It is turned on together with the backend flag.
2. The classic form (`ui/chest-form`) comes first; the step editor (`ui/chest-editor`) follows.
3. The front builds the prize label from `coinAmount` with an i18n key, instead of showing the backend's Spanish `name` / `rewardName`.

## Progress

| Step                                                                                             | Status                                                                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| 1. Models: `coinAmount`, `rewardKind` on the drawn prize, `MAX_CHEST_COIN_PRIZE`, `isCoinsPrize` | Done                                                                                        |
| 2. Shared prize icon (`coin` from the UI kit) and label                                          | Done                                                                                        |
| 3. Classic form behind the flag                                                                  | Pending                                                                                     |
| 4. Step editor                                                                                   | Pending                                                                                     |
| 5–7. Professor detail, student view and opening, student orders                                  | Icon and name done in step 2; credit notice, delayed balance reload and order views pending |
| 8. Accounting movement label                                                                     | Waiting for Accounting's final movement name                                                |
