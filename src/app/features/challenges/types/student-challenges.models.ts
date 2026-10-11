import { ChallengeDifficulty, ChallengeType } from './challenge-response';

/**
 * Status of a challenge from a student's perspective.
 */
export type StudentChallengeStatus =
  'PENDING' | 'IN_PROGRESS' | 'SUBMITTED' | 'PASSED' | 'FAILED' | 'EXPIRED';

/**
 * Challenge item prepared for student consumption.
 */
export interface StudentChallengeItem {
  readonly id: string;
  readonly cohortId: string;
  readonly cohortName: string;
  readonly title: string;
  readonly description: string | null;
  readonly type: ChallengeType;
  readonly difficulty: ChallengeDifficulty;
  readonly mandatory: boolean;
  readonly dueDate: string | null;
  readonly status: StudentChallengeStatus;
  readonly score: number | null;
  readonly approvalThreshold: number;
  readonly retries: number;
  readonly retriesUsed: number;
  readonly coinsReward: number;
  readonly xpReward: number;
  readonly attemptId?: string | null;
}

/**
 * Filters and sorting options for the student challenges list.
 */
export type StudentChallengeSort = 'dueDate' | 'title' | 'difficulty';

export interface StudentChallengeFilters {
  readonly cohortId: string;
  readonly status: 'ALL' | StudentChallengeStatus;
  readonly type: 'ALL' | ChallengeType;
  readonly search: string;
  readonly sort: StudentChallengeSort;
}

/**
 * Applies search, status, and type filters to a collection of student challenges.
 * Pure function to facilitate testing without TestBed overhead.
 */
export function filterStudentChallenges(
  challenges: readonly StudentChallengeItem[],
  cohortId: string,
  status: 'ALL' | StudentChallengeStatus,
  type: 'ALL' | ChallengeType,
  query: string,
  sort: StudentChallengeSort = 'dueDate',
): StudentChallengeItem[] {
  let list = challenges.filter(c => {
    if (cohortId !== 'ALL' && c.cohortId !== cohortId) {
      return false;
    }
    if (status !== 'ALL' && c.status !== status) {
      return false;
    }
    if (type !== 'ALL' && c.type !== type) {
      return false;
    }
    return true;
  });

  const normalized = query.trim().toLowerCase();
  if (normalized.length > 0) {
    list = list.filter(
      c =>
        c.title.toLowerCase().includes(normalized) ||
        (c.description?.toLowerCase().includes(normalized) ?? false),
    );
  }

  return [...list].sort((a, b) => {
    if (sort === 'title') {
      return a.title.localeCompare(b.title);
    }
    if (sort === 'difficulty') {
      const weight: Record<ChallengeDifficulty, number> = {
        BASIC: 1,
        MEDIUM: 2,
        ADVANCED: 3,
      };
      return weight[a.difficulty] - weight[b.difficulty];
    }
    // Default: 'dueDate'
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate.localeCompare(b.dueDate);
  });
}
