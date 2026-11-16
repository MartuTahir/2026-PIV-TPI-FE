# Japan environment

The Japan world has an immersive coastal landscape when FX is enabled: snow-capped Fuji,
coastal villages, pine and cherry gardens, bamboo, a shrine with an arched bridge, sailing
boats and breaking foam around the seven rocky islets. FX OFF restores the existing tabletop environment.
The playable hexes, progression, player collisions and market entry controls keep their
existing behavior. Walking near the market only offers entry; it does not hide the coast.
Explicit shop entry calls `setInStore(true)` to load the apartment backdrop; closing calls
`setInStore(false)` to restore the coast. The shop overlay remains available if the asset fails.

## Implementation

| Module                        | Responsibility                                                                                                         |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `engine/japan-scenery.ts`     | Builds the procedural geometry, batches materials, animates ships/water and releases owned GPU resources.              |
| `engine/japan-water-route.ts` | Builds collision-checked closed sailing routes once per world.                                                         |
| `engine/world-3d.service.ts`  | Passes the generated land footprints, integrates updates, toggles FX/interior visibility and disposes the environment. |

Paths in this table are relative to `src/app/features/roadmap/`.

### Coordinates and navigation

The builder accepts world-space land footprints and translates them into island-local
coordinates. Scene geometry and routes stay local to the landscape group, so boards whose
center is away from the origin have the same clearance guarantees.

Land includes main hexes, road hexes, detached decorative islets, procedural coastal terrain,
rocks, the shrine island and bridge supports. Footprints conservatively contain their land
surfaces. The navigation grid expands them by **1.9 world units**: a 1.5-unit circumscribed
hull, including roll, plus 0.4 units of clearance. A* connects waypoints over water. Both
adjacent grid edges and simplified route segments check their entire swept length, preventing
diagonal corner cuts and crossings whose endpoints happen to lie in water.

Boats advance along cumulative route lengths at a fixed speed, independent of waypoint
spacing. Only heading is eased; rounding positions could cut a shore corner. If no safe
closed route with positive finite length exists, boats are omitted rather than placed on land. These boats are scenery,
not player-controlled vehicles or gameplay colliders.

### Animation and resource ownership

The renderer advances the environment using elapsed seconds. Boats follow the waves and
roll gently. Instanced translucent foam bands around the seven rocky islets expand and fade;
the main coastal bays do not have foam anchors. Wind streaks drift and
fade too. Hidden scenery, FX OFF and reduced motion pause the new animation.

Static objects are merged into vertex-colored batches. Two ship batches and two instanced
water batches bring the normal scenery to at most **11 draw calls**, excluding the existing
board, characters and shadow passes. The geometry test checks a 65,000-triangle budget for
its fixture and counts indexed geometry and every instance. Larger boards add exposed-edge
geometry; the draw-call budget stays constant. This is a geometry budget, not a device FPS
benchmark.

Every generated geometry, material and instance buffer belongs to the scenery. `dispose()`
is idempotent and subsequent updates do nothing. Cached GLTF assets remain owned by the
existing asset cache. Failed construction releases partial batches, logs the error and keeps
the playable tabletop visible, including after subsequent FX toggles. Ocean color bands use
the island center, initialized before the first maritime theme is built.

## Automated checks

Run these commands from the frontend repository root:

```powershell
# Pure navigation, geometry, animation and shared-ocean regressions.
node node_modules/vitest/vitest.mjs run src/app/features/roadmap/engine/japan-water-route.spec.ts src/app/features/roadmap/engine/japan-scenery.spec.ts src/app/features/roadmap/engine/ocean-3d.spec.ts --environment node --maxWorkers=1

# Angular integration: FX/interior switching, resource ownership and market proximity.
node node_modules/@angular/cli/bin/ng.js test --no-watch --include src/app/features/roadmap/engine/world-3d.japan.spec.ts

# Related-feature regression suite, with a bounded worker count.
$env:VITEST_MAX_WORKERS='1'
node node_modules/@angular/cli/bin/ng.js test --no-watch --include 'src/app/features/roadmap/**/*.spec.ts'

# Full repository gates, also enforced by the normal Git hooks.
npm run verify
```

The tests cover complete sailing circuits on generated one-node and larger maps, detached
land, translated boards, swept-segment clearance, blocked water, hidden/reduced-motion
freezing, indexed/instanced geometry budgets and exactly-once instance-buffer disposal.
The Angular tests also preserve store retries and ensure that delayed room textures cannot
replace the active Japan sky.

### Browser regression check

With Chrome installed, run:

```powershell
node scripts/3d/check-japan.mjs
```

The script starts its own loopback-only Vite server on an available port, uses the real
`World3dService`, world generator and repository models, then closes Chrome and the server.
It checks visible ship/foam movement, reduced motion, FX ON/OFF, entry/exit from the actual
market proximity radius, and 20 simulated minutes of both boats sailing past every land hex.
It also checks the mobile canvas and camera aspect at 390 × 844 and rejects HTTP, page and
shader errors, including errors during scene initialization.

Reports and screenshots go to `test-results/japan/` (ignored by Git). `JAPAN_QA_OUTPUT`
overrides that destination; `JAPAN_BROWSER_CHANNEL` selects another installed Playwright
Chromium channel. Screenshots below are selected outputs from this check, not generated art.

![Japan with FX enabled](japan-environment/desktop-fx-on.png)

![Japan at a narrow viewport](japan-environment/mobile-fx-on.png)

For manual inspection, run `node scripts/3d/preview-japan.mjs` and open
<http://127.0.0.1:5187/japan>. Drag to orbit, scroll to zoom, and use the existing movement
controls. The preview fixture uses a wider camera framing to show the board and coastline.
Avatar assembly and backend callbacks are local fixtures: this is a rendering regression
check, not evidence of authenticated gateway/permission/organization integration.

## Review and release scope

The change introduces no API calls, Kafka contracts, migrations, permission codes or
organization defaults. Both cross-team call and event inventories are empty. It does not
require a registry/grant change or coordinated producer/consumer rollout.

The new decoration introduces no interactive controls, meaningful status colors or UI copy.
The review focuses on the scene's gameplay visibility, retained entry controls, reduced
motion, FX pause, viewport sizing and GPU resource ownership. Existing screen-reader and
keyboard alternatives of the roadmap remain the responsibility of the existing page.

Review the generated browser report together with the focused tests and repository gates.
Production build validation belongs to CI; do not run a standalone local production build.
