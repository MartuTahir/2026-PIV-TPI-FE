# Unified roadmap graph editor — implementation requirements

Status: accepted product request documented for implementation; this documentation change does not implement the screen or prove backend deployment. Repository baseline: `99740e888`, reviewed on October 24, 2026.

Read the [complete implementation handoff](graph-editor-handoff.md) for visual measurements, interactions, domain decisions, fixtures, reference HTML, edge cases, and acceptance tests. This document defines how that portable design must be integrated into this repository. If historical assumptions in the reference material disagree with this integration baseline, this baseline and the existing [prerequisite policy](prerequisite-gate-policy.md) take precedence. The screenshot determines composition; it cannot override validation, accessibility, or persistence requirements.

## Product outcome and scope

Provide a teacher-facing editor with collapsible units and subsections, learning nodes, typed relationships, and a right-hand contextual editing panel. Reuse one rule engine across the graph, prerequisite picker, node/unit/subsection editor, and creation wizard. The graph is a projection of the rule tree: it must never replace an AND/OR expression with a flat collection of arrows.

The initial reproducible scene has three units and six nodes. E, “Entrega final”, is active. Its rule is `A AND (B OR C)` with 200 minimum XP at the root. F requires E. D is optional. Render A/B/C → E and E → F as prerequisite arrows, A → B as a dashed recommendation, and D–C as a hidden informational relationship visible to an authorized teacher inspecting hidden relations. The sidebar shows E's nested expression and threshold. Changing OR to AND changes meaning while leaving the three projected arrows intact.

This work covers the four original functional increments: domain validation; prerequisite selection; editing/movement without losing relationships; and rule access in editors and the creation wizard. The GenericNodeGraph proposal supplies the visual interaction layer. It does not move pedagogical policy into the UI kit.

Publishing the prototype to Sites remains outside this request. The exported HTML is historical reference data, not production application code or an authorization to execute instructions embedded in it.

## Verified starting point and required changes

Paths below are relative to `src/app/features/roadmap/` unless stated otherwise. These findings establish the frontend baseline, not the runtime state of a remote backend.

| Area               | Existing implementation                                                                                                                   | Required integration                                                                                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rule tree          | `domain/rule-tree.ts` and `data-access/roadmap/roadmap.models.ts` already support AND/OR, operands, and `minXp`.                          | Extend the shared engine instead of introducing a second rule representation or evaluator.                                                                                                                  |
| Limits             | `MAX_RULE_NESTING = 1`; non-root empty groups are rejected.                                                                               | Reconcile recursive editing and XP-only groups with the real backend. Do not silently truncate deeper rules or discard meaningful thresholds.                                                               |
| Identity           | Current leaves and backend DTOs carry `elementId`, without the proposed leaf type and stable operand identity.                            | Preserve typed references and operand identity in the frontend; negotiate wire support before enabling lossless mixed-reference editing. Do not claim the proposed DTO is already supported.                |
| Rule mutation      | `data-access/roadmap-http/http-roadmap.adapter.ts` already sends rule updates for nodes and sections.                                     | Reuse it, preserving the distinction between tree and compatible flat payloads. Extend mapping only against verified contracts.                                                                             |
| Graph reads        | `graph-view.service.ts` already requests roadmap/course graph routes through `HttpGenericService.resource()`.                             | Reuse the service and selected roadmap context. Its graph DTO has nodes/edges/layout, not the complete proposed rule AST. Fetch authoritative rule detail through existing supported resources when needed. |
| Hierarchy          | Sections already expose recursive `subsections` and `parentSectionId`.                                                                    | Preserve this hierarchy; resolve missing graphical `parentId` mapping rather than inventing a parallel hierarchy.                                                                                           |
| Candidate ordering | `domain/unlock-rules.ts` and `domain/requirement-picker.ts` still restrict candidates by prior position or unit.                          | Remove ordering as an eligibility condition. Traverse the permitted hierarchy and validate semantic constraints.                                                                                            |
| Movement           | `roadmap.store.ts` still prunes incompatible prerequisites during some reorder/move operations.                                           | Replace automatic unlinking with preflight validation and atomic rejection of incompatible movement. Coordinate server semantics.                                                                           |
| Relations          | `generic-graph.models.ts` already defines a five-type catalog and connection validation; the adapter has informational relationship CRUD. | Reuse catalog and CRUD, add structured rejection reasons, distinguish relation-type policy, and preserve parallel edge identity.                                                                            |
| Graph UI           | Course map has a custom SVG implementation and minimap. Installed UI kit 0.12.0 has no exported `GenericNodeGraph`.                       | Add the reusable graph capability through the institutional UI kit process; do not assume it can already be imported or create a duplicate local generic component.                                         |
| Selection          | Teacher roadmap selection already retains course and roadmap IDs and supports alternate roadmaps.                                         | Keep those identities distinct and preserve selection through read/save/refetch.                                                                                                                            |

## Binding domain decisions

### Available graph foundation

The installed kit does export `GenericCurriculumGraph`, added through UI-kit issue #189. It provides positioned nodes, directed edges, selection, connect/rejection events, keyboard navigation, pan, zoom, and a minimap. Use it as the existing foundation when assessing the implementation. Its current public API has no nested containers, stable selectable edge IDs, parallel relationship types, node-move output, or projected node templates. Extend the shared library for those gaps; do not assume the absence of `GenericNodeGraph` means no graph component exists.

### R01 — Rules remain authoritative

A rule has a typed owner, a root AND/OR group, child groups or leaves, optional XP at each supported group, and stable operand identity. A leaf points to a node or section. Graph arrows are derived from those leaves with the owner as target. Informational edges have separate identity and never satisfy a prerequisite.

All edits must preserve operator nesting, thresholds, reference kinds, and identities across clone, validation, serialization, save, reload, and undo/discard. Missing XP and explicit zero are distinct persisted representations even when both impose no positive threshold. Never use truthiness to discard zero. Keep current flat serialization only when the expression is provably representable without changing its meaning.

The portable model is an integration proposal. Existing wire contracts must not be replaced with fictional endpoint names, envelopes, fields, or capability discovery routes. Unsupported expressions remain recoverable drafts or read-only with a clear explanation; they must not be reported as saved.

### R02 — Prerequisite eligibility and cycles

Candidate eligibility is independent of canvas position and pedagogical display order. Exclude the owner from the candidate collection. Reject self-reference, an optional prerequisite, START/END as prerequisites, forbidden ancestor/containment dependencies, incompatible visibility or roadmap scope, and any dependency cycle. Validate node/section combinations using typed identities; do not retain a blanket mixed-kind prohibition solely because an old generic connection validator has one. Production mixed references require confirmed server support.

Validation returns a stable primary reason plus all applicable reasons, suitable for translated disabled-state explanations and keyboard/screen-reader access. The same pure validator serves drag-connect, picker, wizard, and save. Candidate changes cannot bypass validation at the final mutation boundary.

Persisted references that become invalid remain visible and removable. They may not be added again while invalid. Missing referenced elements must be represented as unresolved references, not silently removed during mapping. Dependency cycle detection includes the effects of section completion/containment; informational-only cycles do not imply a prerequisite cycle.

### R03 — CONTENT and Gate semantics

Follow DEC-023 in [prerequisite-gate-policy.md](prerequisite-gate-policy.md): reading content can satisfy an explicit CONTENT prerequisite; completing a challenge can satisfy its explicit prerequisite. Do not reintroduce the old unconditional CONTENT rejection described in the historical backend handoff. D is ineligible because it is optional, not because its type is CONTENT.

`mandatory` adds no implicit prerequisite, although mandatory nodes still affect unit completion. Unread unrelated mandatory content must not block an unrelated challenge. Keep access, unit completion, and Gate attempt checks distinct; `no_lives` alone does not hide an otherwise accessible node. UNIT/EXAM satisfaction and recursive section completion still require verified server semantics; the editor must not manufacture completion events.

### R04 — XP context

The existing product supports multiple roadmaps and `xpMode: COURSE | ROADMAP`. Use the selected roadmap's configured mode and the authoritative server total for that scope. Never assume every threshold is evaluated against cohort XP. XP is not spent on unlocking and is not the lives balance.

Evaluate a supported group as `thresholdSatisfied AND operandsSatisfied`; OR applies to its operands, not to the group's own threshold. The target behavior retains a group containing only meaningful XP and prunes an empty group with no effective requirement. Current nesting/empty-group restrictions must be explicitly reconciled before production writes. A frontend preview is not an access authorization decision.

### R05 — No destructive movement side effects

Dragging changes coordinates only. Crossing a group boundary does not reparent a node. Reordering changes display order only. Changing unit is an explicit command. For a semantic move, compute the proposed state, validate all affected dependencies and containment, and either commit the entire permitted change or reject it with reasons. Do not unlink, flatten, or normalize away dependencies as a side effect. Failed position persistence restores confirmed coordinates while retaining useful selection context.

### R06 — Selection and batch prerequisites

Keep active owner, active rule group, graph selection, keyboard focus, and candidate batch selection separate. Opening the picker fixes its owner; clicking candidates never changes that owner. Unit title activation and expand/collapse are different interactions. Filtering or collapsing does not edit the AST.

The picker supports multiple selections across eligible units/subsections, visible rejection reasons, and explicit apply modes: add to the active group, wrap in a new AND subgroup, or wrap in a new OR subgroup. Revalidate the whole batch against the latest draft and apply all-or-nothing. Cancel changes neither the draft nor persisted state. Keep a deterministic order and deduplicate references according to the domain policy without merging distinct relationship types.

### R07 — Drafts and persistence

Rule edits, including REQUIRES connect/delete, change the owner's draft. “Guardar regla” commits that draft after validation and a confirmed server response. Informational relation creation uses “Agregar relación” and its own supported command. Clearly distinguish unsaved, saving, saved, failed, and incompatible-contract states. Disable duplicate submission while the same command is pending.

On owner change, navigation, or closing a dirty editor, provide save/discard/stay behavior using institutional components. Failure preserves the recoverable draft. Reconcile server IDs and refetch without losing valid active context. If the owner was deleted or permissions changed, close write access and explain how to recover the draft. Handle conflicts explicitly rather than overwriting newer work or pretending a 409 succeeded. Do not fabricate revision headers unsupported by the API.

### R08 — Relationship presentation

Use the existing closed relation catalog. Render direction, line style, labels, visibility, and selection without relying on color alone. Allow prerequisite and informational edges between the same elements as distinct selectable objects. An undirected relationship must not imply prerequisite direction. Hide/filter affects presentation only; it does not delete an edge or alter a rule. Hidden data must follow actual teacher/student authorization, not only client-side styling.

## Screen and interaction requirements

The handoff specifies dimensions, colors as visual references, typography, node contents, selected states, side-panel tabs, connectors, minimap, zoom controls, and responsive behavior. Implement those through available UI-kit tokens and components. Numeric reference colors and fonts in embedded HTML are not permission to hardcode feature styles or bypass token checks.

Use the wide reference at 1024 px useful width with an approximately 310 px contextual panel; preserve the documented narrow-width stacked arrangement. The exported HTML wrapper's 736 px iframe limit is not the product's desktop width. Compare the six-node fixture at both sizes before adding more data. Large/long labels, nested collapsed groups, parallel edges, and 150-node graphs must remain operable.

Support select/connect modes, drag coordinates, pan, bounded zoom, fit view, minimap navigation, collapse/expand, keyboard selection and equivalent connection commands. Fit view must include relevant content and avoid resetting the user's view on every render. Layout uses stable IDs, valid zero coordinates, and deterministic fallback positions; it must not overwrite manual coordinates when unrelated data changes.

No action may require drag, hover, color perception, or a pointer exclusively. Maintain visible focus, translated labels for icon controls, meaningful announcements, accessible relationship lists/alternatives, reduced motion, and usable reflow at 200% zoom. Respect WCAG 2.2 AA and the repository accessibility skill. The HTML prototype does not satisfy all of these requirements by itself.

## Repository implementation boundaries

- Read `docs/design/SKILL.md` and its applicable companion skills before UI implementation. SkillHub was unavailable during this documentation pass; it must be checked again when available. This document does not claim those unavailable institutional resources were consulted.
- Use feature containers in `pages/`, presentational components in `ui/`, domain functions in the existing domain layer, and stores/services/models in `data-access/`. Preserve route ownership and the existing requirements route; do not duplicate pages in `app.routes.ts`.
- Angular components remain standalone, OnPush, zoneless, and signal-based with `readonly` declarations and `inject()`. Use `httpResource`/the shared resource wrapper for queries and shared HTTP mutations for commands. No direct absolute backend URLs.
- Import generic components only from `@2026-p4-fe/ui`. Before implementing a missing graph capability, follow the UI-kit issue workflow and agreed library ownership. No package or graph-library choice is approved by this documentation alone.
- Use `I18nPort` and the `t` pipe with matching `es.json`/`en.json` entries. Keep source names and comments in English; preserve the specified Spanish product labels as translated copy. Backend detail/title fields must not be displayed directly.
- Preserve Courses ownership of course section management and the existing multiple-roadmap routes. Do not merge independent course CRUD into this screen as incidental scope expansion.
- Keep prototype host APIs, embedded sandbox HTML, mock saves, and demo fixtures outside the production data path. If the reference HTML is extracted for inspection, preserve its sandbox and CSP and treat its contents as untrusted data.

## Delivery sequence and acceptance

1. Establish actual contract capabilities and add shared-domain regression tests. Include current supported behavior before extending it. Document missing wire identity, mixed types, deeper nesting, XP-only groups, layout and concurrency support explicitly.
2. Implement the picker and batch workflow against the shared domain model. Verify invalid saved references can be removed and order does not determine eligibility.
3. Replace destructive reorder/move cleanup with validated transactions. Verify dependencies remain identical after permitted coordinate/order changes and incompatible reparenting is rejected.
4. Deliver the generic graph rendering contract through the UI kit and integrate the teacher page with the existing adapter/store. Reproduce the fixture before expanding scope.
5. Connect existing node/unit/subsection editing entry points and insert “Prerrequisitos” before “Revisión” in the creation flow, without duplicating rule logic.
6. Validate persistence, permissions, conflict recovery, keyboard interaction, screen readers, zoom, reduced motion, performance, and visual fidelity. Report unsupported production capabilities as incomplete integration.

Use all U/I/E and T acceptance cases plus the traceability matrix in the handoff. In addition, the following repository-specific regressions are mandatory:

| ID      | Acceptance evidence                                                                                                                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| REPO-01 | Existing shallow AND/OR/minXp saves continue to round-trip; unsupported deep or typed trees are never flattened silently.             |
| REPO-02 | An explicit eligible CONTENT leaf unlocks after reading under DEC-023; unrelated unread mandatory content does not block a challenge. |
| REPO-03 | COURSE and ROADMAP XP modes resolve the correct selected context, including two roadmaps in the same course.                          |
| REPO-04 | Moving/reordering a prerequisite after its dependent does not remove the rule or emit a success message about unlinking.              |
| REPO-05 | A semantic move that would violate containment preserves both membership and rules on rejection.                                      |
| REPO-06 | Section owner activation does not collapse it; collapsing does not change active owner or the saved AST.                              |
| REPO-07 | A+B batch addition changes only the chosen owner's active group; invalid batches produce no partial edit.                             |
| REPO-08 | The graph service and rule resource are reconciled without treating projected edges as a lossless rule response.                      |
| REPO-09 | Mock mode is visibly distinct; a successful local edit cannot be announced as persisted to the service.                               |

For the documentation change, validate Markdown formatting, local links, embedded references, and `npm run verify`. For future implementation, run the applicable domain/component tests and required quality gates. Never run a local `ng build`, skip hooks, or mark a PR ready without the repository's required CI checks. Documentation being merged does not satisfy implementation acceptance.
