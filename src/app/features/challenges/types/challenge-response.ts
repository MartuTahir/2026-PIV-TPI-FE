export type ChallengeStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ChallengeType = 'THEORETICAL' | 'PRACTICAL';
export type ChallengeDifficulty = 'EASY' | 'MEDIUM' | 'HARD' | 'BASIC' | 'ADVANCED';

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
  difficulty: 'BASIC' | 'MEDIUM' | 'ADVANCED';
  mandatory: boolean;
  retries: number;
  approvalThreshold: number;
}
