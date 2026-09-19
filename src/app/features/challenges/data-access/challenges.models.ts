export enum ChallengeDifficulty {
  BASIC = 'BASIC',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

export enum ChallengeType {
  THEORY = 'THEORY',
  PRACTICE = 'PRACTICE',
}

export enum SubmissionStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export interface Challenge {
  id: string;
  title: string;
  difficulty: ChallengeDifficulty;
  type: ChallengeType;
}

export interface Submission {
  id: string;
  challengeId: string;
  status: SubmissionStatus;
}
