# Learning map layout

The [learning map editor](learning-map-editor.md) does not let the browser place anything: every region, card, port, arrow and label position comes from a pure TypeScript pipeline in `domain/map-layout`, and the canvas only paints the result inside one transformed «world» element. Keeping it pure makes it testable in jsdom and deterministic between renders. The pipeline works in **two levels**: first each region lays out its own cards, then the regions are packed as boxes. The graph library sits behind an interface, `MapLayoutEngine`, so the screen never imports `@dagrejs/dagre` directly and the engine can be swapped through the `MAP_LAYOUT_ENGINE` injection token.

## Índice

- [Pipeline](#pipeline)
- [Inside a region](#inside-a-region)
- [Packing the regions](#packing-the-regions)
- [Routing the arrows](#routing-the-arrows)
- [Camera math](#camera-math)
- [Casos borde](#casos-borde)
- [Relacionado](#relacionado)

## Pipeline

```mermaid
flowchart LR
    Units[Units and nodes] --> Inner[innerLayout per region]
    Inner --> Pack[packRegions]
    Pack --> Result[LayoutResult]
    Result --> Route[routeEdges]
    Result --> Camera[fitCamera / clampCamera]
    Route --> Paint[Canvas paints SVG paths and labels]
```

| Step                       | Code                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| innerLayout, packing input | [dagre-layout.engine.ts](../../src/app/features/roadmap/domain/map-layout/dagre-layout.engine.ts) |
| packRegions                | [region-packing.ts](../../src/app/features/roadmap/domain/map-layout/region-packing.ts)           |
| Types and `MAP_METRICS`    | [map-layout.ts](../../src/app/features/roadmap/domain/map-layout/map-layout.ts)                   |
| routeEdges                 | [edge-router.ts](../../src/app/features/roadmap/domain/map-layout/edge-router.ts)                 |
| Camera                     | [map-camera.ts](../../src/app/features/roadmap/domain/map-layout/map-camera.ts)                   |

The canvas recomputes the layout only when units, relations, region views or label widths change; the camera never triggers a layout.

## Inside a region

`DagreLayoutEngine` asks dagre for ranks and orders of the region's internal REQUIRES edges, then folds the result into a dense grid of at most `maxColumns` (3) columns per band. Long chains wrap into the next band instead of making a region very wide.

| Metric     | Value        | Why                                                             |
| ---------- | ------------ | --------------------------------------------------------------- |
| Card       | 208 × 56 px  | Compact cards: name, type, glyph                                |
| Column gap | 56 to 132 px | Grows with the longest edge label so labels fit between columns |
| Row gap    | 24 px        | Room for one horizontal lane                                    |
| Band lane  | 30 px        | Channel for arrows that go back or change band                  |

Each region also exposes `columnX`, `laneY` per band and `topLaneY`, which the router uses as channels. A collapsed region keeps only its header; summary shows a subset of the same grid, so positions are stable when it expands.

## Packing the regions

`packRegions` is a skyline packer: regions are placed one by one at the lowest free spot, in dependency order (`flowOrder`: longest path over unit rules, then display order). Each candidate spot is scored by total height, width against the viewport aspect, the distance to linked regions weighted by how many relations join them (unit rules weigh 3, node relations 1) and a movement penalty against the previous positions. The penalty is what keeps the map from reshuffling when one region expands.

> The packer is stateful through the previous positions. A new `DagreLayoutEngine` instance starts from scratch, so the canvas keeps one instance for its lifetime.

## Routing the arrows

`routeEdges` draws orthogonal paths with ports on card sides and three plans:

| Plan    | When                                                   | Shape                                                                             |
| ------- | ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `next`  | Target in the next column of the same band             | Fan-in bus: arrows to one target share a trunk near the source and enter together |
| `skip`  | Same row, skipping columns                             | Runs along the row channel                                                        |
| `other` | Same column, backwards, another band or another region | Through band lanes; between regions in two stages via region ports                |

Parallel arrows get fixed lane offsets (`TRACK` 10 px), entries to one side are spread by 8 px, and a crossing over a vertical segment draws a small hop. The label sits on the longest horizontal run (`labelAnchor`), never on a port, and `labelRoom` tells the canvas whether it fits. A selected relation is highlighted by width and a halo while keeping its type colour.

## Camera math

| Function       | Rule                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `zoomAt`       | Zooms keeping the world point under the cursor fixed                                                                   |
| `fitCamera`    | Fits the content box with 48 px padding, clamped between `MIN_ZOOM` and `FIT_MAX_ZOOM`                                 |
| `clampCamera`  | Keeps a visible share of the content relative to the viewport (`keepVisible`: 20% of the side, between 120 and 320 px) |
| `centreOn`     | Centres a world point, used by the minimap and keyboard focus                                                          |
| `visibleWorld` | The world rectangle on screen, drawn as the minimap frame                                                              |

## Casos borde

| Situation                                                     | Behaviour                                                                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Unit rule cycle between regions                               | `flowOrder` relaxes a bounded number of passes, so it never loops                                                            |
| Region without nodes                                          | Fixed `emptyRegionHeight` with the «+ Agregar primer nodo» action                                                            |
| Very long label                                               | `labelWidthOf` caps the badge at 176 px; the column gap caps at 132 px                                                       |
| Relation to a node hidden by a collapsed or summarised region | Grouped with the others between the same two ends and drawn once as «N relaciones»; choosing it expands the regions involved |

## Relacionado

- [learning-map-editor.md](learning-map-editor.md) — the screen that paints this layout and the gestures on top of it
- [learning-map-inspector.md](learning-map-inspector.md) — what selecting a card or an arrow opens
- [graph-editor-implementation-status.md](graph-editor-implementation-status.md) — specs that cover folding, packing and routing
