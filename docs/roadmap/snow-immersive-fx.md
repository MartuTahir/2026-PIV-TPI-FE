# Snow world: immersive FX and Hielo structures

FX ON enters the snowy valley with distant mountains, fir trees, moonlight, stars and aurora. FX OFF restores the selected tabletop or arcade room. Wildlife and aurora respect reduced motion. Existing snowfall retains its original behavior.

The three Hielo buildings supplied by the user replace the medieval challenge tower, annex and end castle in both FX modes, matching the Lava integration. No graph IDs, prerequisites, node coordinates or movement rules change. Other biome catalogues keep their models.

| Supplied file        | Repository file under `src/assets/roadmap/world/Hexagon/Assets/gltf/decoration/snow/` | Original dimensions (X × Y × Z) | Normalized footprint |
| -------------------- | ------------------------------------------------------------------------------------- | ------------------------------- | -------------------- |
| `anexoHielo.glb`     | `anexo_hielo.glb`                                                                     | 6.949 × 6.361 × 8.340           | 1.6                  |
| `desafioHielo.glb`   | `desafio_hielo.glb`                                                                   | 6.670 × 11.845 × 8.732          | 1.9                  |
| `fortalezaHielo.glb` | `fortaleza_hielo.glb`                                                                 | 6.949 × 7.656 × 8.340           | 3.2                  |

The GLBs are copied without simplifying triangles or altering the original files. They contain no external textures or animations. `AssetCacheService.loadStaticBuilding()` safely batches compatible static meshes by material. A normalization wrapper preserves the layout transform and prevents cumulative scaling. The three models share a snow-covered island surface at source Y = 0.075 (`Isla_manto_nieve`). This surface is aligned 0.02 units below the actual hex top, burying the rocky island base instead of seating its lowest vertex above the hex. Height is world Y in Three.js; X/Z layout coordinates remain unchanged. Annex icons sit above the resulting roof.

Skating rinks reserve the complete animated footprint and a safety margin. Placement uses the real world bounds of structures after model loading, and procedural trees, crystals and lanterns stay outside that reserved space. A rink is omitted when no safe location exists.

Tests cover the building catalogue, preserved coordinates, idempotent fitting, restored room on FX OFF, animated wildlife, reduced motion, rink separation and resource disposal. Runtime verification must also check the JavaScript and GLBs actually served: the development server can retain a stale compilation after a failed hot rebuild.
