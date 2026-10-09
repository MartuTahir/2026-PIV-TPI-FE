export type ChallengeStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ChallengeType = 'THEORETICAL' | 'PRACTICAL';
export type ChallengeDifficulty = 'BASIC' | 'MEDIUM' | 'ADVANCED';

export type AttemptType = 'NORMAL' | 'LIVES' | 'LLM';

export interface StartAttemptRequest {
  courseId: string;
  nodeId: string;
  attemptType: AttemptType;
}

export interface StartAttemptResponse {
  attemptId: string;
  challengeId: string;
  status: string;
}

/**
 * Individual representation of a Challenge entity.
 */
export interface Challenge {
  id: string; // UUID
  authorId: string; // UUID del profesor autor
  type: ChallengeType;
  status: ChallengeStatus;
  incomplete: boolean; // true si aún no tiene material asociado
  currentVersion: number;
  title: string;
  description: string;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number; // 0 a 100
  contentReference?: string | null; // Referencia al material (null o undefined si está incomplete)
  createdAt: string; // ISO-8601 (LocalDateTime)
}

/**
 * Identity and lifecycle view returned by GET /challenges/{id}.
 * The engine deliberately leaves title, instructions and material out of it.
 */
export interface ChallengeCatalog {
  id: string; // UUID
  status: ChallengeStatus;
  currentVersion: number | null;
  type: ChallengeType;
}

/**
 * Paginated response structure returned by the challenges backend endpoint.
 */
export interface ChallengeResponse {
  content: Challenge[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Alias for ChallengeResponse */
export type ChallengeListResponse = ChallengeResponse;

/**
 * Query parameter filters supported by the GET /api/engine-challenge/challenges endpoint.
 */
export interface ChallengeQueryFilters {
  page?: number;
  size?: number;
  status?: string;
  type?: string;
  difficulty?: string;
  includeArchived?: boolean;
}

/**
 * Payload required to create a new challenge in the engine-challenge microservice.
 */
export interface CreateChallengeRequest {
  title: string;
  description: string;
  type: ChallengeType;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number;
}

/**
 * Payload required to update the status of a challenge in the engine-challenge microservice.
 */
export interface UpdateChallengeStatusRequest {
  status: ChallengeStatus;
}

export type ChallengeFieldChange =
  | 'TITLE'
  | 'DESCRIPTION'
  | 'DIFFICULTY'
  | 'MANDATORY'
  | 'RETRIES'
  | 'APPROVAL_THRESHOLD'
  | 'CONTENT_REFERENCE';

/**
 * Historical version entry of a challenge returned by GET /challenges/{id}/versiones.
 */
export interface ChallengeVersion {
  id: string; // UUID
  versionNumber: number;
  title: string;
  description: string;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number;
  contentReference?: string | null;
  changedFields: ChallengeFieldChange[];
  createdBy: string;
  createdAt: string;
}

/**
 * Payload required to update a challenge definition (PUT /api/engine-challenge/challenges/{id}).
 */
export interface UpdateChallengeRequest {
  title: string;
  description: string;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number;
  baseVersion: number;
}
