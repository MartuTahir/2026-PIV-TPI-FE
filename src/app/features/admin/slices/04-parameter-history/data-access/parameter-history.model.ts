export interface ParameterHistoryEntry {
  version: number;
  value: unknown;
  previousValue: unknown;
  reason: string;
  changedBy: string;
  changedAt: string;
}

/** Name and email of a user of the directory, as the history shows them. */
export interface HistoryUser {
  fullName: string;
  email: string;
}

export interface HistoryAuthorInfo {
  displayName: string;
  email?: string;
  /** Original identifier of the author, for audit traceability. */
  tooltip: string;
}

/** A version of the history with its author already resolved for display. */
export interface HistoryVersionView extends ParameterHistoryEntry {
  author: HistoryAuthorInfo;
}
