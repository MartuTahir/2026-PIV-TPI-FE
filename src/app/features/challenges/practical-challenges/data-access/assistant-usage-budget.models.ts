/** Turn and step budget of the assistant per challenge: GET and PUT `/challenges/{challengeId}/assistant-usage-budget`. */
export interface AssistantUsageBudget {
  readonly challengeId: string;
  readonly maxTurns: number | null;
  readonly maxSteps: number | null;
  readonly updatedAt: string | null;
}

/** Full replacement of the budget; `null` means unlimited for that dimension. */
export interface AssistantUsageBudgetRequest {
  readonly maxTurns: number | null;
  readonly maxSteps: number | null;
}

/** The two dimensions the teacher budgets. */
export type AssistantUsageBudgetKey = 'maxTurns' | 'maxSteps';

export const ASSISTANT_USAGE_BUDGET_KEYS: readonly AssistantUsageBudgetKey[] = [
  'maxTurns',
  'maxSteps',
];

/** Smallest value the backend accepts for both dimensions. */
export const ASSISTANT_USAGE_BUDGET_MIN = 1;

/** Client-side ceilings (the backend repeats them): turns 1-200, steps 1-5000. */
export const ASSISTANT_USAGE_BUDGET_MAX: Readonly<Record<AssistantUsageBudgetKey, number>> = {
  maxTurns: 200,
  maxSteps: 5000,
};

/** Whether a dimension has no limit or a custom one. */
export type AssistantUsageBudgetMode = 'unlimited' | 'custom';

/** State of one dimension while the teacher edits it; `value` is the text of the custom field. */
export interface AssistantUsageBudgetField {
  readonly mode: AssistantUsageBudgetMode;
  readonly value: string;
}

/** State of both dimensions while the teacher edits them. */
export type AssistantUsageBudgetDraft = Record<AssistantUsageBudgetKey, AssistantUsageBudgetField>;

/** Why a field cannot be saved. */
export type AssistantUsageBudgetIssue = 'required' | 'not-integer' | 'too-small' | 'too-large';

/** @returns the field that shows a stored value; `null` is unlimited */
export function budgetFieldOf(value: number | null | undefined): AssistantUsageBudgetField {
  return value === null || value === undefined
    ? { mode: 'unlimited', value: '' }
    : { mode: 'custom', value: String(value) };
}

/** @returns the draft that shows the stored budget; no budget at all reads as unlimited */
export function budgetDraftOf(
  budget: AssistantUsageBudget | null | undefined,
): AssistantUsageBudgetDraft {
  return { maxTurns: budgetFieldOf(budget?.maxTurns), maxSteps: budgetFieldOf(budget?.maxSteps) };
}

/**
 * Validates one field. An unlimited field is always valid; a custom one needs a whole number
 * inside the range of its dimension.
 * @returns the issue, or `null` when the field can be saved
 */
export function budgetIssueOf(
  key: AssistantUsageBudgetKey,
  field: AssistantUsageBudgetField,
): AssistantUsageBudgetIssue | null {
  if (field.mode === 'unlimited') return null;
  const trimmed = field.value.trim();
  if (trimmed === '') return 'required';
  if (!/^\d+$/.test(trimmed)) return 'not-integer';
  const value = Number(trimmed);
  if (value < ASSISTANT_USAGE_BUDGET_MIN) return 'too-small';
  if (value > ASSISTANT_USAGE_BUDGET_MAX[key]) return 'too-large';
  return null;
}

/** @returns the number of a valid field, or `null` for an unlimited one */
export function budgetValueOf(field: AssistantUsageBudgetField): number | null {
  return field.mode === 'unlimited' ? null : Number(field.value.trim());
}

/** Whether two fields mean the same limit; the text of an unlimited field does not matter. */
export function budgetFieldsEqual(
  a: AssistantUsageBudgetField,
  b: AssistantUsageBudgetField,
): boolean {
  if (a.mode !== b.mode) return false;
  return a.mode === 'unlimited' || a.value.trim() === b.value.trim();
}

/** @returns the request for a draft whose fields are all valid */
export function budgetRequestOf(draft: AssistantUsageBudgetDraft): AssistantUsageBudgetRequest {
  return { maxTurns: budgetValueOf(draft.maxTurns), maxSteps: budgetValueOf(draft.maxSteps) };
}
