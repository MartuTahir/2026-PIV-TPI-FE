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
| [Improvements backlog](learning-map-improvements.md)   | Backlog of the editor: real-browser drag check, page split, dead code, i18n, drag performance, backend contract, leave guards, phase 3       |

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

Fixed while writing it: an invalid minimum XP alone no longer leaves the prerequisites screen silently; its summary reads the XP as the save does and ignores empty groups; the «Automático» stash is kept per node; the «Nueva relación» view uses the saved view's orientation. After the PR review: the rule save state is kept per node, both screens validate the rule before saving (an empty nested group or a too deep tree disables «Guardar» with the reason instead of reaching the backend), the prerequisites screen imports `OverlayFocusDirective`, and the learning map stylesheet is back under the 10 kB production budget.

Resolved after the merge of the redesign (`fix/roadmap-learning-map-findings`); each former `it.todo` is now a passing test:

| Area                 | What changed                                                                                                                                                                                                                                                            |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edge router          | Arrival lanes stay between the arrow tip and the card column and are bounded by the channel width; relations between non-neighbouring regions go around the region in between; collapsed regions, parallel relations, 8+ arrivals, hop order and bus labels are covered |
| Layout               | An empty course gives an empty content box instead of a negative one                                                                                                                                                                                                    |
| Region theme         | `regionThemeOf('')` and prototype keys fall back to the neutral theme (`Object.hasOwn`)                                                                                                                                                                                 |
| Canvas               | Leaving connect mode drops a source picked by clicks; «Ajustar» checks width and height; the auto-pan frame loop is cancelled on destroy                                                                                                                                |
| Prerequisite policy  | Each section has an «open» gate: every node waits for its section, and an owner section is checked from its gate, so a unit or zone that would wait for itself is refused as `cycle` (unit and node level)                                                              |
| Wire contract        | `nodePatchFor` compares values the way the backend reads them (blank text, STANDARD lives, types without lives); a saved leaf keeps its element type; a store edit with no change only calls back                                                                       |
| Prerequisites screen | Leaving with unsaved changes asks to discard or stay (`unsavedChangesGuard` on the route)                                                                                                                                                                               |
| i18n                 | `pt.json` has the same keys as `es.json` and `en.json`; out-of-date and still-Spanish editor strings were translated                                                                                                                                                    |
| e2e                  | Playwright specs for the learning map, relate by dragging and the prerequisites screen (`e2e/learning-map-*.spec.ts`, `e2e/prerequisites-screen.spec.ts`)                                                                                                               |

The stricter policy only adds refusals: a mandatory node of a unit can no longer require something that opens after that unit, and a course already saved with such a deadlock shows that rule as invalid (`cycle`) in the editor and the picker.

Resolved in a second pass (`fix/roadmap-learning-map-followups`):

| Area                | What changed                                                                                                                                                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirement summary | An empty group reads as nothing, so it leaves no dangling «y» / «o»; a group minimum goes inside its parentheses (`A y (B o C · 100 XP)`), so it never reads like the root minimum (`A y (B o C) · 100 XP`)                                        |
| Course editor tabs  | Under the guide, the hidden outlet panel keeps the routed tab's id and label (`routedTab`), so the learning map panel no longer claims the nodes tab                                                                                               |
| Graph editor page   | The inspector is split into presentational components under `ui/`: `node-inspector`, `requirement-popover`, `relation-inspector`, `pending-relation-inspector` and `node-connections`; the page stays the container (store, drafts, policy, focus) |

No `it.todo` is left in the roadmap specs.

- Save: `NodeWizardResult.rule` (built with `draftToRule`) goes to `RoadmapStore.addActivityAt(..., rule)`. The store saves it right after the create, in the same chain, instead of the default «requires the previous node»: a tree (groups or minimum XP) through `updateRuleTree`, a flat rule through `updateRules`, an empty rule sends nothing. The node that follows is re-chained as before. If the rule request fails, the node stays and the existing «node added without its rules» message is shown.

## Not done / gaps

1. **UI-kit graph capabilities.** The custom canvas covers these gaps for this screen (see above); the kit issues are still worth filing for other screens. `GenericCurriculumGraph` has no unit containers or collapse, no typed, labelled or parallel edges (relations between the same pair collapse into one line), no edge selection or editing, no node templates (rule summary on the card), no `nodeMoved` output and fixed 168×56 boxes. Issues for 2026-P4-FE/2026-PIV-TPI-UI-KIT still have to be filed (`npm run ui-kit:issue`). Until then the relation list is the typed alternative. The kit also checks cycles on every drawn edge, informational ones included.
2. **Visual fidelity.** The redesign was iterated with the teacher on screen; there are no automated visual checks. Saved canvas coordinates are not used, because the wire cannot tell a saved zero from a missing one.
3. **Backend contracts.** The following have not been verified: typed leaves, operand ids, deep groups, XP-only groups, conflicts and position persistence. `draftToRule` still drops an empty group even when it has XP. The rule nesting limit on the wire is unconfirmed.
4. **`xpMode: COURSE | ROADMAP`.** It does not exist anywhere in the frontend, so the panel cannot say which XP scope a threshold uses yet.
5. **Editing from the panel.** «Datos» covers only name and mandatory; type, challenge, availability and the rest stay in the course map's entity editor. The edge editor does not change a relation's type or convert it to a requirement, and edges cannot be selected on the canvas itself (kit gap). Leaving offers discard/stay only, not save.
6. **Wizard step (node only).** The node path of the creation wizard has «Prerrequisitos» right before «Revisión» (see below). The unit path (`kind → sectionForm`) has no review step and still uses its flat AND/OR checkboxes; it does not use the shared policy or groups yet.
7. **Quality gates.** `npm run verify`, `/impeccable audit` and `npm run ui:review` were not run at the user's request; `check:fast` and `tsc` pass. The two `save-feedback.service.spec.ts` failures predate this work: neither the spec nor the service changed on this branch.
