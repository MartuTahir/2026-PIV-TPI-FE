# Learning map inspector

The inspector is the right column of the [learning map editor](learning-map-editor.md): one compact work panel that changes with what is selected (a node, a relation, a unit, or a relation being created). It is designed as an **inspector, not a settings screen**: fixed head, one scrolling body, fixed footer, short labels, buttons that never wrap, and help moved to tooltips or focus. Every edit lands in a **per-node draft** first, so changing the selection never loses work and nothing reaches the backend until the teacher presses «Guardar».

## Índice

- [Views](#views)
- [Components](#components)
- [Node view](#node-view)
- [Unlock tab](#unlock-tab)
- [Add requirement popover](#add-requirement-popover)
- [Relation view](#relation-view)
- [Drafts and saving](#drafts-and-saving)
- [Casos borde](#casos-borde)
- [Relacionado](#relacionado)

## Views

The panel picks its view in this order: pending relation in the inspector, selected relation, selected unit, selected node, empty.

| View         | Opens when                                   | Main actions                                    |
| ------------ | -------------------------------------------- | ----------------------------------------------- |
| New relation | «Más opciones…» in the drop picker           | Type, «Cancelar», «Crear»                       |
| Relation     | An arrow on the map or a row of «Conexiones» | «Eliminar relación», «Editar regla», «Deshacer» |
| Unit         | The name of a region                         | «Configurar prerrequisitos»                     |
| Node         | A card                                       | Tabs «Datos» and «Desbloqueo», footer «Guardar» |

Secondary views (relation, unit) start with a back arrow; the top-right button only folds the inspector away.

## Components

`GraphEditorPageComponent` is the container: it keeps the store, the per-node drafts, stashes and save states, the policy calls (`prerequisitePolicy`, `validateRule`, the draft helpers), the announcements, focus and routing. Each view below is a presentational component under `src/app/features/roadmap/ui/`: it gets everything through `input()` and emits intents through `output()`, with no store or service of its own.

| Component                        | Owns                                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-pending-relation-inspector` | «Nueva relación»: both ends, the type select (refused types disabled), the refusal reason and the last failure, «Cancelar» and «Crear»                   |
| `app-relation-inspector`         | The relation flow (origin, type, destination), the informational label and visibility, «Eliminar relación», the pending removal with «Deshacer», Escape  |
| `app-node-inspector`             | The node view: head and status line, «Datos» and «Desbloqueo» (Automático / Con requisitos, Todos / Cualquiera, optional XP, rows), and the fixed footer |
| `app-requirement-popover`        | «+ Agregar»: the `GenericPopover` with search, «Unidad» filter, candidate rows with their refusal reasons, «+ Crear grupo» and «Listo»                   |
| `app-node-connections`           | The folded «Conexiones» list (Entrantes, Salientes); the page projects it into the node view's head                                                      |

The popover lives inside `app-node-inspector`, which passes its inputs and outputs through. The unit view and the quick type picker on the map stay in the page template. The only state a view keeps is the focus of the XP field, so its help shows while focused.

## Node view

```mermaid
flowchart TB
    Head[Head: name, type and unit, status line, Conexiones toggle] --> Tabs[Datos / Desbloqueo]
    Tabs --> Body[Scrolling body]
    Body --> Foot[Footer: status, Descartar, Guardar]
```

| Zone       | Content                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Head       | Name; «Desafío práctico · Unidad 12»; one status line («Se desbloquea automáticamente», or lock + «2 requisitos · Todos · ≥ 100 XP», with the whole rule in its tooltip) |
| Conexiones | Folded by default; Entrantes and Salientes as one-line rows (arrow, other node, type), the full sentence for screen readers, internal scroll after about six rows        |
| Datos      | Name (3 to 80 characters) and «Obligatorio para completar la unidad», with the rule behind it in a tooltip                                                               |
| Desbloqueo | See [Unlock tab](#unlock-tab)                                                                                                                                            |
| Footer     | «Guardado» or «Sin guardar» with a dot; «Descartar» only when there are changes; «Guardar» for the open tab                                                              |

A tab with unsaved changes shows a dot in its label, so a change is not forgotten behind the other tab.

## Unlock tab

The tab asks the questions in the order a teacher thinks about them:

1. «¿Cómo se desbloquea?»: Automático or Con requisitos. Automático shows nothing else.
2. «Cumplimiento»: Todos or Cualquiera (AND or OR in the tooltip, never in the label).
3. «XP mínimo · Opcional»: placeholder «Sin mínimo», help only while focused.
4. «REQUISITOS» with «+ Agregar»: one-line rows with ×, three visible and «+ N más».
5. «Configurar prerrequisitos»: the unit's own rule, on the [prerequisites screen](prerequisites-screen.md).

The choice is inferred, not stored: a draft that requires something always reads «Con requisitos» (`unlockChoice`). Choosing Automático empties the draft as an unsaved, discardable change and keeps what it had (`stashedDraft`), so going back to Con requisitos before saving restores it.

When the rule has subgroups, a «Grupo de requisitos» select appears and the rows include the subgroups; a row opens its group.

## Add requirement popover

«+ Agregar» opens a `GenericPopover` (540 px, capped by the viewport) instead of an inline section, so the inspector never jumps in size.

| Part           | Behaviour                                                                                                                                                |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search         | Case and accent insensitive over name, type and unit                                                                                                     |
| Unidad         | Filters the results; «Todas las unidades» by default                                                                                                     |
| Results        | Rows «name / Tipo · Unidad», 30 at most with «refiná la búsqueda»; addable first, then «Ya está en la regla», then refused ones with the policy's reason |
| Click on a row | Adds it to the active group at once; the popover stays open                                                                                              |
| Footer         | «+ Crear grupo» (an empty «Cualquiera» subgroup) and «Listo»                                                                                             |

Candidates come from `requirementCanvasOf` and the shared [prerequisite policy](../../src/app/features/roadmap/domain/prerequisite-policy.ts): display order never decides; cycles, optional nodes and boundaries do.

## Relation view

The relation is drawn as a flow: ORIGEN, a short line with the type badge and an arrow, DESTINO. For a REQUIRES relation the origin is the node that owns the rule and the destination its prerequisite; on the map the arrow points the other way (prerequisite to dependent). Names are truncated with their full text in a tooltip and appear only once.

```mermaid
stateDiagram-v2
    [*] --> InRule: relation in the target's draft
    InRule --> PendingRemoval: Eliminar relación
    PendingRemoval --> InRule: Deshacer
    PendingRemoval --> [*]: Guardar on the rule
```

| State           | Text                                                                                         | Actions                                  |
| --------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| In the rule     | «Esta relación forma parte de la regla de desbloqueo del nodo de origen.»                    | «Eliminar relación», «Editar regla»      |
| Pending removal | «Pendiente de eliminación: la relación se eliminará cuando guardes los cambios de la regla.» | «Deshacer», «Editar regla»               |
| Informational   | «Relación informativa: no bloquea el acceso.», label and visibility                          | «Eliminar relación» (confirm), «Guardar» |

«Deshacer» puts back the exact draft from before the removal (`beforeRemoval`), subgroup included.

## Drafts and saving

| Rule                                                        | Where                                |
| ----------------------------------------------------------- | ------------------------------------ |
| One draft per node, kept while selecting others             | `drafts` signal in the page          |
| A draft equal to the saved rule is dropped                  | `commit` compares `draftKey` of both |
| Only a confirmed save clears a draft; a failure keeps it    | `save`                               |
| Invalid saved prerequisites stay visible and block the save | `invalidDraftLeafIds`                |
| Leaving with drafts asks to discard or stay                 | `unsavedChangesGuard` + `canLeave`   |

> REQUIRES arrows are derived from saved rules. A relation created or removed on the map is only a draft change until «Guardar»; informational relations, on the other hand, are saved immediately with their own commands.

## Casos borde

| Situation                                       | Behaviour                                                            |
| ----------------------------------------------- | -------------------------------------------------------------------- |
| Removing the last requirement in Con requisitos | Stays in Con requisitos (`edit` sets the intent)                     |
| Undo after more edits to the same rule          | Restores the draft from before the removal, dropping the later edits |
| Datos changes and leaving the page              | Not guarded; only rule drafts are                                    |
| Other nodes with unsaved drafts                 | Listed in the tooltip of the footer status                           |

## Relacionado

- [learning-map-editor.md](learning-map-editor.md) — the map, relate mode and the quick type picker that feeds this panel
- [prerequisites-screen.md](prerequisites-screen.md) — where «Configurar prerrequisitos» leads
- [prerequisite-gate-policy.md](prerequisite-gate-policy.md) — how the backend decides that a node opens once its rule is met
- [graph-editor-implementation-status.md](graph-editor-implementation-status.md) — pending work and test debt
