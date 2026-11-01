# Matching chest — session mock

The island's chest sits beside the market approach. Learners inspect 14 pairs, press Start, watch the cards turn over, gather, shuffle and redeal, then select exactly two cards. A mismatch ends the round. A match opens the gold-only chest and adds two **test** coins. Close the modal and interact again for a new round. Lives never participate.

## Temporary boundary

`CHEST_GAME` in `data-access/chest-game/chest-game.port.ts` supplies the `ChestGame` interface (`open`, `begin`, `pick`, `close`). The default is `MockChestGame`: an in-memory simulation, isolated by organization, learner and course. Its balance survives navigation within the current page session, but not a reload. It never writes Accounting, emits challenge events, or increases the real shop balance. The UI explicitly identifies test coins.

The mock validates a pair and applies its simulated reward atomically once per attempt. This is a local behavior model, not server-side authorization or anti-cheat protection. No HTTP route has been invented for the pending integration.

## Replacing the mock

Accounting issue: https://github.com/2026-P4-BE/tpi-accounting/issues/417

Once the contract is available, the game backend must own the random deal, two selections, victory, configurable availability and reward idempotency. That backend calls Accounting with its service credentials; the browser never submits arbitrary credit commands or publishes `CHALLENGE_COMPLETED`.

Implement an HTTP adapter for `CHEST_GAME`, replace its factory/provider, and refresh the authoritative account after confirmed settlement. Keep pending/confirmed/failed settlement distinct: do not announce real credited coins before Accounting confirms them. Replace the test-balance note and session total at that point. Teacher configuration and reward intervals are intentionally deferred.

## Checks

- Domain tests: 28 cards, two of each symbol, one pair only, invalid/repeated picks, scope isolation and one reward per win.
- Animation tests: closed initially, opening only on victory, reset between rounds, reduced motion and shared-asset ownership.
- Component tests: all cards visible before Start, covered and selectable after dealing, no symbol names exposed in face-down accessible labels.
- Modal uses the UI kit and `OverlayFocusDirective`; world controls are blocked while it is open and the opener regains focus on close.
- Spanish, English and Portuguese strings are provided.

The GLB and the fourteen symbol images derive from the files supplied by the user. The animated GLB removes the skull, bottles and outside coin piles; its glow uses portable emissive geometry.
