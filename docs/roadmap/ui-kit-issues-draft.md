# UI-kit issue drafts for the unified graph editor

Status: **drafts, not filed.** Nothing in this file has been posted to [2026-P4-FE/2026-PIV-TPI-UI-KIT](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues). A developer must review each draft and file it, then tag the temporary workarounds in `src/app/features/roadmap/**` with the returned `ui-kit#N` (see AGENTS.md, "When the UI kit is missing something").

Context: the teacher screen `teacher/course/:id/graph` (`pages/graph-editor-page`) consumes `GenericCurriculumGraph` from `@2026-p4-fe/ui` 0.12.0. The product requirements are in [graph-editor-requirements.md](graph-editor-requirements.md) (R05, R08 and "Screen and interaction requirements") and the full interaction contract in [graph-editor-handoff.md](graph-editor-handoff.md) ("Proposed `GenericNodeGraph` API", "Unit and relationship representation", "Canvas movement and navigation", "Target keyboard behavior and accessibility", "Nested collapsing, parallel edges, and filters", "Interrupted gestures and coordinates"). The gap list is item 1 of "Not done / gaps" in [graph-editor-implementation-status.md](graph-editor-implementation-status.md).

## What the installed kit offers today

`GenericCurriculumGraph` (`node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts`, version 0.12.0):

- `nodes: GenericCurriculumNode[]` with `{ id, label, subtitle?, x, y }`; boxes are fixed at `CURRICULUM_NODE_WIDTH = 168` by `CURRICULUM_NODE_HEIGHT = 56`; the label is cut with an ellipsis.
- `edges: GenericCurriculumEdge[]` with `{ from, to }` only: no id, type, label, line style or direction flag. Drawn edges are keyed by pair, and every edge has an arrowhead.
- `connectMode`, `caption`, `minimap`, `labels`; models `selectedId` and `zoom` (0.4–2.5).
- Outputs `connect`, `connectRejected` (`'self' | 'duplicate' | 'cycle'`) and `selectNode`.
- Built-in `wouldCreateCycle` / `findCycleNodes` over **all** edges; a connection is refused before the host can choose a relation type.
- Keyboard: one tab stop on the nodes, arrows to the nearest node, Enter/Space select or connect, Escape cancels, `+` / `-` / `0` zoom. No content projection slots, no groups, no node drag, no edge focus.

The feature currently works around these limits in `domain/graph-editor-projection.ts` (`editorGraphEdgesOf` collapses parallel relations into one directed pair, symmetric ones included) and lists every relation in words in a `GenericDisclosure` as the typed, accessible alternative.

## Shared principles for every draft

- The component stays **controlled and domain-agnostic** (handoff, "The kit's `GenericNodeGraph`"): it draws the arrays it receives and emits intents. Relation types are opaque strings; the word REQUIRES must not trigger special logic in the kit.
- All new texts go through `labels` (Spanish defaults, like the rest of the kit) so hosts can translate them.
- Every change must be backward compatible with the current `{ from, to }` edges and `{ id, label, subtitle, x, y }` nodes, or ship as a successor component (the handoff calls it `GenericNodeGraph`). The kit team decides which; the drafts below say `GenericCurriculumGraph` for brevity.
- Suggested order: issue 2 (edge identity) first, because issues 1, 5 and 6 depend on stable edge ids; issue 3 before issue 1, because variable node size affects group bounds.

## How to file a draft later

Each draft ends with a `npm run ui-kit:issue ... --dry-run` command that previews a condensed body with the same title. The script only accepts `--api`, `--a11y` and `--why`, and always writes a generic "States" section, so to file the **full** body below, copy the draft (from "Component / change" to the end of "Why") into a file and use `gh issue create --repo 2026-P4-FE/2026-PIV-TPI-UI-KIT --title "<title>" --label enhancement --body-file <file>`. Do not file without a developer's review.

---

## Issue 1 — Nested collapsible group containers

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (nested collapsible groups)`

### Component / change

`GenericCurriculumGraph`: new `groups` input that draws nested containers (units and their subsections) behind the nodes, with collapse/expand, a node count, and external edges routed to the collapsed container.

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph` (unified graph editor, «Mapa de aprendizaje» tab of the course editor). The reference scene has three units containing six nodes; units may contain subsections. The teacher collapses a unit to reduce noise on 150-node graphs while still seeing which external relations enter or leave it. See handoff "Unit and relationship representation" and "Nested collapsing, parallel edges, and filters".

### Proposed API

```ts
interface GenericGraphGroup {
  id: string;
  label: string; // heading text, also the accessible name
  parentId?: string | null; // nesting; null/absent = top level
  subtitle?: string; // optional second line, e.g. "Unidad 2"
  tone?: 'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'neutral'; // kit Tone
}

interface GenericCurriculumNode {
  // existing fields...
  groupId?: string | null; // membership; drawn inside that group
}

// GenericCurriculumGraph additions
readonly groups = input<GenericGraphGroup[]>([]);
readonly collapsedGroupIds = model<readonly string[]>([]); // two-way, like selectedId/zoom
readonly activeGroupId = model<string | null>(null); // container whose context the host shows
readonly groupToggle = output<{ id: string; collapsed: boolean }>();
readonly groupActivate = output<GenericGraphGroup>(); // heading title activated (not the toggle)
// labels: groupCount ("{n} nodos"), groupExpand, groupCollapse, groupCollapsedEdges
```

Behavioral contract:

- Group bounds are computed from the boxes of their visible descendants plus padding (and from the collapsed size when collapsed). Layers: groups 0, edges 1, nodes 2, labels 3, minimap 4.
- The count is the number of **unique descendant nodes**, including subsections, never counting groups.
- When a group is collapsed its nodes and nested groups are not drawn. Each external edge is drawn to the **nearest visible ancestor** of the hidden endpoint, keeping its own id, type, label and endpoints (issue 2). An edge whose both endpoints project to the same collapsed group is hidden, never drawn as a self-loop. Parallel external edges keep separate routes.
- Expanding restores the same nodes, edges and positions. Collapsing never changes `groupId`, never emits `nodeMoved`, and never alters edges.
- Collapse toggle and title activation are separate controls (R06: activating a section owner must not collapse it).
- Fit view and the minimap include group rectangles and labels.
- If a connection is requested against a collapsed group, the `connect` intent must say whether the group itself was chosen (`targetKind: 'group'`) or the user must expand it; the kit never silently converts a hidden node target into a group target.

### States

- Expanded (default), collapsed, hover and focus on the heading controls, active group (highlighted border plus text, not color alone), group containing the selected or focused node, empty group (no nodes: shows the heading and a count of 0), disabled toggle (read-only map can still collapse: collapsing is presentation only, so it stays enabled).

### Accessibility requirements

- The collapse control is a `button` with `aria-expanded`, `aria-controls` pointing at the group's content, and an accessible name that includes the label and count, e.g. "Unidad 1, 3 nodos, contraer".
- The title activation control is a separate button; `aria-current` or `aria-pressed` marks the active group.
- Groups are reachable with Tab (headings) and with arrow navigation; collapsing a group that contains the focused node moves focus to its heading.
- A collapsed group's description lists its external relations (count, or the relation phrases from issue 2) so screen-reader users do not lose them.
- Toggle results are announced in the existing polite live region ("Unidad 1 contraída, 3 nodos ocultos"). Reduced motion: no animated collapse.

### Why existing components do not cover it

`GenericCurriculumGraph` has no group or membership concept: nodes are a flat list and edges are drawn between node boxes only. `GenericDisclosure` and `GenericCourseOutline` collapse lists, not spatial containers on a canvas with edges re-routed to them. Building containers in the feature would mean drawing SVG over the kit's internal viewport and pan/zoom state, which the feature cannot read.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (nested collapsible groups)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph) shows units and subsections as nested containers that collapse to reduce noise on large maps while keeping external relations visible." --api "groups = input of {id, label, parentId, subtitle, tone}; node.groupId; collapsedGroupIds = model; activeGroupId = model; groupToggle = output {id, collapsed}; groupActivate = output. Count = unique descendant nodes. Collapsed: external edges end at nearest visible ancestor with their own ids; internal edges hidden, never self-loops; expanding restores everything; membership never changes." --a11y "Collapse button with aria-expanded, aria-controls and name with label and count; separate title button for activation with aria-pressed; focus moves to the heading when the focused node is hidden; collapsed group description lists external relations; announcements in the polite live region; no animated collapse under reduced motion." --why "GenericCurriculumGraph 0.12.0 has a flat node list, no groups or membership, and edges only between node boxes; GenericDisclosure and GenericCourseOutline do not draw spatial containers with re-routed edges." --dry-run
```

---

## Issue 2 — Typed, labelled, selectable edges with stable ids and parallel routes

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (typed labelled selectable edges)`

### Component / change

`GenericCurriculumGraph`: edges get a stable id, an opaque type, a visible label, a line style, a direction flag and a muted variant; edges become focusable and selectable; parallel edges between the same pair get separate routes and labels.

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph`. The closed relation catalog has five types: REQUIRES (solid, arrow at the element that imposes the requirement), RECOMMENDS (dashed, arrow), BELONGS_TO and PART_OF (dotted, arrow) and RELATED_TO (dotted, **no arrow**, symmetric). A prerequisite and an informational relation may exist between the same two nodes and must be two distinct, selectable objects. Relations hidden from students are shown to the teacher with a muted look **and** the text "(oculta)" when «Mostrar relaciones ocultas» is checked. Today `editorGraphEdgesOf` has to collapse those relations into one directed pair, and RELATED_TO is drawn with an arrow it does not have. See handoff "Unit and relationship representation" and requirements R08.

### Proposed API

```ts
type GenericGraphEdgeLine = 'solid' | 'dashed' | 'dotted';

interface GenericCurriculumEdge {
  from: string;
  to: string;
  id?: string; // stable, unique; required for parallel edges. Fallback key: `${from}->${to}`
  type?: string; // opaque to the kit, echoed back in events
  label?: string; // plain text (never HTML), drawn on the path
  line?: GenericGraphEdgeLine; // default 'solid'
  directed?: boolean; // default true; false = no arrowhead, symmetric description
  muted?: boolean; // muted appearance; must be paired with mutedLabel text
  description?: string; // full accessible phrase, e.g. "Entrega final requiere Introducción"
}

// GenericCurriculumGraph additions
readonly selectedEdgeIds = model<readonly string[]>([]); // separate from selectedId
readonly selectEdge = output<GenericCurriculumEdge>(); // click/Space on an edge or its label
readonly edgeActivate = output<GenericCurriculumEdge>(); // Enter or double-click: open the editor
// labels: edgeMuted ("(oculta)"), edgeSelected, edgeDefaultDescription ("{source} {label} {target}")
```

Behavioral contract:

- Edges are keyed by `id` in the DOM (`track`), so updates never lose focus or selection.
- N edges between the same unordered pair are fanned out as separate curves with separate labels; labels stay associated with their path, outside card bodies, with an opaque background. No aggregation by default.
- `directed: false` draws no arrowhead and is described without direction; direction of directed edges is preserved through layout, collapse (issue 1) and filters.
- When `muted` is true the label shows `labels.edgeMuted` in addition to the muted stroke, so the state does not rely on color or opacity.
- The kit applies no meaning to `type`; it only echoes it. Hiding and filtering stay in the host (it passes fewer edges).
- Duplicate `id`s are an input error: the kit logs a dev-mode warning and draws the first, rather than merging silently.

### States

- Default per line style, hover, focus (visible focus ring on the path and label), selected (thicker stroke plus a marker or label badge, not color alone), muted, muted plus selected, edge in a disabled/read-only map (focusable and selectable, `edgeActivate` still emitted so the host can show a read-only editor), pending/preview edge (dashed outline plus "pendiente" label, used while a connection is being saved).

### Accessibility requirements

- Each edge (or its label) is an element with `role="button"` (or a list item in an accessible edge list) whose accessible name is `description` or the default "{source} {label} {target}", plus "(oculta)" when muted, plus "sin dirección" when undirected.
- `aria-pressed` or `aria-selected` reflects edge selection; selection changes are announced in the polite live region.
- Edges are reachable from the keyboard (see issue 5 for the E key); they are not extra tab stops by default.
- Line style is never the only cue for type: the label is always drawn.
- WCAG 2.2 AA contrast for strokes and labels in light and dark themes, including the muted variant (non-text contrast 3:1 for the stroke).

### Why existing components do not cover it

`GenericCurriculumEdge` is `{ from, to }`; drawn edges are keyed by pair, so parallel edges overlap into one line, every edge gets an arrowhead, and there is no label, line style, muted state, focus or selection on edges. The feature cannot draw over the kit's SVG paths, and a parallel list of edges outside the canvas (the current `GenericDisclosure` workaround) is an alternative, not the requested map.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (typed labelled selectable edges)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph) draws five relation types with labels, solid, dashed or dotted lines, directed or undirected, hidden ones muted with text, and a prerequisite plus an informational relation between the same pair as two selectable edges." --api "Edge adds id (stable, unique), type (opaque), label (plain text), line solid, dashed or dotted, directed (default true), muted, description. selectedEdgeIds = model separate from selectedId; selectEdge and edgeActivate outputs; labels.edgeMuted. Parallel edges between the same pair are fanned out with separate routes and labels; track by id." --a11y "Edge accessible name = description or source label target, plus hidden and undirected text; aria-pressed for selection; announcements in the polite live region; label always drawn so type does not rely on line style or color; 3:1 stroke contrast including muted." --why "GenericCurriculumEdge in 0.12.0 is only from and to, keyed by pair: parallel edges collapse into one line, every edge has an arrow, and edges have no label, style, muted state, focus or selection." --dry-run
```

---

## Issue 3 — Node templates (content projection) and variable node size

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (node templates and variable size)`

### Component / change

`GenericCurriculumGraph`: an `ng-template[genericGraphNode]` slot for the node body, following the kit's existing `genericTableCell` / `genericDataValue` pattern, plus per-node size so cards can grow to fit their content.

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph`. A node card must show its name, its type (challenge, content, exam, etc.), an "Opcional" flag and the rule summary ("A y (B o C) · ≥ 200 XP"). The handoff fixture shows E «Entrega final» with that summary on the card; changing OR to AND must update the card while the arrows stay. Today only `label` and one `subtitle` line fit in a fixed 168×56 box. See handoff "Screen and behavior of the visual reference" and "Duplicates, long text, and compatibility".

### Proposed API

```ts
interface GenericGraphNodeContext {
  $implicit: GenericCurriculumNode;
  selected: boolean;
  focused: boolean;
  active: boolean;
  connecting: boolean; // chosen as connection source
  disabled: boolean;
}

/** <ng-template genericGraphNode let-node let-selected="selected">...</ng-template> */
declare class GenericGraphNodeTemplate {
  readonly template: TemplateRef<GenericGraphNodeContext>;
}

interface GenericCurriculumNode {
  // existing fields...
  width?: number; // graph units; default CURRICULUM_NODE_WIDTH
  height?: number; // graph units; default CURRICULUM_NODE_HEIGHT
  variant?: string; // opaque styling hook, e.g. 'optional'
  disabled?: boolean; // restricted actions do not run; still visible and focusable
  disabledReason?: string; // accessible description
}

readonly nodeSize = input<'sm' | 'md' | 'lg' | 'auto'>('md'); // 'auto' measures projected content
```

Behavioral contract:

- The kit keeps ownership of the card frame (border, focus ring, selected and connecting states, ports); the template only renders the body, using kit components such as `GenericBadge` inside.
- With `nodeSize="auto"` the kit measures the rendered body (e.g. `ResizeObserver`) and recomputes edge clipping, ports, group bounds (issue 1), fit view and the minimap when the size changes; routes never go stale.
- Long names wrap or are truncated visibly while the accessible name keeps the full text.
- Without a template the current label/subtitle rendering is unchanged.
- `disabled` never hides the node or removes it from focus order; the host decides which actions it blocks (focus, selection, drag and connect can be separate, per handoff "Disabled state, focus, and accessibility").

### States

- Default, hover, focus, selected, active (context in the host panel), connecting source, disabled (with reason), multi-selected (if `selectedNodeIds` is added), long content (wrapped), loading placeholder for the body (template may render `GenericSkeleton`).

### Accessibility requirements

- The node keeps one accessible name (the `label`) and `aria-describedby` that includes the kit's description (requires, unlocks, cycle) plus an optional host `description` text; projected content must not create nested interactive elements inside the focusable node (document it, and warn in dev mode if a focusable element is projected).
- `aria-disabled="true"` and `disabledReason` in the description for disabled nodes.
- Selected and active states have a non-color cue (border style or icon) in the frame, not left to each template.
- At 200% zoom the card content reflows inside the card instead of overflowing it.

### Why existing components do not cover it

`GenericCurriculumGraph` declares no content projection (`ngContentSelectors` is `never`) and draws only `label` and `subtitle` in a box fixed by `CURRICULUM_NODE_WIDTH`/`CURRICULUM_NODE_HEIGHT`. Composing a `GenericCard` on top of the canvas would not follow pan, zoom or edge clipping.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (node templates and variable size)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph) shows on each card the node name, type, an optional flag and the rule summary, which does not fit the fixed label and subtitle box." --api "ng-template genericGraphNode with context node, selected, focused, active, connecting, disabled (same pattern as genericTableCell). Node adds width, height, variant, disabled, disabledReason. nodeSize input sm, md, lg or auto; auto measures the body and recomputes edge clipping, ports, group bounds, fit view and minimap. Kit keeps the frame, focus ring and states." --a11y "Node keeps its label as accessible name and aria-describedby with kit and host descriptions; no nested interactive elements in projected content; aria-disabled with reason; non-color cue for selected and active in the frame; content reflows at 200% zoom." --why "GenericCurriculumGraph 0.12.0 has no content projection and fixed 168x56 boxes with only label and subtitle; an overlaid GenericCard would not follow pan, zoom or edge clipping." --dry-run
```

---

## Issue 4 — Node drag with a single `nodeMoved` output

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (node drag with nodeMoved output)`

### Component / change

`GenericCurriculumGraph`: let the user drag a node card to a new position, previewing it during the gesture and emitting one `nodeMoved` event at the end of the gesture, in world (graph) coordinates. Dragging never changes membership.

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph`. The teacher arranges cards; the host persists the coordinates through the confirmed mechanism and shows the server result. Requirement R05: dragging changes coordinates only; crossing a unit's boundary does not reparent the node; changing unit is a separate explicit command. See handoff "Canvas movement and navigation" and "Interrupted gestures and coordinates".

### Proposed API

```ts
interface GenericGraphNodeMove {
  id: string;
  x: number; // world coordinates of the node centre (same space as GenericCurriculumNode.x/y)
  y: number;
  from: { x: number; y: number }; // confirmed position before the gesture
}

readonly draggable = input(false, { transform: booleanAttribute }); // off by default
readonly dragThreshold = input(5); // px of pointer travel before a press becomes a drag
readonly nodeMoved = output<GenericGraphNodeMove>();
// labels: moved ("{name} movido. Las relaciones se conservan."), moveCancelled
```

Behavioral contract:

- Below `dragThreshold` screen pixels the press is a click (select/activate), never a move.
- During the gesture the kit draws a preview position and re-routes the node's edges; it does not emit per frame.
- On release it emits **exactly one** `nodeMoved`, with screen delta converted to world units (subtract pan, divide by zoom), rounded to integers; `x = 0` and `y = 0` are valid.
- `pointercancel`, Escape, loss of pointer capture or a zoom change during the gesture restores the starting position and emits nothing. Pan and zoom never emit `nodeMoved`. Zoom is frozen during the drag (or the drag is cancelled).
- The component stays controlled: `x`/`y` in `nodes` remain the source of truth. After release the kit keeps the released position as a provisional preview until the host passes new `nodes`; the kit team documents how long that preview lasts if the host never answers. A failed save is handled by the host passing the confirmed position back.
- Dropping inside another group's rectangle (issue 1) changes nothing about `groupId`; no event implies reparenting.
- A node with `disabled` or a host predicate `canDrag(node)` returning false is not draggable.

### States

- Idle, pressed (below threshold), dragging (lifted card, preview position), cancelled (snaps back), released (awaiting host update), not draggable (cursor and no lift), keyboard move mode (see accessibility).

### Accessibility requirements

- Dragging is never the only way: a keyboard alternative moves the focused node, e.g. `M` enters move mode, arrows move it by a grid step (Shift for a larger step), Enter confirms and emits the same single `nodeMoved`, Escape restores. Alternatively the kit documents that hosts must provide position inputs; the keyboard mode is preferred (WCAG 2.5.7 Dragging Movements).
- Start, confirm and cancel are announced in the polite live region, never per frame.
- Focus stays on the moved node; reduced motion disables the snap-back animation.

### Why existing components do not cover it

`GenericCurriculumGraph` treats a pointer drag on the background as pan and offers no node drag, no threshold and no position output; `x`/`y` are input only. The host cannot implement node dragging without access to the kit's internal pan and zoom.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (node drag with nodeMoved output)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph) lets the teacher drag cards and persists coordinates; dragging must never change unit membership (requirement R05)." --api "draggable input (default false), dragThreshold input (default 5 px), nodeMoved = output {id, x, y, from} emitted once at gesture end in world coordinates (subtract pan, divide by zoom, rounded, zero valid). Preview during drag without events; pointercancel, Escape, lost capture or zoom change restore and emit nothing; pan and zoom never emit; dropping in another group never reparents." --a11y "Keyboard alternative (M enters move mode, arrows move, Enter confirms with the same single nodeMoved, Escape restores) for WCAG 2.5.7; start, confirm and cancel announced once in the polite live region; focus stays on the node; no snap-back animation under reduced motion." --why "GenericCurriculumGraph 0.12.0 uses pointer drag only for panning, has no node drag, no click threshold and no position output." --dry-run
```

---

## Issue 5 — Edge keyboard focus, removal request, and connect by port drag or keyboard

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (edge keyboard and port connect)`

### Component / change

`GenericCurriculumGraph`: keyboard access to edges (E cycles through the focused node's edges, Delete requests removal of the focused edge), a dedicated keyboard connection mode, and connection by dragging from a node port. All of them emit intents only. Depends on issue 2 (edge ids).

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph`. The teacher must reach every relation from the keyboard to open its editor or remove it, and create relations by pointer drag or by keyboard. The host chooses the relation type in a bar under the toolbar and the server confirms; Cancel or Escape discards the whole intent and returns focus to the source. See handoff "Relationship creation and editing", "Target keyboard behavior and accessibility" and "Connection and edge editing state machine".

### Proposed API

```ts
interface GenericGraphConnectRequest {
  source: string;
  target: string;
  targetKind: 'node' | 'group'; // see issue 1
  relationType: string | null; // null until the host chooses
  via: 'click' | 'keyboard' | 'port-drag';
}

readonly editable = input(false, { transform: booleanAttribute }); // gates edgeRemove and connect intents only
readonly focusedItem = model<{ kind: 'node' | 'edge' | 'group'; id: string } | null>(null);
readonly edgeCreate = output<GenericGraphConnectRequest>(); // replaces/extends `connect`
readonly edgeRemove = output<GenericCurriculumEdge>(); // exact edge (by id), never by pair
readonly connectCancel = output<{ source: string | null }>();
// labels: edgeFocused, edgeRemoveRequested, connectSource, connectTarget, portLabel
```

Keyboard map (inside the graph, never intercepted in inputs or selects):

| Key                   | Effect                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| Arrows                | Move focus to the spatially closest node (or group heading) in that direction                             |
| Space                 | Select the focused node or edge                                                                           |
| Enter                 | Activate (node: `selectNode`/activate; edge: `edgeActivate`; in connect mode: confirm target)             |
| E / Shift+E           | Cycle forward/backward through **all** edges of the focused node (incoming and outgoing), in stable order |
| Escape (on an edge)   | Return focus to the node the cycle started from                                                           |
| Delete / Backspace    | On a focused edge with `editable`: emit `edgeRemove`; the kit does not remove it                          |
| C                     | Start a connection with the focused node as source; arrows pick the target; Enter emits `edgeCreate`      |
| Escape (connect mode) | Cancel, emit `connectCancel`, return focus to the source or the control that started it                   |
| `+` / `-` / `0`       | Zoom (existing behavior)                                                                                  |

Behavioral contract:

- Port drag: each node shows connection ports when `editable` and in connect mode (or on focus/hover); dragging from a port draws a provisional line, releasing over a node emits one `edgeCreate` with `via: 'port-drag'`; releasing elsewhere or `pointercancel` cancels.
- The kit never adds an edge on `edgeCreate` nor removes one on `edgeRemove`; the host updates `edges`. If the host's validation rejects the request (issue 6), the kit shows and announces the reason.
- After the host removes an edge, focus moves to the next edge of the same node, or back to the node if none remain.
- `editable = false` keeps focus, reading, zoom, selection and `edgeActivate` (read-only editor) working.

### States

- Node focus, edge focus (ring on path and label), connect mode idle, source chosen (marked "origen" in text), target candidate under focus, rejected candidate (with reason text), provisional port line, removal requested (edge shows a pending state until the host updates), read-only.

### Accessibility requirements

- One tab stop for the canvas with roving focus over nodes, group headings and edges (`aria-activedescendant` or roving `tabindex`), no keyboard trap; Tab leaves the map.
- A focused edge announces source, label or type, target and hidden status ("Entrega final requiere Introducción, oculta"); its position in the cycle ("2 de 4") is announced.
- Connect mode announces the source, each target candidate and the outcome; rejections use visible text and the alert region, without repeated announcements per drag frame.
- Ports have an accessible name (`labels.portLabel`, e.g. "Conectar desde {name}") but are not extra tab stops; the C key is the keyboard path (WCAG 2.5.7).
- The keyboard map is documented in the component and exposed through `aria-keyshortcuts` where applicable.

### Why existing components do not cover it

In 0.12.0 only nodes are focusable; edges have no focus, no selection, no removal intent, and E/Delete do nothing. Connect mode works only by choosing two nodes with click or Enter; there are no ports, no drag-to-connect, no cancel output and no type in the intent. The `connect` output is emitted only after the kit's own duplicate/cycle checks, so the host cannot choose the type first.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (edge keyboard and port connect)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph) must reach every relation by keyboard to edit or remove it, and create relations by port drag or keyboard; the host picks the type and the server confirms." --api "editable input; focusedItem = model {kind node, edge or group; id}; edgeCreate = output {source, target, targetKind, relationType or null, via click, keyboard or port-drag}; edgeRemove = output with the exact edge by id; connectCancel output. Keys: E and Shift+E cycle all edges of the focused node, Delete requests removal, C starts connect, arrows pick target, Enter confirms, Escape cancels and returns focus. Intents only: the kit never adds or removes edges." --a11y "Single tab stop with roving focus over nodes, group headings and edges, no trap; focused edge announces source, label, target, hidden status and position in the cycle; connect source, target and rejection announced once; ports named but not tab stops; keys not intercepted inside inputs; aria-keyshortcuts." --why "In GenericCurriculumGraph 0.12.0 only nodes are focusable, edges cannot be focused, selected or removed, there are no ports or drag-to-connect, and connect is emitted only after built-in checks without a relation type." --dry-run
```

---

## Issue 6 — Configurable cycle detection and typed connection validation

**Title:** `feat(ui): add variant/input to GenericCurriculumGraph (configurable cycle detection)`

### Component / change

`GenericCurriculumGraph`: cycle detection, cycle highlighting and connection rejection must be configurable per edge type, so informational edges do not count, and the host must be able to replace the built-in check with a typed validator that returns a code and a message.

### Use case

Feature `roadmap`, screen `teacher/course/:id/graph`. Only prerequisite relations block; informational relations (RECOMMENDS, RELATED_TO, BELONGS_TO, PART_OF) may form cycles freely. Handoff example: F → E must be rejected as a prerequisite because E → F exists, but an informational F–E relation is valid; D being optional does not prevent a D–C RELATED_TO. Today the kit runs `wouldCreateCycle`/`findCycleNodes` over every drawn edge, so it marks informational cycles as "en ciclo" and refuses the connection (`'cycle'` or `'duplicate'`) before the host can choose the relation type. See handoff "Connection validation with type and reason" and "Cycles and mixed relations", and requirements R02.

### Proposed API

```ts
interface GenericCurriculumEdge {
  // existing and issue 2 fields...
  countsForCycles?: boolean; // default true; false excludes the edge from detection and highlighting
}

type GenericGraphConnectVerdict = { allowed: true } | { allowed: false; code: string; message: string };

interface GenericGraphConnectCheck {
  source: string;
  target: string;
  relationType: string | null;
  phase: 'PREVIEW' | 'CONFIRM';
}

readonly cycleDetection = input<'all' | 'flagged' | 'off'>('all'); // 'flagged' = only countsForCycles !== false
readonly canConnect = input<((check: GenericGraphConnectCheck) => GenericGraphConnectVerdict) | null>(null);
// connectRejected payload gains: code: string; message: string (reason stays for 'self' | 'duplicate' | 'cycle')
```

Behavioral contract:

- With `canConnect` set, the kit does **not** apply its own duplicate or cycle rules; it calls the host validator with `phase: 'PREVIEW'` while the user picks a target (to show the disallowed state on candidates) and the host validates again on `CONFIRM`. The kit contains no domain code tables.
- Without `canConnect`, the current behavior stays, but the built-in check honors `cycleDetection` and `countsForCycles`, and "duplicate" compares `id`/`type`, not just the pair, so parallel typed edges (issue 2) are not refused.
- `findCycleNodes` highlighting and the `inCycle` description use the same filtered edge set.
- The exported helpers `wouldCreateCycle`, `connectionProblem` and `findCycleNodes` accept an optional edge predicate so hosts can reuse them consistently.

### States

- Candidate allowed, candidate disallowed (with message, still focusable), node in a cycle (only counted edges), no cycle highlighting (`off`), validator pending is not supported (synchronous only; document it).

### Accessibility requirements

- A disallowed candidate keeps focus, shows the reason as text and exposes `aria-disabled="true"` plus the message in its description; Enter or click does not create the intent.
- The rejection `message` is announced in the alert region once per attempt, not per pointer move.
- "En ciclo" is conveyed as text in the node description and a non-color visual cue, only for counted edges.

### Why existing components do not cover it

`GenericCurriculumGraph` hard-codes `connectionProblem` (`'self' | 'duplicate' | 'cycle'`) over all edges, runs it before emitting `connect`, and has no way to know a relation type or to exclude an edge; `findCycleNodes` likewise flags informational cycles. A boolean predicate would not explain the rejection or distinguish types, so the host cannot reuse one validator for drag-connect, picker and save as R02 requires.

### Dry-run command

```bash
npm run ui-kit:issue -- --type variant --name "GenericCurriculumGraph (configurable cycle detection)" --feature roadmap --use-case "Unified teacher graph editor (teacher/course/:id/graph): only prerequisite edges block, informational relations may form cycles; F to E is a cycle as a prerequisite but a valid informational relation." --api "Edge adds countsForCycles (default true). cycleDetection input all, flagged or off; canConnect input (check with source, target, relationType or null, phase PREVIEW or CONFIRM) returning allowed or a code and message; when set the kit skips its own duplicate and cycle rules. connectRejected gains code and message. Duplicate compares id and type, not just the pair. Cycle helpers accept an edge predicate; highlighting uses the same filtered set." --a11y "Disallowed candidates stay focusable with aria-disabled and the message in their description and cannot be activated; message announced once in the alert region; in-cycle state as text plus non-color cue, only for counted edges." --why "GenericCurriculumGraph 0.12.0 hard-codes self, duplicate and cycle checks over every edge before emitting connect, flags informational cycles and cannot receive a relation type or a reason." --dry-run
```
