import { failureAnswer } from './calibration.models';

/** Why a call about the rules failed, each with its own sentence. */
export type TeacherRuleFailure =
  'validation' | 'forbidden' | 'notFound' | 'conflict' | 'unavailable';

/** What a failed call says: the kind of failure and the server's own detail, if it sent one. */
export interface TeacherRuleProblem {
  readonly kind: TeacherRuleFailure;
  readonly detail: string | null;
}

/**
 * @param failure what the request raised (a wrapped RFC 7807 problem or an HTTP failure)
 * @returns the kind of failure it has a sentence for, and the `detail` of the problem
 */
export function teacherRuleProblem(failure: unknown): TeacherRuleProblem {
  const answer = failureAnswer(failure);
  const detail = answer?.body?.['detail'];
  return {
    kind: kindOf(answer?.status ?? 0),
    detail: typeof detail === 'string' && detail.trim() !== '' ? detail.trim() : null,
  };
}

function kindOf(status: number): TeacherRuleFailure {
  switch (status) {
    case 400:
    case 422:
      return 'validation';
    case 401:
    case 403:
      return 'forbidden';
    case 404:
      return 'notFound';
    case 409:
      return 'conflict';
    default:
      return 'unavailable';
  }
}
