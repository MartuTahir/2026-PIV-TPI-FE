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

Fetched `origin/develop` at `9af34a502c` and merged its 27 new commits without conflicts in `81dd77657f`. No migrations or organization/permission behavior are introduced by this change. TPI readiness on clean `cb5681059f96` (working-tree contents, Git-tracked file enumeration) reports **0 errors and 1 warning**: the Marketplace header contains `/o/tup` in a pre-existing explanatory comment. Inspection of `origin/develop` confirms this is a documentation example, not a hard-coded navigation target; the scanner flags the comment. That file is unchanged by this feature. The bundled Python runtime was used with UTF-8 mode; tracked-file enumeration avoids scanning dependency/cache directories on Windows. The Skill Hub connector is unavailable in this session.

## Recorded validation

- 53 targeted Angular tests passed across the cemetery rendering/effects and world generator.
- `npm run verify` passed, with existing repository lint warnings and no errors.
- Chrome desktop (1600 × 900) and mobile viewport (390 × 844): no resource, shader or page errors; FX toggle, theme switch, delayed background protection and reduced motion passed.
- Four-node preview scenery: 18 districts, 14 graveyards, 339 trees and 11 additional route lanterns, rendered by six meshes (39,648 triangles). This measures the added scenery only, not whole-scene FPS.
- Browser screenshots and detailed reports: `test-results/cemetery/desktop-fx-on.png`, `desktop-fx-off.png`, `mobile-fx-on.png`, `verification.json`, `verify.log` and `integration-readiness.log`.
