/**
 * Front <-> backend translation for the roadmap. The ONLY place where front
 * names (`theory`, `isMandatory`, `order`) become backend names (`CONTENT`,
 * `mandatory`, `sortOrder`). Screens, the store and the 3D world keep the
 * front names untouched (plan Fase 6).
 */

import {
  Activity,
  Connection,
  Difficulty,
  IconKey,
  LivesPolicy,
  NewActivity,
  NodeBlockReason,
  NodeDetail,
  NodeProgress,
  NodeRules,
  NodeType,
  PrerequisiteMode,
  Progress,
  ResourceTheoryType,
  Roadmap,
  Section,
  prerequisiteModeOf,
} from '../roadmap/roadmap.models';
import type { Biome } from '../roadmap/biomes';
import {
  BackendIconKey,
  BackendNodeDetail,
  BackendNodePatch,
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

const FRONT_TO_BACKEND_ICON_KEY: Record<IconKey, BackendIconKey> = {
  generic_star: 'GENERIC_STAR',
  generic_gem: 'GENERIC_GEM',
  generic_sword: 'GENERIC_SWORD',
  generic_book: 'GENERIC_BOOK',
  generic_lightning: 'GENERIC_LIGHTNING',
  generic_medal: 'GENERIC_MEDAL',
  generic_key: 'GENERIC_KEY',
  generic_skull: 'GENERIC_SKULL',
};

const BACKEND_TO_FRONT_ICON_KEY: Record<BackendIconKey, IconKey> = {
  GENERIC_STAR: 'generic_star',
  GENERIC_GEM: 'generic_gem',
  GENERIC_SWORD: 'generic_sword',
  GENERIC_BOOK: 'generic_book',
  GENERIC_LIGHTNING: 'generic_lightning',
  GENERIC_MEDAL: 'generic_medal',
  GENERIC_KEY: 'generic_key',
  GENERIC_SKULL: 'generic_skull',
};

/** Front icon key -> backend icon key (HU-43). */
export function frontIconKeyToBackend(iconKey: IconKey): BackendIconKey {
  return FRONT_TO_BACKEND_ICON_KEY[iconKey];
}

/** Backend icon key -> front icon key (HU-43); absent stays absent (CA4, default by type). */
export function backendIconKeyToFront(iconKey: BackendIconKey | undefined): IconKey | undefined {
  return iconKey ? BACKEND_TO_FRONT_ICON_KEY[iconKey] : undefined;
}

/**
 * Backend node -> front activity. Editor fields (T-41.2) come from the backend;
 * only `allowedRetries` stays mock-local (retries belong to the Motor, P-23).
 */
export function backendNodeToActivity(node: BackendNodeResponse): Activity {
  return {
    id: node.id,
    name: node.name,
    type: backendNodeTypeToFront(node.type),
    isMandatory: node.mandatory,
    allowedRetries: 0,
    challengeId: node.challengeId,
    description: node.description,
    difficulty: node.difficulty,
    resourceUrl: node.resourceUrl,
    resourceType: node.resourceType,
    positionX: node.positionX ?? 0,
    positionY: node.positionY ?? 0,
    prerequisiteMode: node.prerequisiteMode ?? 'AND',
    livesPolicy: node.livesPolicy,
    available: node.available ?? true,
    iconKey: backendIconKeyToFront(node.iconKey),
    biome: node.biome,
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

/** Front activity draft -> backend create body (T-41.2 sends the editor fields). */
export function toBackendNodeBody(dto: NewActivity, sortOrder: number): BackendNodeRequest {
  const body: BackendNodeRequest = {
    type: frontNodeTypeToBackend(dto.type),
    name: dto.name,
    sortOrder,
    mandatory: dto.isMandatory,
    challengeId: dto.challengeId,
  };
  if (dto.livesPolicy !== undefined) body.livesPolicy = dto.livesPolicy;
  if (dto.iconKey !== undefined) body.iconKey = frontIconKeyToBackend(dto.iconKey);
  if (dto.description !== undefined) body.description = dto.description;
  if (dto.difficulty !== undefined) body.difficulty = dto.difficulty;
  if (dto.resourceUrl !== undefined) body.resourceUrl = dto.resourceUrl;
  if (dto.resourceType !== undefined) body.resourceType = dto.resourceType;
  if (dto.positionX !== undefined) body.positionX = dto.positionX;
  if (dto.positionY !== undefined) body.positionY = dto.positionY;
  if (dto.biome !== undefined) body.biome = dto.biome;
  return body;
}

/** Partial changes -> backend `PATCH /nodes/{id}` body (T-41.1): omits undefined. */
export function toBackendNodePatchBody(changes: {
  type?: NodeType;
  name?: string;
  sortOrder?: number;
  challengeId?: string;
  mandatory?: boolean;
  livesPolicy?: LivesPolicy;
  iconKey?: IconKey;
  description?: string;
  difficulty?: Difficulty;
  resourceUrl?: string;
  resourceType?: ResourceTheoryType;
  positionX?: number;
  positionY?: number;
  biome?: Biome;
}): BackendNodePatch {
  const body: BackendNodePatch = {};
  if (changes.type !== undefined) body.type = frontNodeTypeToBackend(changes.type);
  if (changes.name !== undefined) body.name = changes.name;
  if (changes.sortOrder !== undefined) body.sortOrder = changes.sortOrder;
  if (changes.challengeId !== undefined) body.challengeId = changes.challengeId;
  if (changes.mandatory !== undefined) body.mandatory = changes.mandatory;
  if (changes.livesPolicy !== undefined) body.livesPolicy = changes.livesPolicy;
  if (changes.iconKey !== undefined) body.iconKey = frontIconKeyToBackend(changes.iconKey);
  if (changes.description !== undefined) body.description = changes.description;
  if (changes.difficulty !== undefined) body.difficulty = changes.difficulty;
  if (changes.resourceUrl !== undefined) body.resourceUrl = changes.resourceUrl;
  if (changes.resourceType !== undefined) body.resourceType = changes.resourceType;
  if (changes.positionX !== undefined) body.positionX = changes.positionX;
  if (changes.positionY !== undefined) body.positionY = changes.positionY;
  if (changes.biome !== undefined) body.biome = changes.biome;
  return body;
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
