export type ChallengeStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ChallengeType = 'THEORETICAL' | 'PRACTICAL';
export type ChallengeDifficulty = 'BASIC' | 'MEDIUM' | 'ADVANCED';
/**
 * Representación completa de un desafío (ChallengeResponse en el backend)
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
  contentReference: string | null; // Referencia al material (null si está incomplete)
  createdAt: string; // ISO-8601 (LocalDateTime)
}
