/** Where a rule stands: waiting for the teacher, in force, turned down or taken out. */
export type TeacherRuleState = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'RETIRED';

/** An approved rule that the proposed one contradicts. */
export interface TeacherRuleConflict {
  readonly id: string;
  readonly criterion: string;
  readonly dimension?: string | null;
}

/** An abstract rule for the course evaluator (wire casing, llm-service 4.107.0). */
export interface TeacherRule {
  readonly id: string;
  readonly origin_attempt_id: string;
  readonly criterion: string;
  readonly dimension?: string | null;
  readonly state: TeacherRuleState;
  readonly proposed_by: 'SYSTEM';
  readonly approved_by?: string | null;
  readonly entered_version?: number | null;
  readonly conflicts: readonly TeacherRuleConflict[];
}

/** The rules of a course, how many are in force of how many fit, and the current version. */
export interface TeacherRuleList {
  readonly items: readonly TeacherRule[];
  readonly active_count: number;
  readonly active_limit: number;
  readonly version: number;
}

export type TeacherRuleAction = 'APPROVE' | 'REJECT' | 'RETIRE';

/** What the teacher decides on a rule. */
export interface TeacherRuleDecisionRequest {
  readonly action: TeacherRuleAction;
  /** The criterion edited by the teacher, on approval. */
  readonly criterion?: string;
  /** Approved rules that contradict this one and leave with its approval. */
  readonly retire_rule_ids?: readonly string[];
}

export interface TeacherRuleDecisionResponse {
  readonly rule: TeacherRule;
  readonly version: number;
  readonly recalibration_required: boolean;
}
