export enum RankingZone {
  P90 = 'P90',
  MIDDLE = 'MIDDLE',
  P10 = 'P10',
}

export enum AcademicStatus {
  PROMOTED = 'PROMOTED',
  REGULAR = 'REGULAR',
  NOT_REGULAR = 'NOT_REGULAR',
  DROPPED = 'DROPPED',
}

export interface RankingEntry {
  userId: string;
  score: number;
  zone: RankingZone;
  status: AcademicStatus;
}
