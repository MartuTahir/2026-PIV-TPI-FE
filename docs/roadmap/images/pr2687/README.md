# PR 2687 — In-scene visual & FPS verification

Captured in Playwright Chromium (`1600 × 900`, `ANGLE / Intel Arc 140V Direct3D11`) using the real `World3dService`, `AssetCacheService`, and `genSectionWorld` against `origin/develop` (`be6e51e1e5`, before) and `fix/map-generation` (after), with identical camera framing.

## 1. Lava biome (`4` nodes + reading annexes + final fortress)

| State                        | Grass tiles | Water tiles | Decor props | Draw calls | Triangles | Capture                            |
| ---------------------------- | ----------- | ----------- | ----------- | ---------- | --------- | ---------------------------------- |
| Before (`be6e51e1e5`)        | 96          | 192         | 42          | 702        | 339,805   | [lava-before.png](lava-before.png) |
| After (`fix/map-generation`) | 96          | 192         | 42          | 704        | 306,509   | [lava-after.png](lava-after.png)   |

- Detached `Isla_*` and `Puente_*` diorama supports are stripped before batching (reducing scene triangles by ~33k).
- Annexes (`1.92`), towers (`2.28`), and the final fortress (`4.48`) seat their architectural ground datum (`Y = 0`) at `surfaceHeight - 0.02` inside the volcanic hexes instead of floating on `box.min.y`.

## 2. Large unit (`24` nodes + `24` reading attachments)

| State                        | Grass tiles | Road tiles | Water tiles | Decor props | Draw calls | Triangles | Avg frame | FPS  | Capture                                              |
| ---------------------------- | ----------- | ---------- | ----------- | ----------- | ---------- | --------- | --------- | ---- | ---------------------------------------------------- |
| Before (`be6e51e1e5`)        | 271         | 279        | 274         | 49          | 520        | 112,238   | 16.67 ms  | 60.0 | [unit-24-nodes-before.png](unit-24-nodes-before.png) |
| After (`fix/map-generation`) | 420         | 279        | 455         | 147         | 853        | 128,372   | 17.64 ms  | 56.7 | [unit-24-nodes-after.png](unit-24-nodes-after.png)   |

- Later districts (nodes `12..23` and the final castle) retain their 1-ring grass surround, shoreline water ring, and `1/3` free-tile decoration density instead of truncating at `260` tiles / `260` waters / `40` props.
- Measured over 120 `requestAnimationFrame` frames at `1600 × 900`: **56.7 FPS** (`17.64 ms/frame`).
