/**
 * Backend DTOs for the roadmap microservice (`tpi-roadmap`, base `/api/roadmap`).
 * Editor fields (description, difficulty, resourceUrl/Type, positionX/Y, biome)
 * are owned by the backend since T-41.2; only `allowedRetries` stays front-local
 * (retries belong to the Motor, P-23) — see tech-debt D4.
 */

import type { PrerequisiteMode } from '../roadmap/roadmap.models';
import type { Biome } from '../roadmap/biomes';

/** Node types as the backend names them (plan §3). */
export type BackendNodeType =
  'UNIT' | 'CONTENT' | 'THEORETICAL_CHALLENGE' | 'PRACTICAL_CHALLENGE' | 'EXAM';

/** Lives policy as the backend names it (T-15.4, T-41.1). */
export type BackendLivesPolicy = 'STANDARD' | 'RECOVERY' | 'LLM';

/** Icon catalog as the backend names it (HU-43, IconKey enum, SCREAMING_SNAKE_CASE). */
export type BackendIconKey =
  | 'GENERIC_STAR'
  | 'GENERIC_GEM'
  | 'GENERIC_SWORD'
  | 'GENERIC_BOOK'
  | 'GENERIC_LIGHTNING'
  | 'GENERIC_MEDAL'
  | 'GENERIC_KEY'
  | 'GENERIC_SKULL';

/** Difficulty as the backend stores it (T-41.2; XP is computed by the Motor). */
export type BackendDifficulty = 'BASIC' | 'MEDIUM' | 'ADVANCED';

/** External material type as the backend stores it (T-41.2, lowercase wire). */
export type BackendResourceType = 'pdf' | 'video' | 'ppt';

/** Single node as returned by the backend (flat `NodeResponse` with unwrapped `NodeRequest`). */
export interface BackendNodeResponse {
  id: string;
  type: BackendNodeType;
  name: string;
  sortOrder: number;
  mandatory: boolean;
  challengeId?: string;
  livesPolicy?: BackendLivesPolicy;
  prerequisiteMode?: PrerequisiteMode;
  prerequisiteNodeIds?: string[];
  /** Visible but not startable when false (T-01.4). Absent means available. */
  available?: boolean;
  /** Icon chosen by the teacher (HU-43); absent means the front's default by node type. */
  iconKey?: BackendIconKey;
  description?: string;
  difficulty?: BackendDifficulty;
  resourceUrl?: string;
  resourceType?: BackendResourceType;
  positionX?: number;
  positionY?: number;
  /** Visual biome key for the 3D world; absent means the front default. */
  biome?: Biome;
}

/** Single section as returned by the backend (only what the backend owns). */
export interface BackendSectionResponse {
  id: string;
  name: string;
  sortOrder: number;
  nodes: BackendNodeResponse[];
}

/**
 * Full roadmap as returned by `GET /courses/{courseId}` (`RoadmapResponse`).
 * Carries no display name: the course name comes from Courses (Tema 02).
 * `archived` courses are out of the MVP (tech-debt D11).
 */
export interface BackendRoadmapResponse {
  id: string;
  courseId: string;
  archived: boolean;
  sections: BackendSectionResponse[];
}

/** Body for `POST /courses/{courseId}/sections` and `PUT /sections/{sectionId}`. */
export interface BackendSectionRequest {
  name: string;
  sortOrder: number;
}

/** Body for `POST /sections/{sectionId}/nodes` and `PUT /nodes/{nodeId}` (full). */
export interface BackendNodeRequest {
  type: BackendNodeType;
  name: string;
  sortOrder: number;
  challengeId?: string;
  mandatory: boolean;
  livesPolicy?: BackendLivesPolicy;
  iconKey?: BackendIconKey;
  description?: string;
  difficulty?: BackendDifficulty;
  resourceUrl?: string;
  resourceType?: BackendResourceType;
  positionX?: number;
  positionY?: number;
  biome?: Biome;
}

/** Body for `PATCH /nodes/{nodeId}` (T-41.1): partial, absent fields are preserved. */
export interface BackendNodePatch {
  type?: BackendNodeType;
  name?: string;
  sortOrder?: number;
  challengeId?: string;
  mandatory?: boolean;
  livesPolicy?: BackendLivesPolicy;
  iconKey?: BackendIconKey;
  description?: string;
  difficulty?: BackendDifficulty;
  resourceUrl?: string;
  resourceType?: BackendResourceType;
  positionX?: number;
  positionY?: number;
  biome?: Biome;
}

/** Body for `PATCH /nodes/{nodeId}/availability` (T-41.3). */
export interface BackendAvailabilityRequest {
  available: boolean;
}

/** Body for `PATCH /nodes/{nodeId}/prerequisite-mode`. */
export interface BackendPrerequisiteModeRequest {
  mode: PrerequisiteMode;
}

/** Body for `PATCH /nodes/{nodeId}/rules` (HU-13). */
export interface BackendRulesRequest {
  mode: PrerequisiteMode;
  prerequisiteNodeIds: string[];
}

/** Response of `PATCH /nodes/{nodeId}/rules`. */
export interface BackendRulesResponse {
  mode: PrerequisiteMode;
  prerequisiteNodeIds: string[];
}

/** Node status as the backend names it (only these three; no `failed` — see `NodeStatus`, FE model). */
export type BackendNodeStatus = 'locked' | 'enabled' | 'completed';

/** One node's status within `BackendStudentProgress.nodes`. */
export interface BackendNodeProgressView {
  nodeId: string;
  status: BackendNodeStatus;
  /**
   * Why a `locked` node is not enabled (T-14.1): `not_enrolled`, `course_archived`,
   * `content_not_read`, `prerequisite_pending`, `no_lives` or `node_unavailable`. Null or omitted for
   * enabled/completed nodes. Typed as `string` on purpose: the backend may add reasons (HU-44/45)
   * before the front knows them.
   */
  blockReason?: string | null;
}

/** Response of `GET /courses/{courseId}/students/{studentId}/progress`. */
export interface BackendStudentProgress {
  studentId: string;
  courseId: string;
  xpTotal: number;
  currentLives: number;
  nodes: BackendNodeProgressView[];
}

/**
 * Response of `GET /courses/{courseId}/nodes/{nodeId}` (`NodeDetailDto`, HU-05). A `LOCKED` node
 * only carries `id` and `status`: the backend drops the rest (`@JsonInclude(NON_NULL)`).
 */
export interface BackendNodeDetail {
  id: string;
  status: 'UNLOCKED' | 'LOCKED';
  title?: string;
  type?: BackendNodeType;
  mandatory?: boolean;
  readByMe?: boolean;
}

/**
 * Response of `POST /nodes/{nodeId}/read`. `studentId` is the authenticated principal
 * (Gateway header), not whatever the caller passed — the endpoint ignores request identity.
 */
export interface BackendContentRead {
  studentId: string;
  nodeId: string;
  readAt: string;
}
