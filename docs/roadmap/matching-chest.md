# Matching chest — memory game

The island's chest sits beside the market approach. Learners inspect 14 pairs (28 cards), press Start, watch the cards turn over, gather, shuffle and redeal, then select exactly two cards. A mismatch ends the round. A match opens the gold-only chest and awards coins via the backend accounting integration. Close the modal and interact again for a new round. Lives never participate.

## Backend Contract (`tpi-roadmap` & `tpi-accounting#420`)

Identity and tenant context are derived entirely from the authentication token on the server (no `studentId`, `organization`, or `islandId` in request bodies). `courseId` corresponds to the current course id (`aid()`).

### Endpoints

> Wire payloads use `snake_case`, which the global `caseConverterInterceptor` automatically converts to `camelCase` (`attemptId`, `cardCount`, `balanceAfter`, etc.) before reaching `HttpChestGame`.

- **Create attempt (preview):**
  `POST /courses/{courseId}/chest-game/attempts`
  Returns `{ attempt_id: string, cards: ChestCard[] }` on the wire (`{ attemptId, cards }` in domain, 28 cards in preview order with `id` and `symbol`).
- **Start round (shuffle):**
  `POST /courses/{courseId}/chest-game/attempts/{attemptId}/start`
  Returns `{ card_count: number }` on the wire (`{ cardCount }` in domain). The server shuffles authoritative cards; symbols and card IDs are NOT revealed to the client on start to prevent cheating or inspection.
- **Pick card:**
  `POST /courses/{courseId}/chest-game/attempts/{attemptId}/picks` with `{ "index": number }`
  Returns `{ state: 'FIRST' | 'WON' | 'LOST', symbol: string, reward: ChestReward }`.
  The chosen card's `symbol` is revealed upon pick.
- **Poll attempt details:**
  `GET /courses/{courseId}/chest-game/attempts/{attemptId}`
  Returns `{ state: 'READY' | 'DEALT' | 'FIRST' | 'WON' | 'LOST', reward: ChestReward }`.
  Allows following up on `PENDING` rewards asynchronously until `CONFIRMED` or `FAILED`.

### Reward Statuses

- `NONE`: No reward (in progress or lost).
- `PENDING`: Win registered; transaction is being processed with Accounting. UI shows a non-blocking crediting message and polls `GET /courses/{courseId}/chest-game/attempts/{attemptId}` up to 8 times. If still `PENDING` after polling completes, the status remains `PENDING` (because the backend retry job keeps attempting settlement) and the UI informs the learner that the reward is recorded and will be credited shortly.
- `CONFIRMED`: Coins successfully credited. UI announces the awarded coins and current updated balance (`balanceAfter`).
- `FAILED`: Returned by the backend when the reward could not be credited. UI notifies the learner without blocking chest victory.

### Symbols & Odds

- 14 distinct symbols matching `CHEST_SYMBOLS`: `kotlin`, `go`, `typescript`, `javascript`, `csharp`, `python`, `sql`, `php`, `rust`, `neo4j`, `mongodb`, `java`, `css`, `html`.
- Random redeal with 28 cards yields a 1 in 27 win probability (3.7%) on two blind picks.

## Authoritative HTTP Integration

`CHEST_GAME` in `data-access/chest-game/chest-game.port.ts` supplies the `ChestGame` interface and binds directly to `HttpChestGame`, which interacts with the `tpi-roadmap` endpoints via API Gateway.

## Checks

- Domain tests: 14-symbol deck catalogue (`CHEST_SYMBOLS`) and asset integrity.
- Adapter & component tests: real `caseConverterInterceptor` wire conversion, preview cards visible before Start, hidden deal, pick revelation, defeat (`LOST`), `begin`/`pick` error states, reward states (`CONFIRMED`, `PENDING` polling and delayed notice, `FAILED`), and accessibility labels.
- Modal uses `@2026-p4-fe/ui` (`GenericModal`) and `OverlayFocusDirective`; controls blocked during game and opener refocused on close.
- Full localization in Spanish (`es`), English (`en`), and Portuguese (`pt`).
