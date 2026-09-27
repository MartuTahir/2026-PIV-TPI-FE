import { ChallengeDifficulty, ChallengeStatus, ChallengeType } from './challenge-response';

/**
 * Filter criteria for searching and filtering challenges in the catalog.
 */
export interface ChallengeFilters {
  search: string;
  type: ChallengeType | 'ALL';
  difficulty: ChallengeDifficulty | 'ALL';
  status: ChallengeStatus | 'ALL';
  mandatoryOnly: boolean;
}

export const DEFAULT_CHALLENGE_FILTERS: ChallengeFilters = {
  search: '',
  type: 'ALL',
  difficulty: 'ALL',
  status: 'ALL',
  mandatoryOnly: false,
};
