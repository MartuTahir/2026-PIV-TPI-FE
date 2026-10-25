import type {
  Activity,
  CatalogRelationType,
  Connection,
  NodeType,
  RoadmapRelation,
  RuleGroup,
  Section,
} from '../data-access/roadmap/roadmap.models';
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

/** Horizontal distance between node centres of one unit row, in graph units. */
export const EDITOR_COLUMN_GAP = 210;
/** Vertical distance between unit rows, in graph units. */
export const EDITOR_ROW_GAP = 150;
const ORIGIN_X = 110;
const ORIGIN_Y = 70;

/** A learning node as the editor draws and lists it. */
export interface EditorNode {
  readonly id: string;
  readonly name: string;
  readonly unitId: string;
  readonly unitName: string;
  readonly type?: NodeType;
  readonly mandatory: boolean;
  /** Centre of the node in graph units: a deterministic fallback, one row per unit. */
  readonly x: number;
  readonly y: number;
}

/**
 * Every editable node, unit by unit (subsections included once each), laid out in one row per unit
 * in display order. The layout depends only on ids and order, so unrelated data never moves a node.
 * Saved canvas coordinates are not used: the wire cannot tell a saved zero from a missing one.
 */
export function editorNodesOf(sections: readonly Section[]): EditorNode[] {
  const units = [
    ...new Map(withSubsections(sections).map(section => [section.id, section])).values(),
  ];
  return units.flatMap((unit, row) =>
    unit.activities.filter(isEditableActivity).map((activity, column) => ({
      id: activity.id,
      name: activity.name,
      unitId: unit.id,
      unitName: unit.name,
      type: activity.type,
      mandatory: activity.isMandatory,
      x: ORIGIN_X + column * EDITOR_COLUMN_GAP,
      y: ORIGIN_Y + row * EDITOR_ROW_GAP,
    })),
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
