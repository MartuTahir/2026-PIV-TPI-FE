# Prerequisites screen

`teacher/course/:id/requirements?owner=section|node&id=…&returnUrl=…` answers one question: what must the student complete before entering this unit (or node)? It opens from the [learning map inspector](learning-map-inspector.md) and the course map as a secondary workspace and returns to `returnUrl`. The screen is a **selector of what is needed to continue, not an editor of a logical expression**: the rule tree still exists underneath (`RequirementDraft`), but the normal flow is check units, pick «Todas» or «Cualquiera», optionally ask for XP, save. Groups such as `A y (B o C)` live behind «Combinar condiciones», in a modal of their own.

## Índice

- [Normal flow](#normal-flow)
- [Candidate list](#candidate-list)
- [Access settings](#access-settings)
- [Combine conditions](#combine-conditions)
- [Saving and leaving](#saving-and-leaving)
- [Casos borde](#casos-borde)
- [Relacionado](#relacionado)

## Normal flow

```mermaid
flowchart LR
    Enter[Enter from the map] --> Find[Search or filter]
    Find --> Check[Check units]
    Check --> Mode{2 or more?}
    Mode -- yes --> Match[Todas / Cualquiera]
    Mode -- no --> Xp
    Match --> Xp[Optional + XP mínimo]
    Xp --> Save[Guardar y volver]
```

Selecting, exploring and configuring are separate actions on purpose: a click on a row checks it, the chevron at its end only unfolds its contents, and the settings live in the right panel.

## Candidate list

| Element     | Behaviour                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Owner       | Not listed: the heading already names it and it can never require itself                                                                  |
| Search      | «Buscar unidad…», case and accent insensitive                                                                                             |
| Filter      | Todas / Disponibles / Seleccionadas (with the count); Seleccionadas replaces a second list of picks                                       |
| Row         | Check box, biome icon on a soft accent, name, «N nodos»; about 56 px; checking changes only its state                                     |
| Refused row | Disabled, a blocked mark in the box, a short reason («Crearía una dependencia circular») and an info button with the full one             |
| Chevron     | Unfolds the unit's nodes under the same row, one unit at a time: «name · type», and a lock with the count when the node has prerequisites |

Eligibility comes from `requirementCanvasOf` and the shared [prerequisite policy](../../src/app/features/roadmap/domain/prerequisite-policy.ts): containment and cycles refuse a unit; display order never does. For a node owner the rows are nodes with «Tipo · Unidad» and a unit filter is added.

## Access settings

The panel has no «Automáticamente / Con prerrequisitos» question: the state is inferred from what is checked.

| What is checked | Panel                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Nothing, no XP  | «Sin prerrequisitos · La unidad estará disponible automáticamente.»                                                            |
| One unit        | «Requiere Unidad 2»; no Todas/Cualquiera, both would mean the same                                                             |
| Two or more     | «¿Qué debe completar?» Todas / Cualquiera; «Requiere las 3 unidades seleccionadas» or «Requiere cualquiera de las 3 unidades»  |
| XP              | «+ XP mínimo» shows the field with a remove button; a saved minimum shows it from the start                                    |
| Groups          | «Regla combinada», the rule in words («Debe completar: Unidad 2 y una de estas: Unidad 3 o Unidad 4») and «Editar combinación» |

«Combinar condiciones» appears only from three picks on, or when the saved rule already combines groups; with fewer there is nothing worth combining.

## Combine conditions

A wide `GenericModal` that works on a copy of the draft (`combo`): «Cancelar» drops it, «Aplicar regla» writes it to the screen's draft, which still needs «Guardar y volver».

| Column | Content                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left   | What the main rule asks (Todas / Cualquiera); «Dónde va cada elemento»: each pick with a select «Regla principal / Grupo N»; the groups with their own Todas / Cualquiera, members and remove; «+ Crear grupo» |
| Right  | «Así queda»: «Debe completar TODAS:» and the picks, with each group indented as «Cualquiera de:»                                                                                                               |

Moving an element is remove then add through `applyCandidateBatch`, so the policy is checked again; a group that loses its last member disappears.

## Saving and leaving

| Action                             | Effect                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| «Guardar y volver» with changes    | Saves with `saveUnitRules` (unit) or `saveRules` (node), then returns with `requirementsUpdated` in the query |
| «Guardar y volver» without changes | Returns without a request                                                                                     |
| «Descartar»                        | Back to the saved rule, the XP field and any pending combination included                                     |
| «Cancelar»                         | Returns without saving                                                                                        |

The footer reads «Guardado» or «Cambios sin guardar». A change counts only when what would be saved differs (`dirty` compares `draftToRule` of both), so checking and unchecking the same unit does not mark the screen as changed.

## Casos borde

| Situation                                 | Behaviour                                                    |
| ----------------------------------------- | ------------------------------------------------------------ |
| Saved prerequisite the policy now refuses | Stays checked and marked; the save waits until it is removed |
| Minimum XP that is not a whole number     | Inline error; the save stops                                 |
| Subgroup minimum XP                       | Kept when saving; not editable on this screen                |
| Owner not in the roadmap anymore          | «No se encontró el elemento» with a way back                 |
| `returnUrl` to another site               | Ignored; falls back to the course map (`isInternalUrl`)      |

## Relacionado

- [learning-map-inspector.md](learning-map-inspector.md) — the «Configurar prerrequisitos» entry and the node rule editor that shares the draft model
- [learning-map-editor.md](learning-map-editor.md) — the map this screen returns to
- [graph-editor-implementation-status.md](graph-editor-implementation-status.md) — pending tests of this screen
