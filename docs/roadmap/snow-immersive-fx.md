# Snow world: immersive FX and Hielo structures

FX ON enters the snowy valley with distant mountains, fir trees, moonlight, stars and aurora. FX OFF restores the selected tabletop or arcade room. Wildlife and aurora respect reduced motion. Existing snowfall retains its original behavior.

The three Hielo buildings supplied by the user replace the medieval challenge tower, annex and end castle in both FX modes, matching the Lava integration. No graph IDs, prerequisites, node coordinates or movement rules change. Other biome catalogues keep their models.

| Supplied file        | Repository file under `src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/snow/` | Original dimensions (X × Y × Z) | Current footprint |
| -------------------- | ------------------------------------------------------------------------------------- | ------------------------------- | ----------------- |
| `anexoHielo.glb`     | `anexo_hielo.glb`                                                                     | 6.949 × 6.361 × 8.340           | 1.92              |
| `desafioHielo.glb`   | `desafio_hielo.glb`                                                                   | 6.670 × 11.845 × 8.732          | 2.28              |
| `fortalezaHielo.glb` | `fortaleza_hielo.glb`                                                                 | 6.949 × 7.656 × 8.340           | 3.84              |

The GLBs are copied without altering the original files. They contain no external textures or animations. `AssetCacheService.loadStaticBuilding()` safely batches compatible retained meshes by material. A normalization wrapper preserves the layout transform and prevents cumulative scaling. The architectural ground datum is source Y = 0.075, originally the `Isla_manto_nieve` surface. This datum is aligned 0.02 units below the actual hex top after the island is removed. Height is world Y in Three.js; X/Z layout coordinates remain unchanged. Annex icons sit above the resulting roof.

Snow-only preparation detaches islands, complete bridges and their supports, cranes, crates, barrels and freestanding scenery from a clone before batching. Architecture, entrance stairs, balconies and attached ornaments remain. The removed `Antorcha`, `Valla` and `Estandarte` groups in these particular exports are ground-mounted exterior props. An ornament parented to architecture is protected even if its name matches an exterior prefix. Real-asset tests pin the source SHA-256 hashes, all removed categories and retained chains, flags and balcony parts: any re-export requires reviewing the preparation contract. Original files and other biomes are untouched; cache teardown still releases all source resources. The table gives the current footprints, measured around the retained architecture; all three are 20% larger than the initial integration. The source surface at Y = 0.075 remains the architectural ground datum even after the island is removed.

Skating rinks reserve the complete animated footprint and a safety margin. Placement uses the real world bounds of explicitly registered ridge, building, annex and static decor models after loading. Avatar, NPC and arbitrary scene containers do not enter this registry. Procedural trees, crystals and lanterns reserve both structure footprints and skating space. A rink is omitted when no safe location exists. Ice surfaces sit just above the maximum rendered terrain height under their complete footprint. Each triangle is clipped to that footprint before its vertices are measured, so uphill edges and interior peaks cannot cover the ice. Unrelated high vertices outside the footprint do not raise the rink. Tapered snow banks overlap the ice and extend below the surrounding terrain, closing gaps along the sloping rim. Animals use that same per-rink surface height. Each procedural fir has a brown low-poly trunk anchored into the snow terrain, with foliage overlapping its top. Hidden trees next to rinks also hide their trunks.

Tests cover the building catalogue, preserved coordinates, idempotent fitting, restored room on FX OFF, animated wildlife, reduced motion, rink separation and resource disposal. Runtime verification must also check the JavaScript and GLBs actually served: the development server can retain a stale compilation after a failed hot rebuild.

## Architecture and ownership

- `snow-kit.ts` selects the three shipped models only for the snow biome. Layout IDs, prerequisites, roads and model positions stay under the existing generator.
- `AssetCacheService` prepares each distinct model once per world cache, then clones the prepared result for its instances. It clones the original GLTF, strips external scenery from that clone and then batches compatible static meshes. The raw source still owns removed geometries; world teardown releases both original and merged resources exactly once.
- `snow-buildings.ts` fits an internal wrapper. Repeated fitting and FX toggles do not accumulate scale or move the layout root. Source Y = 0.075 is an architectural datum, not the model's lowest vertex.
- `World3dService` initializes the valley after the real structures have loaded and been fitted. Snow temporarily extends the camera far plane to cover the terrain and mountain bounds; FX OFF and teardown restore the original custom projection. A delayed room texture cannot overwrite the winter sky. Before initialization, or after a decorative allocation failure, the room stays visible and the board remains playable.
- `SnowResources` owns only procedural resources, including instance buffers. `dispose()` also handles partial construction and repeated teardown. It never disposes the shared GLB cache.
- `findSnowPonds` projects full structure bounds onto X/Z, reserves the rink and the complete animal motion envelope, and searches deterministic positions. It returns fewer rinks when the map has no safe room; unused animal instances have count zero.
- `snow-wildlife.ts` reconstructs every joint from its rest pose each frame. Buffers are allocated from the complete part layout, including when the number of rinks changes. Reduced motion skips pose recomputation and GPU uploads after the initial pose; static ice/bank buffers never upload on animation frames. Resume deltas are clamped. The scene uses instancing instead of a light or draw call for every animal part.

## Reproducible automated checks

These commands verify geometry, integration and resource contracts. They are not a release sign-off or evidence that production CI, browser rendering or accessibility review has passed. Current results and pending checks belong in the draft PR checklist.

Run from the frontend repository, with one worker on memory-constrained machines:

```sh
npx vitest run src/app/features/roadmap/engine/snow-terrain-height.spec.ts src/app/features/roadmap/engine/snow-wildlife.spec.ts src/app/features/roadmap/engine/snow-scenery.spec.ts src/app/features/roadmap/engine/world-3d.snow-effects.spec.ts src/app/features/roadmap/engine/snow-buildings.spec.ts src/app/features/roadmap/engine/asset-cache.service.spec.ts --environment jsdom --maxWorkers=1
npx vitest run scripts/tests/snow-assets.spec.mjs --environment node --maxWorkers=1
npm test
npm run verify
npm run ui:review:pr
```

The real-asset suite checks the committed GLBs rather than substitute boxes: source hash and preservation, removal of islands/bridges/cranes, retained triangle counts after batching, a bounded number of draw calls, the enlarged footprint, the architectural ground datum and idempotent fitting. The Angular suites also exercise delayed textures, both room themes, repeated FX toggles, large-map rink placement, the original mountain overlap, blocked rinks, construction rollback, independent flipper motion, trunk alignment and frozen animation after teardown. Review regressions additionally cover terrain clearance across the full ice perimeter and interior on large maps, indexed/non-indexed terrain clipping, explicit structure registration, vegetation overlap, camera projection restoration, seven-rink buffer capacity and skipped reduced-motion uploads.

The repository forbids local `ng build`; production compilation is performed by the PR workflow. Local unit-test compilation and static verification are separate evidence from that production build.

The draft PR records repository-wide baseline failures separately from roadmap results. Failures inherited unchanged from `develop` remain outside this graphics fix; keep them visible instead of disabling tests or changing unrelated features to hide them.

## Manual runtime checklist

1. Open a snow section through the application's current organization scope. Verify the custom annex, challenge tower and end fortress load without missing assets, bridges or floating islands.
2. With FX ON, verify the winter sky, aurora, terrain, trees with trunks and skating wildlife. Walk near the rinks and inspect their full footprint against existing structures.
3. Toggle FX repeatedly in tabletop and arcade themes. The selected room returns on FX OFF and the valley returns on FX ON without duplicate scenery.
4. Check reduced motion, then leave and reopen the section. Wildlife must freeze appropriately and obsolete scene resources must be released.
5. If edits appear absent, verify the served game module includes `buildSnowScenery`, `stripSnowBuildingScenery` and `snow-tree-trunks`. Check the GLB HTTP responses against the committed hashes before attributing the issue to Git or geometry.

## Integration boundary

This feature introduces no backend calls, permission gates, organization defaults, Kafka events, database migrations or cross-team deployment ordering. Existing APIs and route authorization remain unchanged. The organization-scoped gateway allow/deny matrix is therefore outside this graphics change; the runtime checklist above validates the frontend experience, not a platform-wide deployment.
