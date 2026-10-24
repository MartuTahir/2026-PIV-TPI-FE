import { Challenge } from '../types/challenge-response';

/**
 * Whether the questions of a theoretical challenge can be edited, and if not, why.
 *
 * - `available`: a draft whose quiz no student has started.
 * - `checking`: a draft whose quiz is still being asked about attempts.
 * - `published` / `archived`: the challenge left the draft state, so its quiz is closed.
 * - `attempts`: a draft whose quiz already has an attempt, open or submitted.
 */
export type QuizEditAvailability = 'available' | 'checking' | 'published' | 'archived' | 'attempts';

/**
 * Rule of the "Editar preguntas" action: the questions can be edited only while the challenge is a
 * draft and no student has an attempt on the quiz. The status comes with the challenge; the attempts
 * come from the quiz service, so they are `undefined` until that answer arrives.
 * @param challenge the theoretical challenge of the row or the panel
 * @param editable whether the quiz still has no attempts; `undefined` while it is being asked
 * @returns the state of the action, with the reason when it is closed
 */
export function quizEditAvailability(
  challenge: Pick<Challenge, 'status'>,
  editable: boolean | undefined,
): QuizEditAvailability {
  if (challenge.status === 'ARCHIVED') return 'archived';
  if (challenge.status === 'PUBLISHED') return 'published';
  if (editable === undefined) return 'checking';
  return editable ? 'available' : 'attempts';
}

/**
 * Whether the questions action exists for a challenge at all: only theoretical challenges have a quiz,
 * and only whoever manages the challenge can edit it.
 * @param challenge the challenge of the row or the panel
 * @param canManage whether the viewer is its author or an administrator
 * @returns true when the action should be offered, enabled or not
 */
export function offersQuizEdit(challenge: Pick<Challenge, 'type'>, canManage: boolean): boolean {
  return challenge.type === 'THEORETICAL' && canManage;
}
