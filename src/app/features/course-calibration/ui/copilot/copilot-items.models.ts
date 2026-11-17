import {
  CaseRehearsal,
  CopilotLevelName,
  SkillsDecision,
} from '../../data-access/copilot/copilot.models';

/** One grade of a criterion as the guide shows it. The number of the grade is never shown. */
export interface CopilotLevelRow {
  readonly level: CopilotLevelName;
  /** How the work looks at this grade; empty while the assistant has not written it. */
  readonly behavior: string;
  readonly example: string;
  /** No text yet: the row says "Pendiente". */
  readonly pending: boolean;
  /** Who changed it last, from `edits` on its own path; null when nobody did. */
  readonly source: 'teacher' | 'copilot' | null;
}

/** A dimension (or its criterion) as the guide shows it. */
export interface CopilotDimensionRow {
  readonly key: string;
  readonly name: string;
  readonly weight: number;
  /** The criterion of the dimension (the `description` of the bundle v2). */
  readonly description: string;
  /** Who changed it last, from `edits`; null when nobody changed it since the start. */
  readonly source: 'teacher' | 'copilot' | null;
  /** The three grades, low, medium and high, in that order. */
  readonly levels: readonly CopilotLevelRow[];
}

/** One score of a conversation: a dimension and its number (0 to 100). */
export interface CopilotScoreRow {
  readonly key: string;
  readonly name: string;
  readonly score: number;
}

/** A conversation of the trial: its teacher notes and, once rehearsed, the evaluator's scores. */
export interface CopilotCaseRow {
  /** 0-based index (the contract's `case`). */
  readonly index: number;
  readonly name: string;
  readonly confirmed: boolean;
  readonly rehearsal: CaseRehearsal;
  readonly notes: readonly CopilotScoreRow[];
  /** The evaluator's scores of the last rehearsal; null when there is none. */
  readonly evaluator: readonly CopilotScoreRow[] | null;
  /**
   * Names of the dimensions where the last rehearsal is `DOUBT_GAP` points or more away from the
   * target of the case: the teacher should review that conversation before the handoff.
   */
  readonly doubtful: readonly string[];
}

/** What the sublist of the current task shows. One closed shape per task. */
export type CopilotItemsView =
  | { readonly kind: 'dimensions'; readonly rows: readonly CopilotDimensionRow[] }
  | { readonly kind: 'criteria'; readonly rows: readonly CopilotDimensionRow[] }
  | {
      readonly kind: 'cases';
      readonly rows: readonly CopilotCaseRow[];
      readonly canGenerate: boolean;
    }
  | {
      readonly kind: 'rehearsal';
      readonly rows: readonly CopilotCaseRow[];
      readonly canRehearse: boolean;
    }
  | { readonly kind: 'skills'; readonly decision: SkillsDecision };

/**
 * What the sublist asks the page to do. The page turns each one into store calls (`editDraft`,
 * `generateCases`, `rehearse`, `send` with focus).
 */
export type CopilotItemEvent =
  | {
      readonly type: 'saveDimension';
      readonly key: string;
      readonly name: string;
      readonly weight: number;
    }
  | { readonly type: 'saveCriterion'; readonly key: string; readonly description: string }
  | {
      readonly type: 'saveLevel';
      readonly key: string;
      readonly level: CopilotLevelName;
      readonly behavior: string;
      readonly example: string;
    }
  | {
      readonly type: 'saveNotes';
      readonly index: number;
      readonly scores: Readonly<Record<string, number>>;
    }
  | { readonly type: 'confirmNotes'; readonly index: number }
  | { readonly type: 'generate' }
  | { readonly type: 'rehearse'; readonly index: number | null }
  | { readonly type: 'skipRehearsal'; readonly index: number }
  | { readonly type: 'skills'; readonly useSkills: boolean }
  | { readonly type: 'ask'; readonly path: string; readonly label: string };

/** Smallest and largest weight of one dimension, and the total the weights must reach. */
export const WEIGHT_MIN = 1;
export const WEIGHT_MAX = 100;
export const WEIGHTS_TOTAL = 100;
/** Smallest and largest score of a conversation note. */
export const SCORE_MIN = 0;
export const SCORE_MAX = 100;
/** Longest text of one grade (behavior or example), as the contract allows. */
export const LEVEL_TEXT_MAX = 1000;
