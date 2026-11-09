import { ChallengeDifficulty, ChallengeStatus, ChallengeType } from './challenge-response';

/**
 * Filter and pagination criteria for searching and filtering challenges in the catalog.
 */
export interface ChallengeFilters {
  search: string;
  type: ChallengeType | 'ALL';
  difficulty: ChallengeDifficulty | 'ALL';
  status: ChallengeStatus | 'ALL';
  mandatoryOnly: boolean;
  page: number;
  size: number;
}

export const DEFAULT_CHALLENGE_FILTERS: ChallengeFilters = {
  search: '',
  type: 'ALL',
  difficulty: 'ALL',
  status: 'ALL',
  mandatoryOnly: false,
  page: 0,
  size: 10,
};
