# Learning map improvements backlog

This page is the backlog of the teacher's learning map editor (`teacher/course/:id/graph`) and the screens around it: the [inspector](learning-map-inspector.md), the [prerequisites screen](prerequisites-screen.md) and the creation wizard. It lists what is still worth doing after the redesign, in a form a developer can pick up: for each item the context, why it matters, the files involved, a concrete approach, acceptance criteria, a rough size and its dependencies. It was written from the docs and the code as they stood on October 26, 2026 (`fix/roadmap-learning-map-findings`, on top of `develop` with PR #1602 merged). Nothing in it has been implemented by writing it.

Paths are relative to `src/app/features/roadmap/` unless stated otherwise. Sizes: **S** up to a day, **M** a few days, **L** a week or more, or several PRs. Priorities: **P1** next (red tests, silent data loss, or work already in flight), **P2** soon (quality, accessibility, performance, consistency), **P3** later or blocked on the backend or the UI kit.

> At the time of writing, uncommitted changes on `fix/roadmap-learning-map-findings` address the «Layout», «Region theme», «Canvas» and «Prerequisite policy» rows of the open findings in [graph-editor-implementation-status.md](graph-editor-implementation-status.md), and teach `readRule` to keep typed leaves; work on the edge router row (item 20), the page split (item 2) and a Playwright spec (item 1) is also under way. Items describe the code as it was read and say so where it was moving.

## Índice

- [Summary](#summary)
- [Dependencies](#dependencies)
- [1. Real-browser check of drag to relate](#1-real-browser-check-of-drag-to-relate)
- [2. Split the graph editor page](#2-split-the-graph-editor-page)
- [3. Remove dead code](#3-remove-dead-code)
- [4. Clean stale translation keys](#4-clean-stale-translation-keys)
- [5. Compute drop feedback once per drag source](#5-compute-drop-feedback-once-per-drag-source)
- [6. Verify the open backend contract items](#6-verify-the-open-backend-contract-items)
- [7. Undo restores only the removed leaf](#7-undo-restores-only-the-removed-leaf)
- [8. Keep and guard unsaved Datos changes](#8-keep-and-guard-unsaved-datos-changes)
- [9. Edit a subgroup's minimum XP on the prerequisites screen](#9-edit-a-subgroups-minimum-xp-on-the-prerequisites-screen)
- [10. Move the wizard's unit path to the shared policy and groups](#10-move-the-wizards-unit-path-to-the-shared-policy-and-groups)
- [11. Persist manual card positions](#11-persist-manual-card-positions)
- [12. Vista previa, search and manual card dragging](#12-vista-previa-search-and-manual-card-dragging)
- [13. File the UI-kit issues and tag the workarounds](#13-file-the-ui-kit-issues-and-tag-the-workarounds)
- [14. Fix the failing route specs](#14-fix-the-failing-route-specs)
- [15. Complete the Portuguese dictionary](#15-complete-the-portuguese-dictionary)
- [16. Guard the prerequisites screen when leaving](#16-guard-the-prerequisites-screen-when-leaving)
- [17. Move focus somewhere real after closing a view](#17-move-focus-somewhere-real-after-closing-a-view)
- [18. Stop re-routing every arrow on zoom](#18-stop-re-routing-every-arrow-on-zoom)
- [19. Keep the roadmap and the unit on the editor's links](#19-keep-the-roadmap-and-the-unit-on-the-editors-links)
- [20. Close the edge router findings](#20-close-the-edge-router-findings)
- [21. Say which XP a minimum counts](#21-say-which-xp-a-minimum-counts)
- [22. Read the roadmap once per Datos save](#22-read-the-roadmap-once-per-datos-save)
- [Relacionado](#relacionado)

## Summary

Items 1 to 14 were requested; items 15 to 22 were found while reading the code for this page.

| #   | Item                                                     | Source    | Size | Priority | Depends on       |
| --- | -------------------------------------------------------- | --------- | ---- | -------- | ---------------- |
| 1   | Real-browser check of drag to relate                     | Requested | M    | P1       | —                |
| 2   | Split the graph editor page                              | Requested | L    | P1       | —                |
| 3   | Remove dead code                                         | Requested | S    | P1       | 2 (same files)   |
| 4   | Clean stale translation keys                             | Requested | S    | P2       | 3, 10            |
| 5   | Compute drop feedback once per drag source               | Requested | M    | P2       | 2                |
| 6   | Verify the open backend contract items                   | Requested | M    | P1       | Backend team     |
| 7   | Undo restores only the removed leaf                      | Requested | S    | P2       | 2                |
| 8   | Keep and guard unsaved Datos changes                     | Requested | M    | P1       | 2                |
| 9   | Edit a subgroup's minimum XP on the prerequisites screen | Requested | S    | P3       | 6                |
| 10  | Move the wizard's unit path to the shared policy         | Requested | M    | P2       | 6                |
| 11  | Persist manual card positions                            | Requested | M    | P3       | 6                |
| 12  | Vista previa, search and manual card dragging            | Requested | L    | P3       | 11, 13           |
| 13  | File the UI-kit issues and tag the workarounds           | Requested | S    | P2       | Developer review |
| 14  | Fix the failing route specs                              | Requested | S    | P1       | —                |
| 15  | Complete the Portuguese dictionary                       | Found     | M    | P1       | 4                |
| 16  | Guard the prerequisites screen when leaving              | Found     | S    | P1       | —                |
| 17  | Move focus somewhere real after closing a view           | Found     | S    | P2       | 2, 13            |
| 18  | Stop re-routing every arrow on zoom                      | Found     | S    | P2       | —                |
| 19  | Keep the roadmap and the unit on the editor's links      | Found     | S    | P2       | —                |
| 20  | Close the edge router findings                           | Found     | L    | P3       | 18               |
| 21  | Say which XP a minimum counts                            | Found     | S    | P3       | 6                |
| 22  | Read the roadmap once per Datos save                     | Found     | S    | P3       | —                |

## Dependencies

```mermaid
flowchart LR
    I2[2 Split page] --> I3[3 Dead code]
    I3 --> I4[4 Stale keys]
    I4 --> I15[15 Portuguese]
    I2 --> I5[5 Drop feedback]
    I2 --> I7[7 Undo one leaf]
    I2 --> I8[8 Datos guard]
    I2 --> I17[17 Focus]
    I6[6 Backend contract] --> I9[9 Subgroup XP]
    I6 --> I10[10 Wizard unit path]
    I10 --> I4
    I6 --> I11[11 Positions]
    I6 --> I21[21 XP scope]
    I11 --> I12[12 Phase 3]
    I13[13 UI-kit issues] --> I12
    I13 --> I17
    I18[18 Routing on zoom] --> I20[20 Edge router]
```

Items 1, 14, 16, 18, 19 and 22 depend on nothing and can start any time.

## 1. Real-browser check of drag to relate

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P1       | —          |

**Context.** Relating by dragging uses Pointer Events with pointer capture on the viewport, and finds the target by hit-testing world coordinates (`toWorld` + `nodeAt`), never `event.target` ([learning-map-editor.md](learning-map-editor.md#relate-mode)). `ui/learning-map-canvas/learning-map-canvas.drag.spec.ts` covers it stage by stage in jsdom, which has no layout, no real pointer capture, no stacking order, no `touch-action` and only a stubbed `getBoundingClientRect`. The status doc lists the real-browser check as pending. A Playwright spec is being added by another agent: at the time of writing, untracked `e2e/learning-map-relate.spec.ts` and `e2e/roadmap-teacher.fixtures.ts` cover a requirement dragged between two cards and saved from the inspector, a drag released on empty space or on its own card, a refused cycle, and the relation view's removal and undo (from the arrow and from «Conexiones»). The criteria below that those cases do not reach are what is left.

**Why it matters.** The drag is the main way to relate on the map. jsdom cannot catch a handle covered by an arrow label (labels and handles both sit at `z-index: 3`), a capture the browser drops, a hit-test offset by the toolbar or the page scroll, or an auto-pan that never reaches an off-screen card.

**Files.** `e2e/` (new spec), `playwright.config.ts` (starts `npm run mock:auth` and the dev server), `e2e/README.md`, `e2e/parameter-creation.spec.ts` (login and `page.route` pattern to copy), `ui/learning-map-canvas/*`, `data-access/roadmap-http/roadmap-wire.testing.ts` (wire shapes).

**Approach.**

1. Serve the six-node fixture of the handoff (A to F in three units; E requires A and (B or C) with 200 XP; D optional; F → E closes a cycle) as snake_case wire JSON through `page.route('**/api/roadmap/**')`, built from the same shapes as `roadmap-wire.testing.ts` so the e2e and the contract specs agree. Log in as the mock teacher like `parameter-creation.spec.ts` does.
2. Drive the real mouse: `page.mouse.move` to the handle of `[data-node="A"]` (the `[data-handle]` in the same `.card-slot`), `down`, `move` with `steps` to the target card, `up`. Use `locator.hover()` first so Playwright's actionability check proves the handle receives the pointer.
3. Assert on the DOM (`data-drop`, `.relation-popover`, dashed pending path, inspector footer) and on intercepted requests, never on component internals.
4. Add a script such as `test:e2e:learning-map`, keep it out of `verify` (it needs the dev server), and document it in `e2e/README.md`, which today describes only the parameters check.

**Acceptance criteria.**

- A → B at 100% zoom: the quick type picker opens inside the map near the drop point. «Requiere» draws a dashed pending arrow, opens B's «Desbloqueo» with A in the draft and sends nothing; «Guardar» sends one `PATCH /api/roadmap/nodes/B/rules` with the expected body.
- The same drop after zooming to about 60% and panning, and again below 780 px wide with the page scrolled: the drop lands on the card under the pointer.
- Moving the pointer outside the viewport keeps the gesture alive; releasing over empty space cancels without a picker or a request.
- Holding the pointer near an edge auto-pans until an off-screen card is reachable, and dropping on it works.
- Escape during the drag cancels; nothing is sent.
- Dropping on D (optional) or F → E (cycle): «Requiere» is disabled with the policy's reason, and «Recomienda» is still offered.
- «Recomienda» sends one `POST /api/roadmap/roadmaps/{id}/relations` and the dashed arrow shows after the reload.
- Pressing a handle never pans the map; a handle next to an arrow label passes `hover()`.
- Keyboard path: in «Relacionar», Enter on A then Enter on B opens the same picker.
- With touch emulation (`hasTouch`), dragging from a handle does not scroll the page (`touch-action: none` on the viewport and the handle).

## 2. Split the graph editor page

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| L    | P1       | —          |

**Context.** `pages/graph-editor-page/graph-editor-page.component.ts` has 2,277 lines, its template 879 and its stylesheet 768. The template is one `@if` chain of five views (new relation, relation, unit, node with two tabs, empty), plus the quick type picker and two confirmation modals. Its stylesheet is roughly 9.7 kB once comments and whitespace are stripped (an estimate, not a build measurement), against the `anyComponentStyle` budget of 8 kB warning and 10 kB error in `angular.json`. Another agent is doing the split now; this section is the target structure and what remains after it. The figures above are from before it started: at the time of writing its uncommitted first pass has moved five views out (the template is down to 587 lines) while the TS is still about 2,290 lines.

**Why it matters.** AGENTS.md asks for container and presentational components. One file makes every change risky, the two page specs (589 and 2,134 lines) can only test through the whole page, and the stylesheet is close to its budget.

**Files.** `pages/graph-editor-page/*`, new folders under `ui/`, `domain/` for the pure helpers, [learning-map-inspector.md](learning-map-inspector.md) and [learning-map-editor.md](learning-map-editor.md) (code maps).

**Approach.** The page stays the container: it injects `RoadmapStore`, owns the per-node drafts, stashes, save states and the selection, applies the policy, saves, answers the leave guard and writes the live regions. Each view becomes a presentational component with signal `input()`, `model()` and `output()`, OnPush, no store. The first five rows use the names the split already created (untracked at the time of writing); the other names are suggestions:

| Component                       | Today in the page                   | Inputs (main)                                                            | Outputs                                                                | At the time of writing |
| ------------------------------- | ----------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------------- |
| `ui/pending-relation-inspector` | `pendingEnds` branch                | ends, choice, type options, type, error, busy                            | `typeChange`, `confirmed`, `cancelled`                                 | Started                |
| `ui/relation-inspector`         | `selectedRelation` branch           | view, kind, in rule, sentence, label and visible (models), saving, error | `back`, `escaped`, `remove`, `save`, `undo`, `editRule`                | Started                |
| `ui/unit-inspector`             | `selectedUnit` branch               | unit view, prerequisites link and query                                  | `back`                                                                 | Started                |
| `ui/node-connections`           | «Conexiones» toggle and lists       | incoming and outgoing rows, open (model), selected key                   | `selected`                                                             | Started                |
| `ui/requirement-popover`        | «+ Agregar» popover                 | query and unit (models), unit options, results, total                    | `picked`, `createGroup`, `done`                                        | Started                |
| `ui/relation-type-picker`       | `.relation-popover`, `quickOptions` | anchor, options, chosen type, busy, error                                | `choose`, `more`, `cancel`                                             | Not started            |
| `ui/node-data-tab`              | «Datos» tab                         | name, mandatory, editable, error, saving, `nameMax`                      | `nameChange`, `mandatoryChange`                                        | Not started            |
| `ui/unlock-tab`                 | «Desbloqueo» tab                    | choice, active group view, rows, group options, XP error, invalid count  | `choiceChange`, `matchChange`, `xpChange`, `groupChange`, `removeLeaf` | Not started            |
| `ui/node-inspector-footer`      | Fixed footer                        | status (tone and text), dirty, busy, blocked, other drafts               | `save`, `discard`                                                      | Not started            |

The relation type picker belongs to the map rather than the inspector; it is the piece item 13 would replace with a kit popover. Pure logic moves to the domain layer so both screens share it and it can be tested without TestBed:

- `draftKey`, `isOpenDraft` and `searchable` are defined in the page and again in `pages/requirements-picker-page`, with different XP parsing: the page treats `Number(text) > 0` as a minimum (so «1.5» reads as «Con requisitos» and marks the draft dirty, while the save refuses it), the prerequisites screen uses `parseMinXp`. One shared version, with `parseMinXp`, belongs in `domain/requirement-picker.ts`.
- `optionsFor` becomes a pure `domain/relation-options.ts` (needed by item 5).
- The popover's matching and ranking (`pickerMatches`) becomes a domain function.

Whether the per-node maps (`drafts`, `stashes`, `saveStates`, `beforeRemoval`) move to a page-scoped `@Injectable()` provided in the page is a choice for the split; it would shrink the page further without changing behaviour.

**What remains after the split.**

- The TS. Moving markup out leaves the view models and handlers in the page; the domain extractions above and the remaining four views are what shrink it.
- Small component specs per view, with the two page specs kept as integration specs.
- The template's «Mostrar menos» compares with a literal `3` (`requirementRows().length > 3`) instead of `REQUIREMENT_ROWS`; the unit view rebuilds the prerequisites query parameters inline instead of reusing `unitRulesQuery`.
- `focusAfterRender` queries the page host for `#graph-panel-title`, `.inspector-close`, `.inspector-open` and `.relation-popover button:not([disabled])`. Those keep working across child components (no shadow DOM), but the IDs must stay unique; see item 17.
- Code maps of the two docs.

**Acceptance criteria.** No behaviour change: both page specs pass with selector changes only; every new component is OnPush with signal inputs and outputs and injects no store; each stylesheet stays under the 8 kB warning; the shared helpers have their own specs and the two screens use them.

## 3. Remove dead code

| Size | Priority | Depends on     |
| ---- | -------- | -------------- |
| S    | P1       | 2 (same files) |

**Context.** The redesign left code no screen uses. A scan of class members referenced only once in their own TS and template, plus searches across `src/`, finds:

| Dead code                                                                                        | Where                                                        | Note                                                                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `RuleGroupEditorComponent`                                                                       | `ui/rule-group-editor/` (4 files, 495 lines with its spec)   | Only its own spec imports it                                                                       |
| `pendingText`                                                                                    | Graph editor page                                            | Its comment says the template does not bind it; key `graphEditor.pending.pair`                     |
| `relationTypeOptions`                                                                            | Graph editor page                                            | Same; key `graphEditor.pending.requiresType`. The course map has its own member with the same name |
| `requiresTargetName`, `requiresSourceName`                                                       | Graph editor page                                            | Same                                                                                               |
| `graphEdges`                                                                                     | Graph editor page                                            | Read only by specs: 5 asserts in `graph-editor-page.component.spec.ts`, 1 in the inspector spec    |
| `editorGraphEdgesOf`                                                                             | `domain/graph-editor-projection.ts`                          | Used by `graphEdges` and by `domain/graph-engine-scale.spec.ts` only                               |
| `EditorNode.x` / `y`, `EDITOR_COLUMN_GAP`, `EDITOR_ROW_GAP`, `EDITOR_UNIT_GAP`, `EDITOR_COLUMNS` | `domain/graph-editor-projection.ts`                          | The kit-era one-band-per-unit layout; the canvas places cards with `domain/map-layout`             |
| `invalidNote()`                                                                                  | `pages/requirements-picker-page` (private, around line 1184) | Never called                                                                                       |
| Focus on `#graph-relations-heading`                                                              | Graph editor page, `removeRelation`                          | No element has that id; the comment says so                                                        |
| Focus on `#requirements-rule-title`                                                              | Prerequisites screen, `save()`                               | No element has that id either                                                                      |
| `arrowGap`                                                                                       | `ui/learning-map-canvas` (protected)                         | Its own comment says the paths use `ARROW_GAP` directly; the template does not read it             |

**Why it matters.** Dead members and components keep translation keys alive (item 4), mislead readers of a 2,000-line page and make the split bigger than it needs to be.

**Approach.**

1. Delete the component folder and the members in one PR, in or right after the split.
2. Rewrite the `graphEdges` asserts against `canvasRelations()` (what the canvas draws) or `relations()`; drop the `editorGraphEdgesOf` assertion of the scale spec and update its «lays nodes out deterministically» case if it reads `x` and `y`.
3. Replace the two dead focus calls with a real target instead of deleting them (item 17).
4. `noUnusedLocals` does not see class members, so repeat the scan before merging: list every member declared in the class and count its references in the TS and the template.

**Acceptance criteria.** `grep` finds none of the names above outside history; the page and scale specs pass; no visible change; the i18n scan of item 4 runs afterwards.

## 4. Clean stale translation keys

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P2       | 3, 10      |

**Context.** `src/assets/i18n/es.json` has 254 `graphEditor.*` and 226 `requirementsPicker.*` keys. A literal search over non-spec `src/**/*.{ts,html}` finds 66 `graphEditor.*` and 53 `requirementsPicker.*` keys with no quoted use, for example the old kit graph (`graphEditor.graph.requires`, `unlocks`, `inCycle`, `rejected.*`, `zoomReset`), the old relation list (`graphEditor.relations.title`, `empty`, `selectHint`), the old pending bar (`graphEditor.pending.add`, `notSaved`, `source`, `target`, `create`), `graphEditor.status.*`, thirteen `graphEditor.edge.*`, `requirementsPicker.tree.*`, `requirementsPicker.card.*` and `requirementsPicker.advanced*`.

Two corrections to the request: most `requirementsPicker.batch.*` keys are **still used** by the wizard's `ui/prerequisites-step` (title, target, the three apply modes, clear, rejected title, body and row, group missing); only `batch.empty` is unused. Several `graphEditor.rule.*` keys are used by `ui/prerequisites-step`, `ui/node-creation-wizard` and the dead `RuleGroupEditorComponent` (`opLabel`, `contains`, `removeGroup`, `addSubgroup`, `unlocksWith`); unused today are `addRequirement`, `discard`, `save` and `unitRules`.

**Why it matters.** Stale keys have to be translated (item 15), hide which texts are real and make the dictionaries harder to review.

**Approach.** Run it after item 3, and again after item 10 if the wizard step changes, so keys kept alive only by dead code show up.

1. Flatten `es.json` and, for each key under `graphEditor.`, `requirementsPicker.`, `prerequisitePolicy.`, `nodeWizard.` and `rulesWizard.`, look for the key as a quoted literal (`'…'`, `"…"` or a whole template literal) in non-spec `src/**/*.{ts,html}`. Keys inside object literals in templates (`title: 'graphEditor.connections.incoming'`) and in constant maps (`CATALOG_RELATION_LABEL_KEY`, `NODE_TYPE_LABEL`, `BIOME_LABEL`) count as used this way.
2. Treat every key under a template-literal prefix (`` `graphEditor.rule.issue.${…}` ``) as dynamic and check by hand which suffixes the code can produce: `graphEditor.pending.sentence.<type>` (`CREATEABLE_RELATION_TYPES`), `graphEditor.rule.issue.<code>` (`validateRule` codes), `graphEditor.canvas.view.<view>Announce` (`RegionView`), `graphEditor.canvas.bus.<kind>`, `requirementsPicker.access.<one|many><Kind>`, `requirementsPicker.summary.<mode><Kind>`, `prerequisitePolicy.reason.<reason>`.
3. Search spec files separately: a key only a spec mentions is unused, and that spec asserts dead text.
4. Remove each key from `es.json`, `en.json` and `pt.json` together: `core/i18n/dictionaries.spec.ts` requires the same keys in the three files.
5. Open the four screens (graph, prerequisites for a unit and a node, wizard node and unit paths) in dev mode and check the console for missing-key warnings.

Keeping the scan as a script under `scripts/harness/` with an allowlist of the dynamic families would make it repeatable; that is optional.

**Acceptance criteria.** No unused literal key under those prefixes; the dynamic families are listed (in the script or in this section); the dictionaries spec passes; no missing-key warning on the four screens.

## 5. Compute drop feedback once per drag source

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P2       | 2          |

**Context.** While a relation is dragged, the canvas template binds `[attr.data-drop]="dropState(node.id)"` on every shown card, and `dropState` calls `canConnect(source, id)`. `relationDrag` changes on every pointer move and every auto-pan frame (it holds the pointer position), so every card's bindings run again each time; template method calls are not memoized. The page's `isConnectable` calls `optionsFor(from, to)`, which on each call:

- builds an endpoints array of every node and a links array of every relation;
- translates a label and a sentence with interpolation for each of the five createable types (ten translations);
- reads the target's draft, through `draftFromRule` when it has none;
- asks the policy, and runs `validateGraphConnection` for each informational type (two `find` over the nodes and one `some` over the links each);
- then `isConnectable` only needs `.some(allowed)`, so the work for the other types is wasted.

On a 150-node map that is about 150 such calls per pointer move. The policy itself memoizes reachability per owner (commit `31176b378`), but the first verdict for each target still walks the reversed graph once. `cardDescription`, `nodeEmphasis` and four `cardRect` calls per card also re-run on every move.

**Why it matters.** Dragging is the moment the map has to feel instant. The cost grows with cards times relations and runs at pointer-move rate.

**Files.** `ui/learning-map-canvas/learning-map-canvas.component.ts` and `.html`, `pages/graph-editor-page/graph-editor-page.component.ts` (`optionsFor`, `isConnectable`), `domain/prerequisite-policy.ts`, `domain/graph-engine-scale.spec.ts` (150-node fixture and time budgets).

**Approach.**

1. Canvas: `dragSource = computed(() => relationDrag()?.source ?? null)` stays equal while the pointer moves; `dropStates = computed(() => Map<id, 'valid' | 'invalid'>)` is built from it once per source; `dropState()` and `updateRelationDrag()` read the map.
2. Page: replace `isConnectable(from, to)` with a computed factory, for example `connectableFrom: (source) => (target) => boolean`, so its identity changes when the policy, the relations or the drafts change and the canvas recomputes. Per source it builds once: nodes by id, relations indexed by source, target and type, and the REQUIRES verdict for every owner.
3. Policy: for a fixed candidate, the owners refused for `cycle` are exactly what the candidate already waits for. One forward walk from the candidate answers every target; add it as a method of the validator (for example `ownersRefusing(candidate)`) next to today's pair check, which keeps serving the picker.
4. Translate nothing for the boolean; the picker of the dropped pair keeps building its options once (`pendingOptions`). Stop at the first allowed type.
5. Move `optionsFor` to `domain/relation-options.ts` (item 2) and test it there.

**Decision needed.** Informational types are refused only for an exact duplicate, so nearly every card reads «valid» during a drag; a refused REQUIRES shows up only in the picker after the drop. Whether the card should show a third state («solo relación informativa») is a design question for the teacher before changing it.

**Acceptance criteria.**

- On the 150-node fixture, the drop states of every target from one source match today's `isConnectable` for every pair and are computed under a budget next to the existing `BUDGET_*` constants.
- A canvas spec moves the pointer 50 times over the map and sees the per-source factory called once.
- Which cards read valid or invalid does not change, and the picker's options do not change.
- In Chrome on a 150-node course, the Performance panel shows no long task while dragging.

## 6. Verify the open backend contract items

| Size | Priority | Depends on   |
| ---- | -------- | ------------ |
| M    | P1       | Backend team |

**Context.** [graph-editor-contract-audit.md](graph-editor-contract-audit.md) rates each capability from what the frontend says about the backend; no backend source or recorded response was in reach. The items this backlog needs settled:

| Item                        | Frontend today                                                                                                                                                                                                       | Audit row, question | What to ask                                                                                                        | Frontend change once answered                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Typed leaves                | Leaves are written untyped; the working copy of this branch keeps `element_type: NODE \| SECTION` on read and refuses unknown types (`readLeaf` in `roadmap-mapper.ts`). The policy still reads leaves by owner kind | 2, Q1               | Exact leaf JSON; is #331 deployed; may a node rule hold a SECTION leaf and a unit rule a NODE leaf                 | Allow mixed leaves in `prerequisite-policy.ts` and the picker; write the type on save  |
| Deep groups                 | `readRule` reads any depth; the editors re-send a deeper saved tree as read                                                                                                                                          | 4, Q3               | Does a saved tree deeper than one subgroup round-trip unchanged                                                    | Stop re-sending, or keep it read-only, depending on the answer                         |
| Nesting limit               | `MAX_RULE_NESTING = 1` in `domain/rule-tree.ts`; its comment says the backend accepts deeper trees, while the port documents 400 `rule.too-deep`                                                                     | 4, Q3               | The exact depth each of `PATCH /nodes/{id}/rules` and `PATCH /sections/{id}/rules` accepts                         | One shared constant with the backend's value                                           |
| XP-only groups              | `validateRule` refuses an empty nested group; `draftToRule` **drops** an empty nested group even when it carries a minimum XP                                                                                        | 5, Q4               | Is a nested group with no operands and a positive `min_xp` accepted, or always `rule.empty-group`                  | Accept it, or block the save with the reason instead of dropping the threshold         |
| Cleared relation label      | `updateRelation` sends `label: patch.label ?? ''`, so clearing a label travels as `""` (pinned in `http-roadmap.contract.spec.ts`)                                                                                   | 11 (body), —        | Does `""` mean «no label» (read back as `null`), or is it stored as an empty label; is `null` accepted to clear it | Send whatever clears it; the page already reads a blank label as «use the type's name» |
| Related: `min_xp` placement | Sent on any group; the fixture puts 200 XP on a node root                                                                                                                                                            | 6, Q5               | Accepted and enforced on node roots and nested groups, or unit root only; has roadmap PR 268 shipped               | Needed by items 9 and 10                                                               |

**Why it matters.** Each unknown is either a silent loss today (the XP-only group) or a feature that cannot be enabled (mixed leaves, deeper groups, subgroup XP, unit wizard XP). Guessing would produce rules the server refuses after the teacher saw them as saved.

**Approach.**

1. Send the audit's 13 questions to the roadmap backend team as they are written («Questions for the backend team»), with this table as the priority order. Who files it, and where, is the team's call.
2. Ask for one recorded request and response per row from the `develop` deployment, or from the backend's integration tests. The `develop` branch of `2026-P4-BE/tpi-roadmap` is the source the e2e fixtures of `e2e/README.md` were derived from, so its rule DTOs and validators can also be read directly.
3. Put each recorded body in `data-access/roadmap-http/roadmap-wire.testing.ts` and pin it in `rule-wire.contract.spec.ts` or `http-roadmap.contract.spec.ts`.
4. Update the audit's status column with the date and the evidence (backend file or recorded response), then make the frontend change of that row.

**Acceptance criteria.** Every row above reads Supported or Not supported with evidence; the frontend constant or behaviour matches; the recorded JSON is pinned by a contract spec; the wire-contract `it.todo`s are resolved or rewritten.

## 7. Undo restores only the removed leaf

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P2       | 2          |

**Context.** «Eliminar relación» on a REQUIRES relation stores one snapshot, `beforeRemoval = { key, draft }`. «Deshacer» commits that whole draft when the key matches, dropping every later edit to that rule (documented in the inspector's «Casos borde»). With no snapshot for that relation (another removal since, or the leaf removed from the rule tab) it re-adds the leaf to the root group, losing its subgroup.

**Why it matters.** Remove B → E, change E's minimum XP, undo: the XP change is reverted without a word. Remove two relations in a row and the first one's undo puts its leaf in the wrong group.

**Files.** `pages/graph-editor-page/graph-editor-page.component.ts` (`removeRequiresFromDraft`, `undoRemoveRequires`, `beforeRemoval`), `domain/requirement-picker.ts` (`removeDraftLeaf`), [learning-map-inspector.md](learning-map-inspector.md#relation-view).

**Approach.**

1. Domain: a removal that reports where the leaf was, for example `removeDraftLeafAt(draft, itemId)` returning the new draft and `{ itemId, groupId, index, pruned }`, where `pruned` holds the groups the removal emptied (id, parent, position, mode, minimum XP). `removeDraftLeaf` already prunes only groups that removal emptied.
2. `restoreDraftLeaf(draft, removal)` puts the leaf back at its index in its group, recreating pruned groups with their mode and XP when they are gone, and falls back to the root when the teacher dissolved the parent group since.
3. Page: `removals: Map<relationKey, Removal>` instead of one snapshot, so each pending removal undoes on its own. An entry goes when the leaf is back in the draft (undo, re-added from the popover), on «Descartar» of that rule, on a confirmed save and when leaving.
4. Revalidate with the policy only on the root fallback.

**Acceptance criteria.**

- B in subgroup «Cualquiera» of E: remove B → E, set E's XP to 300, undo. B is back in its subgroup at the same position and the XP stays 300.
- B and C in the same subgroup: remove both (the second removal prunes the group), undo them in either order. The group comes back with its mode, XP and both leaves.
- Remove, then «Descartar» on E: the relation is in the rule again and no undo is offered.
- Remove, then «Guardar» on E: the arrow goes and the entry is dropped.
- Pure specs for the two domain functions; the inspector doc's row about undo is updated.

## 8. Keep and guard unsaved Datos changes

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P1       | 2          |

**Context.** `canLeave()` answers `true` whenever there is no rule draft; unsaved «Datos» edits are not guarded (both docs say so). Reading the code shows a second loss: `dataName` and `dataMandatory` are `linkedSignal`s on `savedDataKey`, which includes the node id, so **selecting another node silently resets what was typed** in «Datos». Rule drafts survive a selection change; «Datos» does not. The relation view's `edgeLabel` and `edgeVisible` reset the same way. Neither the graph page nor the prerequisites screen registers `beforeunload`, so a reload or closing the tab loses everything without a prompt.

**Why it matters.** A renamed node is lost by clicking another card, and the inspector promises that changing the selection never loses work.

**Files.** `pages/graph-editor-page/graph-editor-page.component.ts` («Datos» section, `canLeave`, `leaveMessage`, `resolveLeave`), the future `ui/node-data-tab` (item 2), `core/guards/unsaved-changes.guard.ts`, `roadmap.routes.ts`.

**Approach.**

1. Keep «Datos» drafts per node like rule drafts: `dataDrafts: Map<nodeId, { name, mandatory }>`; the fields read the draft or the saved values; a draft equal to the saved values is dropped; a confirmed save clears it and a failure keeps it.
2. The «Datos» tab dot and the card's draft mark read it too.
3. `canLeave` checks both maps; `leaveMessage` names every node with either kind of draft.
4. A `window:beforeunload` host listener asks the browser to confirm while anything is unsaved.
5. Requirement R07 asks for «Guardar / Descartar / Permanecer»; `GenericConfirmModal` has two actions, so discard or stay stays, as the status doc explains, unless the kit adds a third action.

**Acceptance criteria.**

- Type a new name, select another node, come back: the typed name is still there and «Datos» shows its dot.
- With only «Datos» changes, the course editor's «Mapa» tab opens the leave modal naming the node; «Seguir editando» keeps the text; «Descartar y salir» leaves.
- Reloading with changes shows the browser's own prompt.
- Saving clears the draft; a failed save keeps it with the error.
- Inspector specs cover all of it; the inspector doc's «Casos borde» and the status doc's «Leaving» paragraph are updated.

## 9. Edit a subgroup's minimum XP on the prerequisites screen

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P3       | 6          |

**Context.** The prerequisites screen edits only the root's minimum (`setXp` and `removeXp` target `ROOT_GROUP`); «Combinar condiciones» edits each group's mode and members, and a subgroup's minimum XP is kept when saving but cannot be changed ([prerequisites-screen.md](prerequisites-screen.md#casos-borde)). The learning map inspector edits any group's XP through «Grupo de requisitos», so the two editors of the same draft model differ.

**Why it matters.** A teacher who sees «Cualquiera de: … · ≥ 100 XP» on the map cannot change that 100 where they configure the unit.

**Files.** `pages/requirements-picker-page/*` (combine modal: `combo`, `comboGroups`, `comboTree`, `naturalRule`), `domain/requirement-picker.ts` (`setDraftMinXp`, `invalidMinXpGroupIds`), `requirements-picker-page.flows.spec.ts`.

**Approach.** In the modal's group card add «XP mínimo · Opcional», writing `setDraftMinXp(combo, groupId, text)` on the copy; validate with `invalidMinXpGroupIds` on «Aplicar regla» and mark the field; show the value in «Así queda» and in the summary sentence. If item 6 says nested `min_xp` is not accepted for units, show the saved value read-only with the reason instead.

**Acceptance criteria.** A saved subgroup XP of 100 shows in its group; changing it to 150, «Aplicar regla» and «Guardar y volver» sends that group with `min_xp: 150`; «1.5» or «-3» blocks «Aplicar regla» with the error on that group; «Cancelar» drops the change; the summary reads the group's XP.

## 10. Move the wizard's unit path to the shared policy and groups

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P2       | 6          |

**Context.** The creation wizard's unit path is `kind → sectionForm`. `sectionForm` lists every unit as a `GenericCheckbox` (`sectionRuleCandidates`, always `blocked: false`) and an all-or-any `GenericSelect` from two picks; `SectionWizardResult` carries `ruleIds` and `ruleMode`; the course map saves them with `updateSectionRules` as a flat rule. No groups, no minimum XP, no reasons, no review step. A brand-new unit cannot close a cycle (nothing depends on it yet), so the gap is consistency more than safety today; containment and typed leaves will change that.

Found while reading: `onAssistantSectionSave` passes no `onError` to `updateSectionRules`, and the unit path never sets `assistantSaving`. If the rule request fails after the unit was created, the store shows its error toast and the wizard stays open on the same step with «Crear unidad» enabled, so pressing it again would most likely create the unit a second time. The node path handles the same failure («nodo agregado sin sus reglas»). Not reproduced; check it while doing this item.

**Why it matters.** Units are configured in three places (wizard, prerequisites screen, inspector link) and only the wizard still offers the first-generation flat form.

**Files.** `ui/node-creation-wizard/node-creation-wizard.component.ts` (`STEP_ORDER`, `sectionForm`, `sectionRuleCandidates`, `createSection`), `pages/course-map-page/course-map-page.component.ts` (`onAssistantSectionSave`), `pages/requirements-picker-page/*`, `ui/prerequisites-step/*`, `node-creation-wizard.prerequisites.spec.ts`.

**Approach.**

1. Extract the prerequisites screen's unit selector and access settings (checkbox rows with reasons, «Todas / Cualquiera», «+ XP mínimo», «Combinar condiciones» from three picks) into a presentational component used by both the screen and the wizard. The node path's `ui/prerequisites-step` still uses `RequirementsCanvasComponent` with batch modes, which the redesign removed from the screen; aligning the node path is a follow-up.
2. The unit path becomes `kind → sectionForm → prerequisites → review`, with a stand-in id for the new unit (like `NEW_NODE_ID`) and «Se desbloquea con» on the review.
3. `SectionWizardResult` carries `rule?: RuleGroup` (from `draftToRule`); the course map saves it with `saveUnitRules` in the same chain as `addSection`.
4. On a failed rule request the unit stays, the wizard closes and a message says it was added without its prerequisites; the unit path sets `assistantSaving` like the node path.

**Acceptance criteria.** A new unit that requires Unidad 1 or Unidad 2 with 100 XP sends one tree to `PATCH /sections/{id}/rules` (once item 6 confirms unit-root `min_xp`); the review shows the rule in words; a failed rule request leaves exactly one new unit and an explanation; wizard specs cover both outcomes; the `rulesWizard.*` keys left unused go in item 4.

## 11. Persist manual card positions

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P3       | 6          |

**Context.** The wire has `position_x` and `position_y` on the node response, PUT and PATCH, and the graph view returns them as `null` until a teacher moves the node. But `backendNodeToActivity` turns a missing position into `0` (`roadmap-mapper.ts`, around lines 161 and 177), so the editor cannot tell a saved zero from a missing one and ignores positions. Since develop's `2a6026643` (contract pinned by `e4a74ad82`), a normal node edit is a PATCH of the changed fields and no longer resends positions; the full PUT (`replaceBoundaries`) still sends `current.positionX`, the defaulted `0`. `moveNode` throws 501 `node.position-local-only` (tech-debt D4).

**Why it matters.** Manual dragging (item 12) needs it, and the PUT path can still write `0,0` for a node never moved, which erases «never moved» on the server (audit row 9).

**Files.** `data-access/roadmap-http/roadmap-mapper.ts`, `data-access/roadmap-http/http-roadmap.adapter.ts` (`updateActivity`, `moveNode`), `data-access/roadmap-http/graph-view.mapper.ts`, `data-access/roadmap/roadmap.models.ts`, `http-roadmap.contract.spec.ts`.

**Approach.**

1. Model a position as `{ x, y } | null`, read null-aware from the roadmap DTO or the graph view, never `?? 0`.
2. The PUT sends a position only when the node has one; ask the backend (audit Q9) whether omitting the fields keeps or clears them.
3. Implement `moveNode` as `PATCH /nodes/{id}` with both fields once Q9 confirms it is the move command; restore the confirmed position on failure.
4. Decide the coordinate space with item 12 before saving anything: the packer moves regions, so a manual position is most likely an offset inside the card's region, not a world coordinate.

**Acceptance criteria.** A never-moved node still reads `null` after a PATCH and after a PUT; a saved `0,0` reads `0,0`; both round-trips are pinned by contract specs; a failed move restores the card.

## 12. Vista previa, search and manual card dragging

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| L    | P3       | 11, 13     |

**Context.** The status doc lists these as not built («phase 3»). The editor is a teacher tool that never simulates progress; the student's perspective was left for a future «Vista previa» ([learning-map-editor.md](learning-map-editor.md)).

**Why it matters.** Teachers check what a student will meet before publishing; large maps need a way to find a node; some teachers want to arrange cards by hand.

**12a. «Vista previa» (S, then L).**

- First step: a toolbar link that opens the existing teacher preview of the student world (`/roadmap/play/:id` and `/roadmap/play/:id/:sectionId`), which already renders read-only for staff: it registers no readings and starts no attempts (`pages/hex-world-page`).
- Later, if wanted: a read-only overlay on the map that marks cards open or locked for a simulated student (completed nodes and XP picked by the teacher), with a pure evaluator that mirrors the gate in [prerequisite-gate-policy.md](prerequisite-gate-policy.md): only explicit rules count, `mandatory` adds nothing, a group's XP and its operands must both hold. It must say it is a simulation (R04, REPO-09) and depends on item 21 for the XP scope.

**12b. Search on the map (M).** A `GenericSearchField` in the toolbar, case and accent insensitive over name, type and unit (the shared `searchable` of item 2). The canvas gets an input with the matching ids (dims the rest like a selection) and a way to reveal one: expand its region if collapsed or summarised (`setView`), centre the camera (`centreOn`) and focus the card. Enter and Shift+Enter move between matches; the count goes to the polite live region.

**12c. Manual card dragging (L).** In «Seleccionar», a drag threshold tells a click (select) from a drag (move). Keep a confirmed and a preview position; Escape, `pointercancel` or lost capture restore the confirmed one (handoff, «Interrupted gestures and coordinates»). Crossing a region boundary never changes the unit (R05). A keyboard alternative is required («No action may require drag»): a move mode with the arrows. The layout needs an engine that respects pinned cards and lays out the rest with dagre, provided through `MAP_LAYOUT_ENGINE`. Saving depends on item 11; doing it in the kit depends on UI-kit draft issue 4 (`nodeMoved`).

**Files.** `pages/graph-editor-page/*` (toolbar), `ui/learning-map-canvas/*`, `domain/map-layout/*`, `pages/hex-world-page` (preview target), `data-access/roadmap-http/*` (positions).

**Acceptance criteria.** 12a: «Vista previa» opens the student world of the same course as a teacher preview, and returns to the map. 12b: searching a node inside a collapsed region expands it, centres it and focuses its card; matches cycle with the keyboard. 12c: a dragged card keeps its place after a reload; Escape mid-drag puts it back; the same move is possible from the keyboard; no rule or unit changes.

## 13. File the UI-kit issues and tag the workarounds

| Size | Priority | Depends on       |
| ---- | -------- | ---------------- |
| S    | P2       | Developer review |

**Context.** [ui-kit-issues-draft.md](ui-kit-issues-draft.md) holds six drafts, none filed: nested collapsible groups, typed selectable edges with stable ids, node templates and variable size, node drag with `nodeMoved`, edge focus and connect by port or keyboard, configurable cycle detection. They were written against `@2026-p4-fe/ui` 0.12.0; the installed kit is 0.13.0, whose `GenericCurriculumGraph` still has `{ from, to }` edges. The workarounds carry no issue number: `ui/learning-map-canvas/learning-map-canvas.component.html` starts with `<!-- TODO(ui-kit): … -->` and the canvas class doc has a `TEMPORARY:` paragraph.

A gap the drafts do not cover: the quick type picker is a hand-built `div role="dialog"` (`.relation-popover` in the page) because `GenericPopover` owns its trigger button and cannot open at a point or next to an external element.

**Why it matters.** AGENTS.md («When the UI kit is missing something») requires each workaround to carry `ui-kit#N`; without the issues, the kit team does not know the editor needs these capabilities.

**Approach.**

1. A developer re-checks each draft's «What the installed kit offers today» against 0.13.0, then reviews it (the drafts say not to file without a review).
2. Draft a seventh issue for a `GenericPopover` anchored to a point or an external element.
3. Preview with `npm run ui-kit:issue -- … --dry-run`; file the full bodies with `gh issue create --repo 2026-P4-FE/2026-PIV-TPI-UI-KIT --label enhancement --body-file <file>`, as the drafts' «How to file a draft later» explains.
4. Tag the code with the numbers: `<!-- ui-kit#N -->` in the canvas template, `// TODO(ui-kit#N): …` in the canvas class doc, and the picker's markup for the popover issue.
5. Mark the drafts as filed with their links, and update item 1 of «Not done / gaps» in the status doc.

**Acceptance criteria.** The issues exist (or the reviewer's subset, with the reasons for the rest); `grep -rn "TODO(ui-kit)" src/app/features/roadmap` finds nothing without a number; `npm run check:ui-kit` passes.

## 14. Fix the failing route specs

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P1       | —          |

**Context.** Five tests of `roadmap.routes.spec.ts` fail on develop with `auth.currentUser is not a function`. The spec provides `AuthService` through `provideSessionRole(role)` (`data-access/session/roadmap-role.testing.ts`), which is `{ roles: signal(role) }` only. `RoadmapStore` reads `this.auth.currentUser()?.id` (its `studentId` getter, around line 277). Reading the spec, the five failures are most likely the five «opens %s on the map of the course» cases: they land on `teacher/course/test-cohort/map`, which opens the store. This was inferred from the code, not re-run here.

**Why it matters.** A red suite on develop hides new failures and teaches people to ignore it.

**Files.** `data-access/session/roadmap-role.testing.ts`, `roadmap.routes.spec.ts`, `src/app/core/auth/auth.service.ts`.

**Approach.** Make the helper a typed partial so the next missing member is a compile error, not a runtime `TypeError`: a `Pick<AuthService, 'roles' | 'currentUser'>` with `currentUser` a signal holding a user in the shape `storeCurrentUser` writes (legacy lowercase role, such as `'teacher'`) and `roles` derived from it as the real service does (`computed(() => currentUser()?.role)`). `CurrentUser` is not exported from `auth.service.ts`; type the fake through `AuthService['currentUser']` or export the interface.

Related, outside this editor: `pages/worlds-page/worlds-page.component.ts` computes `student` as `currentUser()?.role === 'STUDENT'`, but `storeCurrentUser` stores `'student'`. That flag looks never true for a real session, and it gates the worlds page's roadmap choices and one empty state. A fake that mirrors the real role shape would surface it; route it to the worlds page's owner.

**Acceptance criteria.** `npx ng test --no-watch --include=src/app/features/roadmap/roadmap.routes.spec.ts` passes; the helper type-checks against `AuthService`; the other users of `provideSessionRole` still pass.

## 15. Complete the Portuguese dictionary

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| M    | P1       | 4          |

**Context.** `es.json` has 22,623 keys and `pt.json` 22,200. Portuguese lacks 425 keys: every `graphEditor.*` (254) and `prerequisitePolicy.*` (7) key, 140 `requirementsPicker.*`, 10 `nodeWizard.*`, 4 `courseMap.*`, 1 `courseEditor.*`, and 9 outside the roadmap (5 `dashboards.*`, 4 `courses.*`). It also keeps two keys Spanish no longer has (`requirementsPicker.droppedTitle`, `requirementsPicker.canvas.later`). `core/i18n/dictionaries.spec.ts` asserts that Portuguese and Spanish have the same keys, so that test cannot pass with this difference. Transloco falls back to Spanish (`fallbackLang`, `useFallbackTranslation`), so a teacher who picked Portuguese gets the whole editor in Spanish.

**Why it matters.** A failing parity test, and a supported language (`SUPPORTED_LANGS` includes `pt`) that silently is not one on these screens.

**Files.** `src/assets/i18n/pt.json`, `src/app/core/i18n/dictionaries.spec.ts`.

**Approach.** Do item 4 first so dead keys are not translated. Add the remaining roadmap keys to `pt.json` from the Spanish and English texts, keeping every `{{ placeholder }}` of the Spanish text; remove the two stale keys; hand the nine non-roadmap keys to their owners or include them. Consider extending the spec's placeholder check, which today compares only English with Spanish, to Portuguese.

**Acceptance criteria.** The dictionaries spec passes; the learning map, the prerequisites screen and both wizard paths read in Portuguese with `pt` selected.

## 16. Guard the prerequisites screen when leaving

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P1       | —          |

**Context.** In `roadmap.routes.ts` only the `graph` route has `canDeactivate: [unsavedChangesGuard]`; `teacher/course/:id/requirements` has none. The screen offers «Cancelar» only while nothing changed, but the browser's Back button, the sidebar, the navbar and the back link leave with the draft and any pending combination discarded, without asking. The screen already knows when it is `dirty`.

**Why it matters.** It is the same silent loss as item 8, on the screen built only for editing a rule.

**Files.** `pages/requirements-picker-page/*`, `roadmap.routes.ts`, `core/guards/unsaved-changes.guard.ts`.

**Approach.** Implement `LeaveConfirmable` on the screen: `canLeave` answers `true` when nothing changed or right after a confirmed save (the screen's own `leave(true)`), and otherwise opens a destructive `GenericConfirmModal` («Descartar y salir» / «Seguir editando») and returns its answer as a Promise, like the graph page. Add the guard to the route and a `beforeunload` listener while dirty.

**Acceptance criteria.** With a change, Back asks, and «Seguir editando» keeps the draft and the address; after «Guardar y volver» nothing asks; without changes nothing asks; a flows spec covers the three.

## 17. Move focus somewhere real after closing a view

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P2       | 2, 13      |

**Context.**

- `closeEdgeEditor(true)` returns focus to `[data-relation-key="…"]`, a row of «Conexiones». That list is folded by default (`connectionsOpen` starts `false`), and a relation opened from an arrow has no row in view, so focus falls to the page body. The arrows themselves are not focusable (`.edge-hit` paths have no `tabindex`; the list is the keyboard route by design).
- Two focus calls point at IDs no element has (item 3).
- The quick type picker is a hand-built `role="dialog"` without `aria-modal`, outside-click close or focus return: after «Cancelar», Escape or a creation, focus stays on a button that no longer exists. After a REQUIRES choice the target's «Desbloqueo» opens, but focus does not move there.

**Why it matters.** Keyboard and screen-reader users lose their place after every close, which the editor's accessibility requirements (WCAG 2.2 AA) do not allow.

**Files.** `pages/graph-editor-page/*` (`closeEdgeEditor`, `removeRelation`, `cancelPending`, `confirmPending`, `focusAfterRender`), `pages/requirements-picker-page` (`save`), the views of item 2.

**Approach.** Remember the opener when a view opens (a row, a card, the map viewport). On close, focus the opener if it is still in the page, else the heading (`#graph-panel-title`) of the view now shown. After the picker closes, focus the target card (`[data-node="…"]`) on cancel and the panel heading after a creation; close it on a pointer press outside. Replace it with the kit popover once item 13's issue lands. On the prerequisites screen, focus the panel heading that exists when an invalid prerequisite blocks the save.

**Acceptance criteria.** A spec closes each view (relation from a row and from an arrow, unit, new relation, picker by cancel, Escape and creation) and asserts that `document.activeElement` is a visible element inside the page, never `body`.

## 18. Stop re-routing every arrow on zoom

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P2       | —          |

**Context.** The canvas computed `drawn` reads `zoom()` and `focus()` and calls `routeEdges(layout, …)` inside the same computed. So every wheel step, every zoom button and every selection change routes every relation again (orthogonal paths, lanes, hops), although the routes depend only on the layout and the relations; zoom and selection only decide emphasis and which labels show.

**Why it matters.** Wheel zoom fires many events per gesture; on a 150-node map each one pays for a full routing pass.

**Files.** `ui/learning-map-canvas/learning-map-canvas.component.ts` (`drawn`), `domain/map-layout/edge-router.ts`. The canvas file is being edited by another agent at the time of writing; coordinate.

**Approach.** Split into `routes = computed(...)` (grouping of hidden ends plus `routeEdges`, from `layout()` and `relations()` only) and `drawn = computed(...)` (emphasis and label placement over `routes()`, reading `zoom()`, `focus()` and the selected relation).

**Acceptance criteria.** A spec shows that ten zoom steps and a node selection route nothing again, while a region view change does; the drawn paths are identical before and after the change.

## 19. Keep the roadmap and the unit on the editor's links

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P2       | —          |

**Context.**

- The course editor reads the non-primary roadmap from `?roadmap=` (`course-editor-page.component.ts`, `roadmapId`). The graph page builds its links without it: `returnUrl: /roadmap/teacher/course/<id>/graph` in `unitRulesQuery` and again inline in the unit view, and `onAddNode` navigates to `…/map`. Returning from the prerequisites screen of a secondary roadmap therefore probably opens the primary one; check it on a course with two roadmaps.
- The canvas emits the unit id with `addNode`, but the page ignores it: «+ Agregar primer nodo» opens the course map, not the creation wizard on that unit.

**Why it matters.** A teacher working on a second roadmap is sent back to the first one without noticing, and the empty-region shortcut forgets where it was pressed.

**Files.** `pages/graph-editor-page/*` (`unitRulesQuery`, unit view template, `onAddNode`), `pages/course-map-page/course-map-page.component.ts` (its prerequisites link already uses `returnUrl: this.router.url`).

**Approach.** Build `returnUrl` from `this.router.url`, as the course map does, and navigate to the map keeping the query parameters (`queryParamsHandling: 'merge'`). For the empty region, add an entry point the course map reads to open the wizard on that unit, or leave the plain navigation if that entry point is not wanted.

**Acceptance criteria.** On a secondary roadmap, «Configurar prerrequisitos» then «Guardar y volver» comes back to the same roadmap's map; with the entry point, «+ Agregar primer nodo» on «Unidad 3» opens the wizard with Unidad 3 chosen.

## 20. Close the edge router findings

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| L    | P3       | 18         |

**Context.** `domain/map-layout/edge-router.spec.ts` pins eight open findings as `it.todo`: an arrival lane offset that can fall behind the arrow tip or inside the card column from the third arrival on; lane offsets unbounded against 22 to 30 px channels; relations between non-neighbouring regions crossing the region in between; arrows into a collapsed region ending below it; parallel relations between two regions sharing lanes; eight or more arrivals stacking their arrowheads; hops that depend on routing order; bus members without one shared label point. They are the «Edge router» row of the status doc's open findings. At the time of writing another agent is changing `edge-router.ts` and five of the eight `it.todo` remain in the working copy; this item is whatever is left once that lands.

**Why it matters.** They are the visible rough edges of the map on courses larger than the fixture.

**Files.** `domain/map-layout/edge-router.ts` and its spec, `domain/map-layout/region-packing.ts` (gutters between regions).

**Approach.** One finding per change, starting from its `it.todo` (each states its Given / When / Then): clamp and spread lane offsets within the channel width; place a collapsed region's port beside its header; allocate parallel lanes per pair of regions; compute hops after every segment is known (two passes); route non-neighbouring regions through the gutters, which the packer would have to expose.

**Acceptance criteria.** Each `it.todo` becomes a passing `it`; the six-node fixture's paths change only where a finding applied; a visual check on the 150-node fixture.

## 21. Say which XP a minimum counts

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P3       | 6          |

**Context.** Gap 4 of the status doc and audit row 15: the requirements say `xpMode`, the real field is `progressScope: 'COURSE' | 'ROADMAP'` on each roadmap (`data-access/course-roadmaps/course-roadmaps.models.ts`), shown on the roadmaps page. Neither the inspector nor the prerequisites screen reads it, so «XP mínimo» does not say which total it is compared with. Whether `min_xp` uses the roadmap's scope is audit question 7.

**Why it matters.** A teacher could set 200 XP thinking of the course total when the gate counts this roadmap's XP (REPO-03).

**Files.** `pages/graph-editor-page/*`, `pages/requirements-picker-page/*`, `data-access/course-roadmaps/*`.

**Approach.** Once question 7 is answered, read the open roadmap's `progressScope` from the course roadmaps list and show it as the hint of «XP mínimo» on both screens.

**Acceptance criteria.** The hint matches the roadmap's scope; two roadmaps of one course with different scopes show different hints.

## 22. Read the roadmap once per Datos save

| Size | Priority | Depends on |
| ---- | -------- | ---------- |
| S    | P3       | —          |

**Context.** `HttpRoadmapAdapter.updateActivity` first reads the whole course roadmap (`getRoadmap`) to find the saved node and compute the PATCH, then the store reloads the roadmap after the save. Each «Datos» save is therefore two full roadmap reads around one small PATCH. The working copy of this branch already skips the reload when nothing changed.

**Why it matters.** The roadmap read is the largest response of the editor; on a 150-node course a rename should not fetch it twice.

**Files.** `data-access/roadmap-http/http-roadmap.adapter.ts` (`updateActivity`), `data-access/roadmap/roadmap-data.port.ts`, `data-access/roadmap/roadmap.store.ts` (`editActivity`).

**Approach.** Let the store pass the saved activity it already holds to the port (or compute the PATCH in the store with `nodePatchFor`), so the adapter only sends the PATCH; keep the reload after it.

**Acceptance criteria.** A «Datos» save makes one PATCH and one roadmap read; the node edit contract spec still pins the PATCH body.

## Relacionado

- [graph-editor-implementation-status.md](graph-editor-implementation-status.md) — what is done, the open findings and the gaps this backlog turns into work
- [learning-map-editor.md](learning-map-editor.md) — the screen, relate mode and the canvas inputs and outputs
- [learning-map-layout.md](learning-map-layout.md) — layout, packing, edge routing and camera, behind items 5, 18 and 20
- [learning-map-inspector.md](learning-map-inspector.md) — views, drafts and saving, behind items 2, 7, 8 and 17
- [prerequisites-screen.md](prerequisites-screen.md) — the unit selector behind items 9, 10 and 16
- [graph-editor-contract-audit.md](graph-editor-contract-audit.md) — the backend capabilities and questions behind items 6, 11 and 21
- [ui-kit-issues-draft.md](ui-kit-issues-draft.md) — the drafts item 13 files
- [prerequisite-gate-policy.md](prerequisite-gate-policy.md) — how the backend opens a node, for a future simulated preview
- [graph-editor-requirements.md](graph-editor-requirements.md) — the product requirements (R04, R05, R07) several items refer to
