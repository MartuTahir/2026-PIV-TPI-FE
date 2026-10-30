# Learning map editor

The «Mapa de aprendizaje» tab (`teacher/course/:id/graph`) is the teacher's workspace for the whole course graph: every unit as a region, every node as a card, every relation as an arrow, and a contextual inspector on the right. It replaced the first version built on the kit's `GenericCurriculumGraph`, which has no regions, no typed or parallel edges and no edge selection (kit gaps listed in [ui-kit-issues-draft.md](ui-kit-issues-draft.md)). The screen is a **teacher tool, not a student view**: it never simulates progress states, and a future «Vista previa» is the place for the student's perspective. The map is drawn by a custom canvas over a pluggable [layout pipeline](learning-map-layout.md); editing happens in the [inspector](learning-map-inspector.md); unit prerequisites open the [prerequisites screen](prerequisites-screen.md).

## Índice

- [Screen structure](#screen-structure)
- [What the map shows](#what-the-map-shows)
- [Camera and navigation](#camera-and-navigation)
- [Relate mode](#relate-mode)
- [Code map](#code-map)
- [Casos borde](#casos-borde)
- [Relacionado](#relacionado)

## Screen structure

The page fills the window below the course editor header, so the page itself never scrolls on desktop. The course editor shell tightens its spacing on this tab (`is-compact` in `course-editor-page`).

```mermaid
flowchart TB
    Shell[Course editor shell: back link, title, tabs] --> Toolbar
    Toolbar[Toolbar row: mode, legend, view filter, hidden relations] --> Workspace
    Workspace --> Map[Learning map canvas]
    Workspace --> Inspector[Inspector, collapsible]
```

| Node                | Page                                                   |
| ------------------- | ------------------------------------------------------ |
| Learning map canvas | [learning-map-layout.md](learning-map-layout.md)       |
| Inspector           | [learning-map-inspector.md](learning-map-inspector.md) |

The toolbar is one compact row: «Seleccionar / Relacionar», the line-style legend (solid = requires, dashed = recommends, dotted = related), the «Ver» relation filter and «Mostrar relaciones ocultas». All of it is presentation state; none of it is saved.

The inspector opens on its own until the teacher closes it with its top-right button; after that, selecting things does not reopen it (`inspectorManuallyClosed`). A floating «Inspector» button brings it back without shifting the map.

## What the map shows

| Element                | Meaning                                                              | Source                            |
| ---------------------- | -------------------------------------------------------------------- | --------------------------------- |
| Region                 | One unit or subsection, with its biome icon and accent               | `editorUnitsOf` + `regionThemeOf` |
| Card                   | One editable node: glyph by type, name, type, «opcional», «borrador» | `editorNodesOf` + `nodeGlyphOf`   |
| Lock glyph on a card   | The node has an unlock rule (saved or drafted)                       | `requirementSummary` of its draft |
| Solid arrow            | REQUIRES: prerequisite to dependent, derived from saved rules        | `editorRelationsOf`               |
| Dashed or dotted arrow | Informational relation with its own id                               | roadmap relations                 |
| Dashed preview arrow   | A relation being created, or a prerequisite only in a draft          | `pendingLinks`                    |

Regions have three views: collapsed (header only), summary (four cards: possible entry points and landmarks first, the selected node always kept; «+N más») and expanded. Summary is a true subset of the expanded grid, so cards never jump when a region expands. Empty regions show «+ Agregar primer nodo», which opens the course map where node creation lives.

> Arrows are a projection of saved rules. Drawing or removing a REQUIRES arrow never writes by itself: it changes the target's rule draft, which the teacher saves from the inspector.

## Camera and navigation

The camera is a single source of truth, `MapCamera { x, y, zoom }`. Pan, wheel zoom at the cursor, «Ajustar» and the minimap all write it through `setCamera`, which clamps it so part of the content always stays in view.

| Gesture               | Effect                                                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Drag on empty space   | Pan. Never starts on a card, a relation, a button, a handle or a control (`NO_PAN`)                                                            |
| Wheel                 | Zoom at the cursor, between `MIN_ZOOM` 0.35 and `MAX_ZOOM` 1.6                                                                                 |
| «Ajustar»             | Fits the content bounding box, never above `FIT_MAX_ZOOM` 1                                                                                    |
| Minimap click or drag | Centres the camera on that point                                                                                                               |
| Keyboard              | Arrows, Home and End move between cards and bring the focused one into view; `+`, `-` zoom; `0` fits; Escape cancels a drag or a picked source |

The initial fit waits until the viewport has a real width and height; fitting a zero-height box once produced a 35% zoom.

## Relate mode

In «Relacionar» each card shows a handle on its right edge (10 px dot, 24 px hit area). Dragging from it uses Pointer Events with pointer capture on the viewport, not HTML5 drag and drop, so the gesture survives leaving the card and keeps working while the camera auto-pans near the edges.

```mermaid
sequenceDiagram
    participant T as Teacher
    participant C as Canvas
    participant P as Page
    T->>C: pointerdown on handle
    C->>C: capture pointer, start preview line
    T->>C: move over target card
    C->>P: canConnect(source, target)
    P-->>C: valid or not (drop state on the card)
    T->>C: pointerup on target
    C->>P: connect {from, to, x, y}
    P->>T: quick type picker next to the drop
```

The target is found by hit-testing world coordinates (`toWorld` + `nodeAt`), never `event.target`, because the captured pointer always reports the viewport. `canConnect` asks the page's `optionsFor`, which applies the shared [prerequisite policy](../../src/app/features/roadmap/domain/prerequisite-policy.ts) to REQUIRES and the relation validator to informational types, and refuses duplicates.

The quick picker offers «Requiere», «Recomienda» and «Relacionado» with a sentence for each («B requiere A»); one click creates it. «Más opciones…» moves the pending relation to the inspector with every type. A REQUIRES choice adds the source to the target's rule draft; informational types are saved at once with `addRelation`.

Keyboard users relate by pressing two cards in a row in «Relacionar» mode.

## Code map

| Piece                              | File                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Page and inspector                 | [graph-editor-page.component.ts](../../src/app/features/roadmap/pages/graph-editor-page/graph-editor-page.component.ts)    |
| Canvas                             | [learning-map-canvas.component.ts](../../src/app/features/roadmap/ui/learning-map-canvas/learning-map-canvas.component.ts) |
| Projection of the roadmap          | [graph-editor-projection.ts](../../src/app/features/roadmap/domain/graph-editor-projection.ts)                             |
| Biome icon, accent and node glyphs | [region-theme.ts](../../src/app/features/roadmap/domain/region-theme.ts)                                                   |
| Layout, routing and camera         | [domain/map-layout](../../src/app/features/roadmap/domain/map-layout/map-layout.ts)                                        |
| Texts                              | `graphEditor.*` in `src/assets/i18n/es.json` and `en.json`                                                                 |

The canvas is presentational: inputs `units`, `relations`, `regionLinks`, `selectedId`, `selectedRelationKey`, `selectedUnitId`, `connectMode`, `canConnect`, `pendingLinks`; outputs `selectNode`, `selectRelation`, `selectUnit`, `connect`, `addNode`.

## Casos borde

| Situation                                       | Behaviour                                                      |
| ----------------------------------------------- | -------------------------------------------------------------- |
| Teacher closed the inspector and selects a node | It stays closed; the floating button reopens it                |
| Drop on the source card or empty space          | The drag is cancelled, nothing is created                      |
| Target refused by the policy                    | The card shows the invalid drop state; releasing cancels       |
| Pointer cancelled by the system                 | `onPointerCancel` ends the drag without creating anything      |
| Wheel during a drag                             | The preview keeps following the pointer through the new camera |
| Viewport narrower than 780 px                   | The inspector stacks under the map and the page scrolls        |

## Relacionado

- [learning-map-layout.md](learning-map-layout.md) — how regions, cards and arrows get their positions, and the camera math
- [learning-map-inspector.md](learning-map-inspector.md) — editing data, unlock rules and relations, drafts and saving
- [prerequisites-screen.md](prerequisites-screen.md) — the unit prerequisites workspace opened from the inspector
- [graph-editor-implementation-status.md](graph-editor-implementation-status.md) — what is done, what is pending and known test debt
- [graph-editor-requirements.md](graph-editor-requirements.md) — the original product requirements of the editor
