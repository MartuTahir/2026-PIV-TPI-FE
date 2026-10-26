import type {
  Activity,
  CatalogRelationType,
  Connection,
  NodeType,
  RoadmapRelation,
  RuleGroup,
  Section,
} from '../data-access/roadmap/roadmap.models';
import type { Biome } from '../data-access/roadmap/biomes';
import {
  isEditableActivity,
  prerequisiteModeOf,
  withSubsections,
} from '../data-access/roadmap/roadmap.models';
import { combinedRuleOf, flatRule, ruleLeaves } from './rule-tree';
import { prerequisitesOf } from './unlock-rules';

/**
 * Projection of the roadmap for the unified graph editor. The rule tree stays authoritative: the
 * `requires` relations below are derived from each node's saved rule, never the other way round,
 * and informational relations keep their own identity and never satisfy a prerequisite.
 */

/** Horizontal distance between node centres of one row, in graph units. */
export const EDITOR_COLUMN_GAP = 200;
/** Vertical distance between two rows of the same unit, in graph units. */
export const EDITOR_ROW_GAP = 90;
/** Extra space between two units, so each unit reads as its own band. */
export const EDITOR_UNIT_GAP = 70;
/**
 * Nodes per row. The graph scales its whole content to the available width, so a long unit in a
 * single row shrinks every node until it is unreadable; wrapping keeps the drawing near 1:1.
 */
export const EDITOR_COLUMNS = 5;
const ORIGIN_X = 110;
const ORIGIN_Y = 60;

/** A learning node as the editor draws and lists it. */
export interface EditorNode {
  readonly id: string;
  readonly name: string;
  readonly unitId: string;
  readonly unitName: string;
  readonly type?: NodeType;
  readonly mandatory: boolean;
  /** Centre of the node in graph units: a deterministic band per unit, wrapped every few nodes. */
  readonly x: number;
  readonly y: number;
}

/**
 * Every editable node, unit by unit (subsections included once each), laid out as one band per
 * unit in display order, wrapped every {@link EDITOR_COLUMNS} nodes. The layout depends only on ids and order, so unrelated data never moves a node.
 * Saved canvas coordinates are not used: the wire cannot tell a saved zero from a missing one.
 */
export function editorNodesOf(sections: readonly Section[]): EditorNode[] {
  const units = [
    ...new Map(withSubsections(sections).map(section => [section.id, section])).values(),
  ];
  let top = ORIGIN_Y;
  return units.flatMap(unit => {
    const nodes = unit.activities.filter(isEditableActivity);
    const bandTop = top;
    const rows = Math.max(1, Math.ceil(nodes.length / EDITOR_COLUMNS));
    top += rows * EDITOR_ROW_GAP + EDITOR_UNIT_GAP;
    return nodes.map((activity, index) => ({
      id: activity.id,
      name: activity.name,
      unitId: unit.id,
      unitName: unit.name,
      type: activity.type,
      mandatory: activity.isMandatory,
      x: ORIGIN_X + (index % EDITOR_COLUMNS) * EDITOR_COLUMN_GAP,
      y: bandTop + Math.floor(index / EDITOR_COLUMNS) * EDITOR_ROW_GAP,
    }));
  });
}

/** A unit or subsection as the learning map draws it: a band, even when it has no nodes yet. */
export interface EditorUnit {
  readonly id: string;
  readonly name: string;
  /** Stored biome, which gives the region its icon and accent. */
  readonly biome?: Biome;
  /** Editable nodes of the unit, in display order. */
  readonly nodeIds: readonly string[];
}

/** Every unit and subsection once, in display order, empty ones included. */
export function editorUnitsOf(sections: readonly Section[]): EditorUnit[] {
  return [...new Map(withSubsections(sections).map(section => [section.id, section])).values()].map(
    unit => ({
      id: unit.id,
      name: unit.name,
      biome: unit.biome,
      nodeIds: unit.activities.filter(isEditableActivity).map(activity => activity.id),
    }),
  );
}

/** The saved rule of a node: its tree when it has one, else its flat mode plus legacy edges. */
export function savedNodeRuleOf(node: Activity, connections: readonly Connection[]): RuleGroup {
  return (
    combinedRuleOf(node) ??
    flatRule(prerequisiteModeOf(node), prerequisitesOf(connections, node.id))
  );
}

export type EditorRelationKind = 'requires' | 'info';

/** One drawn relation. `requires` ones point from the prerequisite to the node that needs it. */
export interface EditorRelation {
  /** Stable identity: parallel relations of different types between the same pair stay apart. */
  readonly key: string;
  readonly kind: EditorRelationKind;
  readonly type: CatalogRelationType;
  readonly sourceId: string;
  readonly targetId: string;
  /** Own label of an informational relation; absent means the translated name of its type. */
  readonly label?: string | null;
  /** Whether the student sees it; the teacher view can still draw a hidden one. */
  readonly visible: boolean;
  /** Persisted id of an informational relation, for editing or removing exactly that one. */
  readonly relationId?: string;
}

/**
 * Prerequisite relations derived from each node's saved rule, then the informational node
 * relations of the roadmap. A relation whose endpoints are not editable nodes is left out of the
 * drawing (section-level relations belong to the unit editor).
 */
export function editorRelationsOf(
  sections: readonly Section[],
  connections: readonly Connection[],
  relations: readonly RoadmapRelation[] = [],
): EditorRelation[] {
  const all = withSubsections(sections).flatMap(section => section.activities);
  const editable = new Map(all.filter(isEditableActivity).map(node => [node.id, node]));
  const requires = [...editable.values()].flatMap(owner =>
    ruleLeaves(savedNodeRuleOf(owner, connections))
      .filter(id => editable.has(id))
      .map<EditorRelation>(id => ({
        key: `REQUIRES:${id}->${owner.id}`,
        kind: 'requires',
        type: 'REQUIRES',
        sourceId: id,
        targetId: owner.id,
        visible: true,
      })),
  );
  const informational = relations
    .filter(
      relation =>
        relation.relationType !== 'REQUIRES' &&
        relation.element !== 'section' &&
        editable.has(relation.sourceId) &&
        editable.has(relation.targetId),
    )
    .map<EditorRelation>(relation => ({
      key: `${relation.relationType}:${relation.id}`,
      kind: 'info',
      type: relation.relationType,
      sourceId: relation.sourceId,
      targetId: relation.targetId,
      label: relation.label,
      visible: relation.visible,
      relationId: relation.id,
    }));
  return [...requires, ...informational];
}

/** Presentation filter of the toolbar: it never edits a rule, a relation or its visibility. */
export type EditorRelationFilter = 'all' | 'requires' | 'info';

export function visibleEditorRelations(
  relations: readonly EditorRelation[],
  filter: EditorRelationFilter,
  showHidden: boolean,
): EditorRelation[] {
  return relations.filter(
    relation => (filter === 'all' || relation.kind === filter) && (showHidden || relation.visible),
  );
}

/**
 * Directed pairs the current graph component can draw. It has no typed or parallel edges, so two
 * relations between the same pair collapse into one line here; the relation list keeps both.
 */
export function editorGraphEdgesOf(
  relations: readonly EditorRelation[],
): { from: string; to: string }[] {
  const seen = new Set<string>();
  return relations.flatMap(relation => {
    const pair = `${relation.sourceId}->${relation.targetId}`;
    if (seen.has(pair)) return [];
    seen.add(pair);
    return [{ from: relation.sourceId, to: relation.targetId }];
  });
}
