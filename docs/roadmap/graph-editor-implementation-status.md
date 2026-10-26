# Unified graph editor — implementation handoff

Branch: `feature/roadmap-unified-editor`. The intended product is specified in [graph-editor-requirements.md](graph-editor-requirements.md) and [graph-editor-handoff.md](graph-editor-handoff.md). The branch now has the shared domain policy wired into the existing editors and a first version of the teacher graph screen. It is not the finished product: see the gaps below.

## Current state (October 2026)

The screens described further down were redesigned after a visual review. The sections below this one keep the history of the first version; where they disagree, these pages win:

| Page                                                   | What it covers                                                                                                                               |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [learning-map-editor.md](learning-map-editor.md)       | The «Mapa de aprendizaje» screen: custom canvas with regions, compact cards, typed and selectable arrows, camera, minimap and drag to relate |
| [learning-map-layout.md](learning-map-layout.md)       | The layout pipeline behind the canvas: dagre per region, region packing, orthogonal edge routing, camera math                                |
| [learning-map-inspector.md](learning-map-inspector.md) | The compact inspector: node data, unlock rule, add requirement popover, relation view with undo, drafts                                      |
| [prerequisites-screen.md](prerequisites-screen.md)     | The prerequisites screen rebuilt as a unit selector with inferred access settings and a modal to combine conditions                          |

Main changes against the first version:

- `GenericCurriculumGraph` is no longer used by this screen; `ui/learning-map-canvas` draws regions, cards and arrows over `domain/map-layout` (`MapLayoutEngine`, `DagreLayoutEngine`, `packRegions`, `routeEdges`, `MapCamera`). Arrows can be selected on the canvas.
- The pending connection bar became a quick type picker next to the drop; «Más opciones…» moves it to the inspector.
- The inspector replaced the group editor and the inline candidate canvas with a stepwise unlock tab and a searchable popover.
- The requirements picker no longer uses `RequirementsCanvasComponent` or the batch apply modes.

Pending after the redesign:

1. Relate by dragging passes its jsdom specs (`learning-map-canvas.drag.spec.ts`) but still needs a check in a real browser.
2. «Vista previa» (the student's perspective for teachers), search on the map and manual card dragging are not built.

### Test battery and open findings

The specs of the first version were rewritten for the new screens, and a battery was added per part: layout (`map-layout`, `map-camera`, `region-packing`, `edge-router`, `region-theme`), canvas (component, drag, camera), inspector (`graph-editor-page.inspector.spec.ts`), prerequisites screen (`requirements-picker-page.flows.spec.ts`) and the backend wire contract (`rule-wire.contract.spec.ts`, `http-roadmap.contract.spec.ts`). Each test carries the rule it protects, its source and a Given / When / Then.

Fixed while writing it: an invalid minimum XP alone no longer leaves the prerequisites screen silently; its summary reads the XP as the save does and ignores empty groups; the «Automático» stash is kept per node; the «Nueva relación» view uses the saved view's orientation.

Still open, each pinned by an `it.todo` next to the code it concerns:

| Area                | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edge router         | The arrival lane offset can put the track behind the arrow tip or inside the card column from the 3rd arrival; lane offsets are unbounded against 22–30 px channels; relations between non-neighbouring regions cross the region in between; arrows into a collapsed region end below it; parallel relations between two regions share lanes; 8+ arrivals stack arrowheads; hops depend on routing order; bus members do not share one label point |
| Layout              | An empty course gives a negative content box                                                                                                                                                                                                                                                                                                                                                                                                       |
| Region theme        | `regionThemeOf('')` and prototype keys do not fall back to the neutral theme                                                                                                                                                                                                                                                                                                                                                                       |
| Canvas              | A source picked by clicks survives leaving connect mode; «Ajustar» on a zero-height viewport zooms to 35%; the auto-pan frame loop is not cancelled on destroy                                                                                                                                                                                                                                                                                     |
| Inspector           | `saveState` / `saveError` are shared by every node, so another node's failed save shows in the open node's footer                                                                                                                                                                                                                                                                                                                                  |
| Prerequisite policy | A unit can require a unit that waits for the owner's own unit (deadlock through containment); the node-level equivalent passes too                                                                                                                                                                                                                                                                                                                 |
| Wire contract       | `draftToRule` drops only empty groups directly under the root: two nested empty groups («Crear grupo» twice) are sent and the backend answers 400, since no screen calls `validateRule` before saving; the graph editor and the prerequisites screen re-send a deeper saved tree as read (audit rows 4 and 5 say otherwise); a cleared relation label travels as `""`                                                                              |

## Implemented in this branch

### Shared domain policy

- `domain/prerequisite-policy.ts` validates typed node/section identities for missing, self, optional, boundary, containment and cycle cases. Display order never affects eligibility; mandatory content stays eligible under DEC-023. `describePrerequisiteRejection` turns the reasons into translated text (`prerequisitePolicy.reason.*`).
- `domain/unlock-rules.ts` (node and unit rule candidates, used by the wizard and the section embed) uses that policy.
- `domain/requirement-picker.ts`: `requirementCanvasOf` offers every unit and node of the course with policy reasons; `draftFromRule` keeps refused or unknown saved leaves in the draft (`invalid`) instead of dropping them; `invalidDraftLeafIds` is the save-boundary check; `applyCandidateBatch` applies a batch all or nothing to the active group or as a new AND/OR group; `addEmptyDraftGroup` creates an empty subgroup. Removing a leaf only prunes groups that removal emptied. The summary shows only a positive minimum XP; an explicit `0` is still kept in the rule.
- `domain/semantic-move.ts`: preflight of an explicit unit change. It compares every saved dependency before and after the move and reports only the new violations. With today's untyped wire leaves, a node move cannot create a containment or cycle violation, so it currently always passes; it becomes meaningful once typed mixed leaves exist.
- `domain/graph-editor-projection.ts`: nodes with a deterministic one-row-per-unit layout, `requires` relations derived from saved rules, informational relations with their own identity, the presentation filter, and the pairs the kit graph can draw.

### Existing screens

- Requirements picker (`teacher/course/:id/requirements`): cross-unit candidates with the reason for each refusal; canvas clicks fill a candidate batch, kept apart from the draft; an active group with three apply modes; invalid saved prerequisites marked, removable and blocking the save.
- Course map: REQUIRES connections pass the shared policy and announce the reason. Dropping a node on a sibling swaps display order only (`RoadmapStore.swapSiblingOrder`; `swapRuleChoices` was removed). Dropping it in another unit runs the move preflight first.
- `roadmap.store.ts` keeps rules and connections on a reorder (previous increment).

### Unified graph screen (first version)

`pages/graph-editor-page` at `teacher/course/:id/graph`, opened from a new «Mapa de aprendizaje» tab of the course editor.

- Toolbar: Seleccionar/Relacionar (`GenericSegmented`), Ver filter (`GenericSelect`) and «Mostrar relaciones ocultas» (`GenericCheckbox`). These are presentation state only.
- Graph: `GenericCurriculumGraph` with the course nodes and the filtered relations, including selection, keyboard navigation, pan, zoom and minimap. Every relation is also listed in words in a `GenericDisclosure` («Entrega final requiere Introducción»; symmetric relations without a direction; «(oculta)» for hidden ones).
- Pending connection bar: shows the source → target pair, a type selector, «Agregar relación» and «Cancelar». A REQUIRES connection is checked against the policy and added to the target's draft; the teacher confirms it with «Guardar regla». An informational relation is saved with `addRelation`. A refusal keeps the bar open with its reason.
- Panel: the «Datos» tab edits Nombre (trimmed, 3–80 characters, inline error) and «Obligatorio para completar la unidad», saved with «Guardar datos» through `RoadmapStore.editActivity` (the entity editor's full PUT, built by `editedNodeWith` so every other field is sent as saved; `editActivity` gained an optional `onError`). The checkbox is disabled for types whose mandatory flag the entity editor does not change either. The form is disabled while saving; a failure keeps the typed values and shows a danger callout; success is announced. Eligibility follows from the store reload. The «Regla de desbloqueo» tab shows the root group and its subgroups, each with an active-group button, AND/OR, minimum XP and removable leaves. It also has «+ Requisito» (the candidate picker inside the panel, with a unit filter and batch apply), «+ Subgrupo», «Se desbloquea con», the save state, «Descartar cambios», «Guardar regla», and a link to the unit's own rule.
- Edge editor: each row of the relation list is a button with `aria-pressed`; selecting one opens the editor in the panel. An informational relation edits «Etiqueta» (blank falls back to the type) and «Visible para el alumno» with `updateRelation`, and «Quitar relación» removes that relation by id with `removeRelation` behind a destructive `GenericConfirmModal`. A REQUIRES relation explains that it belongs to the target's rule and offers «Editar regla completa» and «Quitar del borrador», which only removes the leaf from the target's draft and opens that rule for «Guardar regla». Selecting a node closes the editor; Escape closes it and returns focus to its row.
- Leaving: the `graph` route uses the shared `unsavedChangesGuard` (`core/guards`). With rule drafts, a destructive `GenericConfirmModal` offers «Descartar y salir» or «Seguir editando». A third «Guardar y salir» choice is not offered: `GenericConfirmModal` has two actions and each owner's rule is saved and confirmed on its own. Unsaved «Datos» edits are not guarded.
- Drafts are kept per owner, so changing the selection never discards one. Only the service's confirmation clears a draft; a failure keeps it.
- Specs reproduce the six-node fixture of the handoff, including the initial E rule summary, OR → AND without losing arrows, D refused as optional, F refused as a cycle, F → E rejected in the bar, A → F drafted and saved only on «Guardar regla», failure recovery and filters.

### Creation wizard «Prerrequisitos» step

- `ui/node-creation-wizard`: the node path is `kind → section → type → detail → prerequisites → review`. The new node has no id yet, so the wizard places a stand-in (`NEW_NODE_ID`) at the chosen position of its unit and builds the canvas with `requirementCanvasOf` (same policy, same reasons, `connections` input for the cycle check).
- `ui/prerequisites-step` (`app-prerequisites-step`): presentational step over `RequirementsCanvasComponent` with the candidate batch (`applyCandidateBatch`: active group, AND group, OR group), «+ Subgrupo» (`addEmptyDraftGroup`), per-group AND/OR and minimum XP, removable leaves and «Se desbloquea con» (`requirementSummary`). Changes are announced in a polite live region.
- The step starts from the node before the new one (the unit-order default) when the policy allows it; the teacher can change or remove it. An invalid minimum XP or a refused leaf blocks «Siguiente: revisión» and «Crear nodo» with the reason in words. The review shows «Se desbloquea con».
- Save: `NodeWizardResult.rule` (built with `draftToRule`) goes to `RoadmapStore.addActivityAt(..., rule)`. The store saves it right after the create, in the same chain, instead of the default «requires the previous node»: a tree (groups or minimum XP) through `updateRuleTree`, a flat rule through `updateRules`, an empty rule sends nothing. The node that follows is re-chained as before. If the rule request fails, the node stays and the existing «node added without its rules» message is shown.

## Not done / gaps

1. **UI-kit graph capabilities.** The custom canvas covers these gaps for this screen (see above); the kit issues are still worth filing for other screens. `GenericCurriculumGraph` has no unit containers or collapse, no typed, labelled or parallel edges (relations between the same pair collapse into one line), no edge selection or editing, no node templates (rule summary on the card), no `nodeMoved` output and fixed 168×56 boxes. Issues for 2026-P4-FE/2026-PIV-TPI-UI-KIT still have to be filed (`npm run ui-kit:issue`). Until then the relation list is the typed alternative. The kit also checks cycles on every drawn edge, informational ones included.
2. **Visual fidelity.** The redesign was iterated with the teacher on screen; there are no automated visual checks. Saved canvas coordinates are not used, because the wire cannot tell a saved zero from a missing one.
3. **Backend contracts.** The following have not been verified: typed leaves, operand ids, deep groups, XP-only groups, conflicts and position persistence. `draftToRule` still drops an empty group even when it has XP. The rule nesting limit on the wire is unconfirmed.
4. **`xpMode: COURSE | ROADMAP`.** It does not exist anywhere in the frontend, so the panel cannot say which XP scope a threshold uses yet.
5. **Editing from the panel.** «Datos» covers only name and mandatory; type, challenge, availability and the rest stay in the course map's entity editor. The edge editor does not change a relation's type or convert it to a requirement, and edges cannot be selected on the canvas itself (kit gap). Leaving offers discard/stay only, not save.
6. **Wizard step (node only).** The node path of the creation wizard has «Prerrequisitos» right before «Revisión» (see below). The unit path (`kind → sectionForm`) has no review step and still uses its flat AND/OR checkboxes; it does not use the shared policy or groups yet.
7. **Quality gates.** `npm run verify`, `/impeccable audit` and `npm run ui:review` were not run at the user's request; `check:fast` and `tsc` pass. The two `save-feedback.service.spec.ts` failures predate this work: neither the spec nor the service changed on this branch.
