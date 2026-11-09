# Reward chest area

The reward-game chest stands in a dedicated seven-hex clearing beside the starting market,
reached through a three-hex approach. Its placement is deterministic. The clearing, approach and
one-hex scenery apron are reserved before decoration and NPC placement. Background islands and
snow scenery also respect the reservation. Ordinary content chests are unaffected.

## Biomes

| Catalogue | Engine    | Approach                 | Desktop evidence                                               |
| --------- | --------- | ------------------------ | -------------------------------------------------------------- |
| Forest    | meadow    | Grass trail              | [Forest](../pr-screenshots/reward-chest-area/forest.png)       |
| Sandstone | meadow    | Existing Forest alias    | [Sandstone](../pr-screenshots/reward-chest-area/sandstone.png) |
| Desert    | desert    | Sandstone terrace        | [Desert](../pr-screenshots/reward-chest-area/desert.png)       |
| Snow      | snow      | Snow trail               | [Snow](../pr-screenshots/reward-chest-area/snow.png)           |
| Nether    | lava      | Basalt deck              | [Lava](../pr-screenshots/reward-chest-area/lava.png)           |
| Space     | space     | Metal walkway            | [Space](../pr-screenshots/reward-chest-area/space.png)         |
| Japan     | japan     | Wooden bridge            | [Japan](../pr-screenshots/reward-chest-area/japan.png)         |
| Cyberpunk | cyberpunk | Metal walkway            | [Cyberpunk](../pr-screenshots/reward-chest-area/cyberpunk.png) |
| Zombie    | zombie    | Paved courtyard approach | [Zombie](../pr-screenshots/reward-chest-area/zombie.png)       |
| Cemetery  | cemetery  | Stone courtyard approach | [Cemetery](../pr-screenshots/reward-chest-area/cemetery.png)   |
| pirate    | pirate    | Wooden bridge            | [Pirate](../pr-screenshots/reward-chest-area/pirate.png)       |

Sandstone already maps to meadow in the catalogue/editor contract; this change does not introduce
an eleventh engine biome. Terrain, buildings and chest assets retain the existing biome styling.

## Readiness and ownership

The page sends readiness to the engine only for a student with a resolved status whose `enabled`
and `available` fields are both true. Loading, errors, cooldown, a disabled game, the open game and
the shop suppress the aura. The existing game-opening rules, API and chest animation remain intact.
The status is refreshed on the existing cooldown/expiry timers and when the game closes.

Readiness is cached independently of GLB loading and proximity, then applied when the model arrives.
An obsolete load cannot attach to another layout. Rebuilding a world reapplies the page's status.
The engine owns and releases the aura's geometry/materials and approach decks independently of the
shared asset cache. The aura adds no textures, lights or shadow maps.

With effects off or reduced motion, only a static yellow ring remains. Otherwise the ring pulses
gently, a yellow glow fades upward and twelve particles rise. Existing interaction prompts remain
available; the aura supplements their text rather than replacing it.

## Verification

Base: `origin/develop` at `ae7d303a3ccd`, fetched before creating
`fix/roadmap-reward-chest-area`. No merge or rebase of the cemetery branch was needed.

- TPI readiness on the base ref: 0 errors, 1 existing marketplace route warning. The working-tree
  scan reported 0 errors and 0 warnings. This change does not alter marketplace routing.
- 83 focused tests passed, covering deterministic placement, flood-fill access, scenery/structure exclusion,
  portal-bearing and larger maps, the Sandstone alias, readiness transitions, reduced motion,
  effects off, disposal, availability before model loading and stale layout loads.
- TypeScript is checked with `tsc --noEmit` for both application and test configurations.
- [Browser results](../pr-screenshots/reward-chest-area/checks.json) record the eleven catalogue
  cases. Chrome exercises actual engine pathfinding from market to chest and back, proximity
  exclusivity, aura visibility, effects off, reduced motion and teardown. Desktop captures use
  1280 × 800; `*-mobile.png` captures use an emulated 390 × 844 viewport.
- Browser evidence uses the real generator, renderer, assets and movement controller with local
  DI fixtures and controlled readiness. It does **not** prove authentication, gateway status
  retrieval, real minigame attempts or physical mobile touch input.

Reproduce the preview with `node scripts/3d/preview-reward-chest.mjs`, then run
`node scripts/3d/check-reward-chest.mjs`. Open
`http://127.0.0.1:5188/reward-chest?biome=japan` to inspect it manually; `biome` accepts an engine ID
from the table. The scripts do not change the application routes or backend configuration.

Run the focused specs using Vitest with a jsdom environment, then `npm run verify`. No local
`ng build` is needed or permitted by this repository's rules. No branch push or PR is part of this
delivery.

The full quality gate also required formatting the two existing ranking HTTP adapter files.
Those changes are Prettier-only; their behavior is unchanged.
