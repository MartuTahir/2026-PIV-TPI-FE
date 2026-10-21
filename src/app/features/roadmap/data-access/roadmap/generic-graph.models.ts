import type { Activity, Connection, Section } from './roadmap.models';

/**
 * Catalog relation types defined by DEC-018 and the Neo4j graph model (HU-58, HU-59, HU-65).
 */
export type CatalogRelationType =
  'REQUIRES' | 'RECOMMENDS' | 'BELONGS_TO' | 'PART_OF' | 'RELATED_TO';

/** Line styles supported by GenericNodeGraph. */
export type GraphEdgeLineStyle = 'solid' | 'dashed' | 'dotted';

/** Visual variants supported by GenericNodeGraph for nodes and edges. */
export type GraphVisualVariant = 'default' | 'accent' | 'success' | 'danger' | 'muted';

/**
 * Node contract for GenericNodeGraph (UI Kit specification).
 */
export interface GenericGraphNode {
  id: string;
  label: string;
  x?: number | null;
  y?: number | null;
  groupId?: string | null;
  variant?: GraphVisualVariant;
  icon?: string;
  disabled?: boolean;
}

/**
 * Group contract for GenericNodeGraph (UI Kit specification).
 * Groups represent sections and subsections that contain nodes and can be collapsed.
 */
export interface GenericGraphGroup {
  id: string;
  label: string;
  parentId?: string | null;
  collapsed?: boolean;
}

/**
 * Edge contract for GenericNodeGraph (UI Kit specification).
 * Represents catalog connections with label, lineStyle, direction, and variant.
 */
export interface GenericGraphEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  lineStyle?: GraphEdgeLineStyle;
  directed?: boolean;
  variant?: GraphVisualVariant;
  relationType?: CatalogRelationType;
}

/** Event payload emitted when a node has finished being dragged/moved. */
export interface GraphNodeMovedEvent {
  id: string;
  x: number;
  y: number;
}

/** Event payload emitted when an edge connection is requested between two nodes. */
export interface GraphEdgeCreateEvent {
  source: string;
  target: string;
  relationType?: CatalogRelationType;
}

/** Event payload emitted when a group is toggled (collapsed or expanded). */
export interface GraphGroupToggleEvent {
  id: string;
  collapsed: boolean;
}

/** Default translation keys for each catalog relation type. */
export const CATALOG_RELATION_LABEL_KEY: Record<CatalogRelationType, string> = {
  REQUIRES: 'courseMap.edgeTypes.REQUIRES',
  RECOMMENDS: 'courseMap.edgeTypes.RECOMMENDS',
  BELONGS_TO: 'courseMap.edgeTypes.BELONGS_TO',
  PART_OF: 'courseMap.edgeTypes.PART_OF',
  RELATED_TO: 'courseMap.edgeTypes.RELATED_TO',
};

/**
 * Maps course sections into GenericGraphGroup items.
 */
export function mapSectionsToGraphGroups(
  sections: readonly Section[],
  collapsedIds: readonly string[],
): GenericGraphGroup[] {
  const collapsedSet = new Set(collapsedIds);
  return sections.map(section => ({
    id: section.id,
    label: section.name,
    parentId: null,
    collapsed: collapsedSet.has(section.id),
  }));
}

/**
 * Resolves node visual variant based on activity status and type.
 */
export function resolveNodeVariant(
  activity: Activity,
  passedIds: readonly string[],
  visitedIds: readonly string[],
): GraphVisualVariant {
  if (passedIds.includes(activity.id)) return 'success';
  if (activity.available === false || activity.challengeUnavailable) return 'muted';
  if (visitedIds.includes(activity.id)) return 'accent';
  if (activity.type === 'boss') return 'danger';
  return 'default';
}

/**
 * Maps course activities into GenericGraphNode items for GenericNodeGraph.
 */
export function mapActivitiesToGraphNodes(
  sections: readonly Section[],
  visitedIds: readonly string[],
  passedIds: readonly string[],
): GenericGraphNode[] {
  const nodes: GenericGraphNode[] = [];
  for (const section of sections) {
    for (const activity of section.activities) {
      nodes.push({
        id: activity.id,
        label: activity.name,
        groupId: section.id,
        x: null,
        y: null,
        variant: resolveNodeVariant(activity, passedIds, visitedIds),
        disabled: activity.available === false,
      });
    }
  }
  return nodes;
}

/**
 * Metadata for custom or backend-provided catalog edges.
 */
export interface CatalogEdgeMetadata {
  id: string;
  source: string;
  target: string;
  relationType: CatalogRelationType;
  label?: string | null;
  visible?: boolean;
}

/**
 * Maps roadmap connections and catalog edges into GenericGraphEdge items.
 */
export function mapConnectionsToGraphEdges(
  connections: readonly Connection[],
  customEdges?: readonly CatalogEdgeMetadata[],
  hiddenRelationTypes?: readonly CatalogRelationType[],
  translate?: (key: string) => string,
): GenericGraphEdge[] {
  const t = translate ?? ((k: string): string => k);
  const hiddenTypes = new Set(hiddenRelationTypes ?? []);
  const edges: GenericGraphEdge[] = [];

  // 1. Mandatory roadmap prerequisite connections (REQUIRES)
  for (const conn of connections) {
    const isHidden = hiddenTypes.has('REQUIRES');
    const defaultLabel = t(CATALOG_RELATION_LABEL_KEY.REQUIRES);
    const label = isHidden ? `${defaultLabel} (${t('courseMap.hiddenEdge')})` : defaultLabel;
    edges.push({
      id: conn.id,
      source: conn.nodeOriginId,
      target: conn.nodeDestinationId,
      label,
      lineStyle: 'solid',
      directed: true,
      variant: isHidden ? 'muted' : 'default',
      relationType: 'REQUIRES',
    });
  }

  // 2. Custom or catalog edges (RECOMMENDS, BELONGS_TO, PART_OF, RELATED_TO)
  if (customEdges) {
    for (const edge of customEdges) {
      const isHidden = edge.visible === false || hiddenTypes.has(edge.relationType);
      const defaultLabel = t(CATALOG_RELATION_LABEL_KEY[edge.relationType]);
      const baseLabel = edge.label ?? defaultLabel;
      const displayLabel = isHidden ? `${baseLabel} (${t('courseMap.hiddenEdge')})` : baseLabel;

      let lineStyle: GraphEdgeLineStyle = 'dotted';
      if (edge.relationType === 'REQUIRES') lineStyle = 'solid';
      else if (edge.relationType === 'RECOMMENDS') lineStyle = 'dashed';

      const directed = edge.relationType !== 'RELATED_TO';

      edges.push({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: displayLabel,
        lineStyle,
        directed,
        variant: isHidden ? 'muted' : 'default',
        relationType: edge.relationType,
      });
    }
  }

  return edges;
}

/**
 * Validates whether a connection can be established between source and target nodes:
 * - Reject self loops.
 * - Both nodes must exist.
 * - Reject existing direct duplicates.
 * - For REQUIRES: verify that adding source -> target does not create a cycle.
 */
export function validateGraphConnection(
  sourceId: string,
  targetId: string,
  nodes: readonly { id: string; groupId?: string | null; kind?: string }[],
  connections: readonly Connection[],
): boolean {
  if (!sourceId || !targetId || sourceId === targetId) return false;

  const src = nodes.find(n => n.id === sourceId);
  const dst = nodes.find(n => n.id === targetId);
  if (!src || !dst) return false;

  // Same level check: if kind is provided, both must match
  if (src.kind && dst.kind && src.kind !== dst.kind) return false;

  // Duplicate check
  if (connections.some(c => c.nodeOriginId === sourceId && c.nodeDestinationId === targetId)) {
    return false;
  }

  // Cycle check for REQUIRES: target cannot already reach source
  const visited = new Set<string>();
  const queue = [targetId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === sourceId) return false; // Cycle detected!
    if (!visited.has(current)) {
      visited.add(current);
      for (const conn of connections) {
        if (conn.nodeOriginId === current && !visited.has(conn.nodeDestinationId)) {
          queue.push(conn.nodeDestinationId);
        }
      }
    }
  }

  return true;
}
