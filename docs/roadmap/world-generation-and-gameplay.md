# Organic worlds and gameplay

The normal course world uses a connected, asymmetric hex landscape in all ten biomes:
meadow, desert, Japan, snow, lava, space, zombie, cemetery, cyberpunk and pirate.
Buildings keep the biome's identity, paths reach their entrances, and discrete elevations
remain visible in the original beveled hex terrain. The local public entry stays on port 7242.

## Responsibilities and invariants

| Area                 | Main implementation                                                            | Contract                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Layout               | `domain/world-gen/organic-world.ts`                                            | Seeded scene patches grow around educational nodes; preserve ids, prerequisites, attachments, rewards and portals.             |
| Terrain              | `engine/hex-terrain.ts`, `domain/world-gen/hex-terrain-data.ts`                | Rendering, ground sampling and stair traversal use the same per-hex elevations.                                                |
| Navigation           | `domain/world-gen/hex-path.ts`, `stand-spot.ts`, `engine/building-collider.ts` | Routes and character collision use measured, rotated building footprints. An approach point must also have a clear hex center. |
| Environment          | `engine/world-footprint.ts`, `ocean-3d.ts`, `ocean-shore.ts`                   | Water covers the actual world bounds; coastal decoration follows exposed land rather than one enclosing circle.                |
| Castles              | `engine/final-castle-fit.ts`                                                   | Uniform scaling targets 7 units high with a 6-unit width/depth cap; measure collision afterward.                               |
| Minimap              | `ui/world-minimap/`, `engine/world-minimap-*`                                  | Cached Canvas 2D cartography plus live local world state; no second WebGL render, backend polling or pathfinding.              |
| Ground companions    | `engine/ground-pet-follower.ts`                                                | Follow the player's actual trail and speed, use the terrain height, and retrace safe idle excursions before following again.   |
| Interaction feedback | `engine/interaction-marker.ts`, `click-destination-marker.ts`                  | NPC selection and the persistent interaction arrow are independent of the red movement-click effect.                           |

Appending content consumes later lots. The generator's optional `previous` layout reconciles
destinations by node/attachment identity when removing or reordering content; it is an in-memory
input, not a new persistence API. Recreating the same input and seed is deterministic.

Buildings are solid, including decorative houses. Open gates and arches retain their passage.
Access stripes continue from the road beneath the doorway. Large castle approaches reject a
free point on the edge of an occupied hex because routing must traverse that hex's center.
This is a collision lookup, not an additional path search on each minimap frame.

## Biome landmarks

The pirate challenge tower, annex and final castle use the supplied Pirate Gauntlet,
Port Registry and Corsair Keep GLBs. The cemetery's final castle uses the supplied Necrópolis.
Their provenance is documented beside the assets in `PROVIDED_BUILDINGS.md`; the original
Quaternius/Kenney notices describe their respective original packs.

Per-kit fitting seats and orients each model first. Shared final-castle fitting then preserves
its silhouette while applying the global budget. Necrópolis reaches 7 units high; the wider
pirate ship reaches the 6-unit width cap first and finishes near 6.51 units high. Broad lava
and desert fortresses also finish below 7 when the width cap wins. Terrain elevation is separate
from the building's own height.

The static building cache batches compatible meshes while preserving geometry and material
properties, including green emission and violet glass. Fitting changes clone transforms only;
shared GLTF buffers and materials stay owned by the world-scoped asset cache.

Zombie lamps have a separate sparse roadside budget and cannot enter the vegetation pool.
Cyberpunk keeps its night palette with shorter playable buildings, cyan route strips and a
small reused pool of nearby, shadow-free lights. Pirate tentacles play their embedded idle
clips. FX OFF and reduced-motion handling remain part of each biome's existing controls.

## Minimap, controls and performance

The minimap starts folded at bottom left. Its circular launcher and the dance launcher share
the 56px HUD size and translucent surface. The dance wheel is 50% larger than its former size.
M toggles the map on keydown; it does not require a hold, ignores repeat events and leaves text
entry and modified shortcuts alone. Escape collapses the panel and returns focus to its launcher.

The internal collapse control remains available while expanded. Opening waits for layout before
measuring the canvas and focusing the panel. Closing immediately stops the animation-frame loop
and makes controls inert; CSS briefly displays the cached frame during the exit. Rapid reopening
must never create duplicate loops. Spatial transitions are removed under reduced motion.

While open and visible, drawing follows the screen at at most 30 updates per second. The static
background is limited to 2048px per axis and reused across pan, zoom and reopening. Symbols use
the same UI-kit geometry as the legend: NPC, shop, challenge, annex, portal, castle and chest.
Icons fill progressively on approach, while locked icons remain hollow with a lock badge.

`minimapSnapshot()` observes the controller's already-computed route. Do not call `nodeSpot()`
or `movementPath()` inside it: those can perform route searches and previously caused walking
stalls. Closing, hiding the tab or destroying the component stops updates. GPU/CPU work for
water, effects and the minimap is client-side; these features introduce no server tick or new
polling endpoint. Actual rendering cost still depends on hardware and the size of the world.

## Automated verification

Do not run a local `ng build`; the repository's production build belongs to CI. Use the normal
quality gate and unit tests, limiting workers on development machines:

```powershell
npm run verify
$env:CI='1'
$env:NG_BUILD_MAX_WORKERS='1'
$env:VITEST_MAX_WORKERS='1'
npx ng test --no-watch
```

If compiling the complete suite alongside the local server exhausts memory, run exactly
the same spec catalogue in sequential bundles instead:

```powershell
node scripts/tests/run-angular-batches.mjs
```

The runner includes tracked and untracked `src/**/*.spec.ts` files, defaults to 90 specs
per bundle, one worker and a 4GB heap, and writes the full manifest, result counts and per-batch
logs to `test-results/angular-batches/`. It stops on a compilation/runner failure and continues
past individual failing tests so the final report is complete; any failed batch makes the command
fail. `ANGULAR_TEST_BATCH_SIZE` (1–150), `ANGULAR_TEST_OUTPUT` and optional comma-separated
`ANGULAR_TEST_SCOPES` prefixes configure it. Omit scopes when validating the complete suite.

For a focused regression run of the affected areas:

```powershell
npx ng test --no-watch --include='src/app/features/roadmap/**/*.spec.ts' --include='src/app/features/harbor/**/*.spec.ts' --include='src/app/core/layout/character-modal/*.spec.ts'
```

The tests cover deterministic growth/removal, all ten biome generators, elevation traversal,
building access and rotated collision, shared castle limits, NPC interaction priority, click
feedback lifetime, safe companion following/roaming and minimap symbols/lifecycle. Minimap
tests explicitly prohibit route searches in snapshots and duplicate loops after rapid reopening.

Validate actual supplied GLBs separately from synthetic placement fixtures:

```powershell
npx vitest run scripts/tests/cemetery-assets.spec.mjs scripts/tests/pirate-assets.spec.mjs scripts/tests/snow-assets.spec.mjs scripts/tests/gunslinger-assets.spec.mjs --environment node --maxWorkers=1
```

Cemetery and pirate checks exercise the production order through final castle fitting, then
re-measure collision and verify shared source geometry/materials remain unchanged.

The real-engine browser runner starts an isolated viewer using repository assets and fixture
lessons. It does not log in or mutate backend data:

```powershell
$env:WORLD_QA_LAYOUT='organic'
$env:WORLD_QA_BIOMES='meadow,desert,japan,snow,lava,space,zombie,cemetery,cyberpunk,pirate'
$env:WORLD_QA_COUNTS='10,100'
$env:WORLD_QA_OUTPUT='test-results/continuous-city-worlds'
node scripts/3d/check-world-environment.mjs
```

The runner verifies walking to elevated nodes and the final castle, blocked passage through
buildings, castle height/width/grounding, water coverage, FX toggling, viewport resizing and
browser errors. It saves screenshots and `verification.json` under the ignored output directory.
An isolated 390px viewer checks engine resizing; the normal application retains its desktop
viewport restriction, so application UI checks use 1024px or wider.

### Captured frontend evidence

Pre-publication verification against integrated `develop` at `6310840bb5a3`:

- 1,279 tests passed in 31 files after the final merge, covering affected upstream screens,
  routing, dictionaries, world generation and minimap/page lifecycle.
- 222 admin regression tests and 17 real-asset tests passed separately.
- All 20 browser scenarios passed: each of the ten biomes with 10 and 100 fixture nodes.
- The application HUD passed at 1440px and 1024px with 100 nodes: disclosure, M/Escape,
  focus restoration, cached drawing, no closed updates and reduced motion. Average minimap paint
  was approximately 0.71ms on this machine; this is a local sample, not a performance guarantee.
- `npm run verify` passed; the readiness scan reported zero errors and zero warnings.

The final publication sync also integrated develop `6394d0d7aa58`, including the upstream
casino removal. A further 342 tests passed in 12 files, rechecking root/navigation contracts,
dictionaries and world/minimap integration after that sync. The map implementation and assets
were unchanged by it. The normal push hook repeats the static verification on the published head.

The broader local sweep completed 720 spec files. Its seven stale assertions/translation-contract
failures were corrected and their files reran successfully in the checks above. The full suite
remains a CI requirement: compiling the complete catalogue exceeded this 16GB development
machine's available memory. These counts describe separate runs, not a deduplicated total.

The following capture uses 100 fixture nodes and the real engine/assets, not concept art.
Run the browser command above to reproduce it and the other biome captures.

![Japan with 100 nodes, connected hex terrain, entrance paths and continuous coastal water](./screenshots/organic-japan-100.png)

![Actual application minimap with 100 fixture nodes and matching point-of-interest legend](./screenshots/minimap-100.png)

## Application review

The UI audit has no new harness blockers. Its five native-title suggestions are intentional
for this HUD: translated ARIA names, state and visible M badges supply the accessible controls;
titles only add optional hover hints. A nested tooltip's Escape handling would introduce another
dismissal layer over the map's immediate Escape close. Canvas maps have a text alternative listing
points of interest, and icon shape/status badges supplement color. Existing findings outside the
changed lines remain outside this change's scope.

1. Enter a course world in each biome. Visit the first and last nodes, an annex and the castle.
   Confirm entrance paths, stairs, collision, readable node markers and continuous water.
2. Click near an NPC and a building. Confirm NPC priority and the golden interaction indicator.
   Click the ground separately: red curved arrows and their ring converge inward and last 1.5s.
3. Open the minimap with its button and M. Pan, zoom, recenter, walk, collapse with Escape, and
   reopen rapidly. Check focus, the matching legend and progressively filled nearby symbols.
4. Fold the map or hide the tab. Confirm updates pause and the existing background is reused on
   reopening. Repeat with the operating system's reduced-motion preference.
5. Follow paths and stairs with a ground companion at walking/running speed, then stop. It should
   stay on the trail while moving and roam safely within its leash while idle.
6. Open character editing. Check equal option sizes in three columns, readable labels across
   categories, and the dance/map button alignment beside the assistant.

These local fixture checks prove frontend behavior. They do not replace gateway authorization,
organization-isolation or backend event-contract testing. This change adds no backend schema,
permission catalogue, organization default, event contract or new cross-service API call.
