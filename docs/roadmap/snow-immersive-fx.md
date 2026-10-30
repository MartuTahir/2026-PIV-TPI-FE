# Snow world: immersive FX and Hielo structures

FX ON enters the snowy valley with distant mountains, fir trees, moonlight, stars and aurora. FX OFF restores the selected tabletop or arcade room. Wildlife and aurora respect reduced motion. Existing snowfall retains its original behavior.

The three Hielo buildings supplied by the user replace the medieval challenge tower, annex and end castle in both FX modes, matching the Lava integration. No graph IDs, prerequisites, node coordinates or movement rules change. Other biome catalogues keep their models.

| Supplied file        | Repository file under `src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/snow/` | Original dimensions (X × Y × Z) | Normalized footprint |
| -------------------- | ------------------------------------------------------------------------------------- | ------------------------------- | -------------------- |
| `anexoHielo.glb`     | `anexo_hielo.glb`                                                                     | 6.949 × 6.361 × 8.340           | 1.6                  |
| `desafioHielo.glb`   | `desafio_hielo.glb`                                                                   | 6.670 × 11.845 × 8.732          | 1.9                  |
| `fortalezaHielo.glb` | `fortaleza_hielo.glb`                                                                 | 6.949 × 7.656 × 8.340           | 3.2                  |

The GLBs are copied without altering the original files. They contain no external textures or animations. `AssetCacheService.loadStaticBuilding()` safely batches compatible retained meshes by material. A normalization wrapper preserves the layout transform and prevents cumulative scaling. The architectural ground datum is source Y = 0.075, originally the `Isla_manto_nieve` surface. This datum is aligned 0.02 units below the actual hex top after the island is removed. Height is world Y in Three.js; X/Z layout coordinates remain unchanged. Annex icons sit above the resulting roof.

The table records the initial integration. Snow-only preparation now detaches islands, complete bridges and their supports, cranes, crates, barrels and freestanding scenery from a clone before batching. Architecture, entrance stairs, balconies and attached ornaments remain. Original files and other biomes are untouched; cache teardown still releases all source resources. Footprints are now 20% larger: annex 1.92, tower 2.28, castle 3.84, measured around the remaining architecture. The source surface at Y = 0.075 remains the architectural ground datum even after the island is removed.

Skating rinks reserve the complete animated footprint and a safety margin. Placement uses the real world bounds of structures after model loading, and procedural trees, crystals and lanterns stay outside that reserved space. A rink is omitted when no safe location exists. Each procedural fir has a brown low-poly trunk anchored into the snow terrain, with foliage overlapping its top. Hidden trees next to rinks also hide their trunks.

Tests cover the building catalogue, preserved coordinates, idempotent fitting, restored room on FX OFF, animated wildlife, reduced motion, rink separation and resource disposal. Runtime verification must also check the JavaScript and GLBs actually served: the development server can retain a stale compilation after a failed hot rebuild.
