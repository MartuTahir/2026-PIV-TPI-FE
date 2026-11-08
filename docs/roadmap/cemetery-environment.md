# Cemetery immersive low-poly environment

The cemetery now replaces its room/table and abstract ridge blocks with a procedural night landscape when FX is enabled. FX off restores the existing tabletop scene.

The landscape adds modular walled neighborhoods, pitched-roof houses, occasional clock towers and chapels, gated courtyards, fenced grave plots, crypts, cypresses, bare trees, lantern pools and distant faceted hills. Existing playable tiles, node buildings, characters and collision/navigation data are preserved. Mist is seeded around surrounding graveyards instead of directly on encounter tiles.

This is the first implemented interpretation of the approved concept, not a pixel match. It does not add the concept's river/bridge or a new playable entrance. All new geometry is cosmetic. The palette lives with the Three.js biome art, following the other procedural landscapes; application controls and UI-kit styles are unchanged.

## Local preview and verification

- `node scripts/3d/preview-cemetery.mjs` serves a local preview using the real `World3dService`, generated four-node cemetery and repository GLB assets, without authentication or backend changes.
- `node scripts/3d/check-cemetery.mjs` starts its own preview server and Chrome, checks FX on/off, room-theme changes, delayed room-background safety, reduced motion, clearances and mobile canvas sizing. Screenshots and metrics are written to `test-results/cemetery/`.
- Targeted Angular tests: `npx ng test --no-watch --include='src/app/features/roadmap/engine/world-3d.cemetery*.spec.ts' --include='src/app/features/roadmap/engine/cemetery-scenery.spec.ts' --include='src/app/features/roadmap/domain/world-gen/world-gen.spec.ts'`.

The desktop/mobile previews exercise the rendering service, not an authenticated gateway session. Mobile evidence is a Chrome viewport emulation; physical-device performance and touch navigation have not been measured. The existing canvas accessibility is outside this scenery-only change; particles honor reduced motion and the original encounter indicators remain available.

## Integration base

Fetched `origin/develop` at `9af34a502c` and merged its 27 new commits without conflicts in `81dd77657f`. No migrations or organization/permission behavior are introduced by this change. The TPI readiness script could not run because the installed `python.exe` is an inaccessible Windows Store alias; ancestry, merge preview and changed-file inspection were performed directly with Git instead. The Skill Hub connector is unavailable in this session.
