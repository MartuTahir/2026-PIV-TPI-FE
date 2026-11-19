# Matching chest — memory game

The island's chest sits beside the market approach. Learners inspect 14 pairs (28 cards), press Start, watch the cards turn over, gather, shuffle and redeal, then select exactly two cards. A mismatch ends the round. A match opens the gold-only chest and awards coins via the backend accounting integration. Close the modal and interact again for a new round. Lives never participate.

## Modal layout and theme

The board fits the modal's actual available height and width. A `ResizeObserver` measures the
projected game and modal chrome; header, footer, padding, instructions and result callouts get
space before card sizing. Measurements use untransformed layout sizes so shuffling does not
affect the budget. Updates are coalesced with `requestAnimationFrame`, and observers, listeners
and queued frames are released when the view changes or is destroyed.

The existing layouts remain seven columns on desktop, five on narrow screens, and fourteen
on short, wide screens. Cards stay between 44 and 96 CSS pixels high; the victory decoration
also yields height to reward text. Losing keeps all 28 cards visible alongside the full message.
Normal desktop and mobile portrait sizes fit without scrolling. Extreme heights (for example,
844 × 390 with a result) or enlarged text may need the modal's accessible scrolling fallback;
content is never clipped merely to hide the scrollbar.

World and island HUDs inherit the app's selected theme, including the Menu button and building
panels. Do not add a local `rm-dark` or `data-theme="dark"` override: kit text tokens would become
dark-theme colors while root-resolved `--tpi-*` surface aliases still describe the light theme.

### Regression checks

- `chest-board-layout.spec.ts`: reserve result space, board gaps and padding; fit narrow widths;
  cap large cards; retain minimum targets at extreme heights; support the landscape board.
- `chest-game.component.spec.ts`: react to observed content and viewport changes and release
  resize resources on destruction, alongside the existing attempt/reward/error scenarios.
- World page tests: inherit the selected app theme without mutating the document theme.
- Browser review: preview, playing, loss, start retry, error and confirmed victory at 1366 × 768,
  1920 × 1080, 390 × 844 and 844 × 390, in light/dark and sober/arcade. Verify text contrast,
  complete result messages, footer visibility, keyboard focus and reduced motion. A standalone
  component fixture proves layout only; backend settlement and physical touch are separate checks.

Run the targeted suites with `npx ng test --no-watch` and `--include` arguments for the chest
specs and the hex/world page specs. Run `npm run verify` and `npm run ui:review:pr` before review.
The production build runs in CI; do not run `ng build` locally.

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

## Teacher configuration

See [Course chest settings](chest-settings.md) for minute precision, countdown visibility, API compatibility, responsive evidence and regression checks.
