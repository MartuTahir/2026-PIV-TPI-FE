export interface ParameterHistoryEntry {
  version: number;
  value: unknown;
  previousValue: unknown;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface HistoryAuthorInfo {
  displayName: string;
  email?: string;
  tooltip?: string;
}
