# Cemetery immersive low-poly environment

The cemetery now replaces its room/table and abstract ridge blocks with a procedural night landscape when FX is enabled. FX off restores the existing tabletop scene.

The landscape adds modular walled neighborhoods, pitched-roof houses, occasional clock towers and chapels, gated courtyards, fenced grave plots, crypts, cypresses, bare trees, lantern pools and distant faceted hills. Existing playable tiles, node buildings, characters and collision/navigation data are preserved. Mist is seeded around surrounding graveyards instead of directly on encounter tiles.

This is an implemented interpretation of the approved concept, not a pixel match. It does not add the concept's river/bridge or a new playable entrance. All new geometry is cosmetic. The palette lives with the Three.js biome art, following the other procedural landscapes; application controls and UI-kit styles are unchanged.

## Local preview and verification

- `node scripts/3d/preview-cemetery.mjs` serves a local preview using the real `World3dService`, generated four-node cemetery and repository GLB assets, without authentication or backend changes.
- `node scripts/3d/check-cemetery.mjs` starts its own preview server and Chrome, checks FX on/off, room-theme changes, delayed room-background safety, reduced motion, clearances and mobile canvas sizing. Screenshots and metrics are written to `test-results/cemetery/`.
- Targeted Angular tests: `npx ng test --no-watch --include='src/app/features/roadmap/engine/world-3d.cemetery*.spec.ts' --include='src/app/features/roadmap/engine/cemetery-*.spec.ts' --include='src/app/features/roadmap/domain/world-gen/world-gen.spec.ts'`.

The desktop/mobile previews exercise the rendering service, not an authenticated gateway session. Mobile evidence is a Chrome viewport emulation; physical-device performance and touch navigation have not been measured. The existing canvas accessibility is outside this scenery-only change; particles honor reduced motion and the original encounter indicators remain available.

## Integration base

Fetched `origin/develop` at `9af34a502c` and merged its 27 new commits without conflicts in `81dd77657f`. No migrations or organization/permission behavior are introduced by this change. TPI readiness on clean `cb5681059f96` (working-tree contents, Git-tracked file enumeration) reports **0 errors and 1 warning**: the Marketplace header contains `/o/tup` in a pre-existing explanatory comment. Inspection of `origin/develop` confirms this is a documentation example, not a hard-coded navigation target; the scanner flags the comment. That file is unchanged by this feature. The bundled Python runtime was used with UTF-8 mode; tracked-file enumeration avoids scanning dependency/cache directories on Windows. The Skill Hub connector is unavailable in this session.

## Recorded validation

- 357 regression tests passed in 30 files across world rendering, biome effects and world generation after the review fixes and merging develop at `8d973d711221`. See [regression evidence](cemetery-testing.md).
- `npm run verify` passed, with existing repository lint warnings and no errors.
- Chrome desktop (1600 × 900) and mobile viewport (390 × 844): no resource, shader or page errors; FX toggle, theme switch, delayed background protection and reduced motion passed.
- Four-node preview scenery: 18 districts, five graveyards, 126 small trees, eight haunted trees, four ruined shrines and 15 additional route lanterns, rendered by 11 meshes (63,958 triangles including spirit/bat/fog instances). This measures the added scenery only, not whole-scene FPS.
- Browser screenshots and detailed reports: `test-results/cemetery/desktop-fx-on.png`, `desktop-player-view.png`, `desktop-fx-off.png`, `mobile-fx-on.png`, `verification.json`, `verify.log` and `integration-readiness.log`.

## Haunted atmosphere pass

The second pass replaces the generic branch posts with gnarled, tapered trees with forked branches and exposed roots. Some trunks have hollow faces and small spectral eyes. Trees and architecture now cast shadows, creating branch silhouettes across the ground. The surrounding earth has faceted relief, vertex-colored soil/moss variation and shoreline rock banks rather than an uninterrupted flat field.

Grave plots include leaning and damaged headstones, exposed dark graves, displaced coffin lids, debris, candle clusters and broken fence bars. Ruined stone archways, candlelit stone circles and ghostly shrines act as a few distinct landmarks. House windows vary between lit, dark and boarded states. Large tree placement is capped by spacing and selected before background districts; smaller cypresses are less dense than the original version.

`cemetery-haunting.ts` owns instanced low-poly apparitions, orbiting bat silhouettes, localized procedural fog and distant moon geometry. Spirit poses, bats and fog time freeze while hidden or in reduced motion. The haunting has no downloads, canvas textures, colliders, audio changes or jumpscares. Its geometries, materials and instance buffers are released once, independently of the shared asset cache. The existing FX toggle removes the whole immersive layer.

The browser check now records both an overview and a closer player-camera view, and verifies the spirit matrices and fog time under reduced motion. The configurable triangle budget includes the added atmosphere; mesh count is recorded without fixing the batch decomposition, and triangle measurement multiplies instanced geometry by instance count. Whole-scene frame rate and a physical mobile device remain unmeasured.

## Local Docker compiler limits

Hot reloading the large application exhausted the local Docker VM's available memory and interrupted `ng serve` with `SIGKILL`, leaving the edge without its frontend upstream. Local recovery recreates only `webapp` with an extra ignored override, `templates/.cache/cemetery-runtime.yml`: `GOMAXPROCS=2`, `GOMEMLIMIT=768MiB`, and `UV_THREADPOOL_SIZE=4`. It is applied after the existing compose files and local runtime override. The existing Node heap limit and Angular worker setting are retained. No database, volume or mesh service is recreated, and no application setting is committed for this machine-specific recovery.

## Reviewer guide

See [cemetery regression and review evidence](cemetery-testing.md) for reproducible commands, the animated culling regression, scope, review screenshots and test limitations. Motion bounds include full ghost/bat trajectories so instances remain visible at viewport edges.

## Review follow-up

See [PR 2490 review resolutions](cemetery-review-followup.md) for the confirmed defects, lazy FX construction, resource-ownership clarification, portable browser verification and new regressions. The latest base already includes the earlier Ranking formatting, leaving no net Ranking changes in this PR.
