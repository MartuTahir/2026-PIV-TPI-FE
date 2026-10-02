/**
 * Front <-> backend translation for the roadmap. The ONLY place where front
 * names (`theory`, `isMandatory`, `order`) become backend names (`CONTENT`,
 * `mandatory`, `sortOrder`). Screens, the store and the 3D world keep the
 * front names untouched (plan Fase 6).
 */

import {
  Activity,
  Connection,
  NewActivity,
  NodeBlockReason,
  NodeDetail,
  NodeProgress,
  NodeRules,
  NodeType,
  PrerequisiteMode,
  Progress,
  Roadmap,
  Section,
  prerequisiteModeOf,
} from '../roadmap/roadmap.models';
import {
  BackendNodeDetail,
  BackendNodeRequest,
  BackendNodeResponse,
  BackendNodeType,
  BackendRoadmapResponse,
  BackendRulesRequest,
  BackendRulesResponse,
  BackendSectionRequest,
  BackendSectionResponse,
  BackendStudentProgress,
} from './backend-roadmap.dto';

const FRONT_TO_BACKEND_TYPE: Record<NodeType, BackendNodeType> = {
  theory: 'CONTENT',
  'theoretical-challenge': 'THEORETICAL_CHALLENGE',
  'practical-challenge': 'PRACTICAL_CHALLENGE',
  boss: 'EXAM',
  // Tech-debt D5: group decision per plan §6 table — `milestone` maps to UNIT.
  milestone: 'UNIT',
};

const BACKEND_TO_FRONT_TYPE: Record<BackendNodeType, NodeType> = {
  CONTENT: 'theory',
  THEORETICAL_CHALLENGE: 'theoretical-challenge',
  PRACTICAL_CHALLENGE: 'practical-challenge',
  EXAM: 'boss',
  UNIT: 'milestone',
};

/** Front node type -> backend node type. */
export function frontNodeTypeToBackend(type: NodeType): BackendNodeType {
  return FRONT_TO_BACKEND_TYPE[type];
}

/** Backend node type -> front node type. */
export function backendNodeTypeToFront(type: BackendNodeType): NodeType {
  return BACKEND_TO_FRONT_TYPE[type];
}

/**
 * Backend node -> front activity. Fields the backend does not own (D4:
 * description, difficulty, allowedRetries, resourceUrl/Type, positionX/Y)
 * arrive empty and stay mock-local until integrated.
 */
export function backendNodeToActivity(node: BackendNodeResponse): Activity {
  return {
    id: node.id,
    name: node.name,
    type: backendNodeTypeToFront(node.type),
    isMandatory: node.mandatory,
    allowedRetries: 0,
    challengeId: node.challengeId,
    positionX: 0,
    positionY: 0,
    prerequisiteMode: node.prerequisiteMode ?? 'AND',
    lifeRecovery: node.lifeRecovery,
    available: node.available ?? true,
  };
}

/** Backend section -> front section (xpThreshold/biome are front-only, D4). */
export function backendSectionToSection(section: BackendSectionResponse): Section {
  return {
    id: section.id,
    name: section.name,
    xpThreshold: 0,
    order: section.sortOrder,
    activities: section.nodes.map(backendNodeToActivity),
  };
}

/**
 * Backend roadmap -> front roadmap. Connections are rebuilt from each node's
 * `prerequisiteNodeIds`; while the backend omits them (D1) the graph arrives
 * without edges. The backend carries no display name (tech-debt D11: the
 * course name comes from Courses, Tema 02), so the course id stands in.
 */
export function backendRoadmapToRoadmap(
  courseCohortId: string,
  dto: BackendRoadmapResponse,
): Roadmap {
  const sections = dto.sections.map(backendSectionToSection);
  const connections: Connection[] = [];
  for (const section of dto.sections) {
    for (const node of section.nodes) {
      for (const originId of node.prerequisiteNodeIds ?? []) {
        connections.push({
          id: `${originId}->${node.id}`,
          nodeOriginId: originId,
          nodeDestinationId: node.id,
        });
      }
    }
  }
  return {
    courseCohortId,
    name: dto.courseId,
    sections,
    connections,
    archived: dto.archived,
  };
}

/** Front section draft -> backend create/update body. */
export function toBackendSectionBody(name: string, sortOrder: number): BackendSectionRequest {
  return { name, sortOrder };
}

/** Front activity draft -> backend create body (known fields only, D4). */
export function toBackendNodeBody(dto: NewActivity, sortOrder: number): BackendNodeRequest {
  return {
    type: frontNodeTypeToBackend(dto.type),
    name: dto.name,
    sortOrder,
    mandatory: dto.isMandatory,
    challengeId: dto.challengeId,
  };
}

/** Current front activity -> backend update body (known fields only, D4). */
export function toBackendNodeUpdateBody(activity: Activity, sortOrder: number): BackendNodeRequest {
  return {
    type: frontNodeTypeToBackend(activity.type),
    name: activity.name,
    sortOrder,
    challengeId: activity.challengeId,
    mandatory: activity.isMandatory,
    lifeRecovery: activity.lifeRecovery,
  };
}

/** Rules editor state -> backend `PATCH /rules` body. */
export function toBackendRulesBody(
  mode: PrerequisiteMode,
  prerequisiteNodeIds: string[],
): BackendRulesRequest {
  return { mode, prerequisiteNodeIds };
}

/** Backend rules response -> front rules (keeps requested ids as fallback). */
export function backendRulesToNodeRules(
  nodeId: string,
  dto: BackendRulesResponse,
  fallbackIds: string[],
): NodeRules {
  return {
    nodeId,
    mode: dto.mode,
    prerequisiteNodeIds: dto.prerequisiteNodeIds ?? fallbackIds,
  };
}

/** Reads the effective mode of a front activity (missing means AND). */
export function effectiveModeOf(activity: Pick<Activity, 'prerequisiteMode'>): PrerequisiteMode {
  return prerequisiteModeOf(activity);
}

/**
 * Backend progress -> front progress. `readingsContent` has no backend counterpart
 * (it was the mock's own bookkeeping of `markContentRead` calls) and stays undefined.
 */
export function backendProgressToProgress(dto: BackendStudentProgress): Progress {
  return {
    studentId: dto.studentId,
    courseCohortId: dto.courseId,
    xpTotal: dto.xpTotal,
    currentLives: dto.currentLives,
    nodes: dto.nodes.map((node): NodeProgress => {
      const blockReason =
        node.status === 'locked' ? toNodeBlockReason(node.blockReason) : undefined;
      return blockReason
        ? { nodeId: node.nodeId, status: node.status, blockReason }
        : { nodeId: node.nodeId, status: node.status };
    }),
  };
}

const KNOWN_BLOCK_REASONS: ReadonlySet<string> = new Set<NodeBlockReason>([
  'not_enrolled',
  'course_archived',
  'content_not_read',
  'prerequisite_pending',
  'no_lives',
  'node_unavailable',
]);

/** Backend block reason -> front one: absent stays absent, an unrecognized value becomes `unknown`. */
export function toNodeBlockReason(raw: string | null | undefined): NodeBlockReason | undefined {
  if (raw === null || raw === undefined) return undefined;
  return KNOWN_BLOCK_REASONS.has(raw) ? (raw as NodeBlockReason) : 'unknown';
}

/**
 * Backend node detail -> front node detail (HU-05). A `LOCKED` node keeps only its id, so the
 * title never reaches the view (CA2). The endpoint only serves `CONTENT` nodes, hence the
 * fallback type; a missing `readByMe` reads as not read, i.e. 'pending' (CA3).
 */
export function backendNodeDetailToNodeDetail(dto: BackendNodeDetail): NodeDetail {
  if (dto.status === 'LOCKED') {
    return { id: dto.id, status: 'locked' };
  }
  return {
    id: dto.id,
    status: 'unlocked',
    title: dto.title ?? '',
    type: backendNodeTypeToFront(dto.type ?? 'CONTENT'),
    isMandatory: dto.mandatory ?? false,
    readByMe: dto.readByMe ?? false,
  };
}
