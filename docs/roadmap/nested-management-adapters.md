# Managing units, zones, and nodes through the adapters

Root units belong to `Roadmap.sections`. Zones belong to `subsections` and may contain
other zones. Editing, moving, and reordering preserve node and section identities.
Looking up a nested zone must not turn it into a root unit.

## Operations and scope

| Operation                | Behavior                                                                       |
| ------------------------ | ------------------------------------------------------------------------------ |
| Edit a node              | Locate its owning section at any depth.                                        |
| Move to another section  | Find the origin across the tree and append to the destination.                 |
| Move to the same section | Preserve order and avoid duplicates.                                           |
| Missing destination      | Return 404 before detaching the node from its origin.                          |
| Reorder nodes            | Update the array and keep consecutive `sortOrder` values.                      |
| Reorder zones            | Operate on siblings under the same parent, leaving root units unchanged.       |
| Informative relations    | Recognize deep nodes and zones while keeping node and section levels separate. |
| Legacy mock data         | Fill missing coordinates at any depth without replacing existing coordinates.  |

`InMemoryRoadmapAdapter` uses `withSubsections` to traverse the hierarchy. Its local
data is for development and tests. It does not demonstrate deployed Courses, Motor,
or Accounting behavior and is not the source of truth in production.

The HTTP adapter also locates a zone's siblings before calculating its up/down move.
Its replacement request preserves the required metadata, including the biome and
availability window. This change adds no routes or permissions.

## Verification

`in-memory-roadmap.adapter.nested-management.spec.ts` covers editing, moves between
levels, invalid destinations, persisted ordering, relations, coordinate migration,
and prerequisite connection removal. The fixture includes two nested zone levels.
Existing adapter and create-with-rule specs cover compatibility with other operations.
The HTTP spec covers deep-zone moves in both directions without losing metadata.

These tests do not replace backend validation, the repository verification commands,
or checks against deployed services. This change adds no visual elements.
