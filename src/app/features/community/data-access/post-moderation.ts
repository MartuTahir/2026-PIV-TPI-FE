import type { CohortPermissions, PostModerationAction, PostStatus } from './community.models';

/**
 * State changes a moderator can apply to a question, following the transitions the
 * backend accepts: only an open question can be closed, only a closed one reopened, an open
 * or closed one locked, and only a locked one unlocked.
 *
 * @param status Current status of the question.
 * @param permissions Moderation permissions of the viewer in the cohort.
 * @returns The actions to offer, in menu order.
 */
export function availableStatusActions(
  status: PostStatus,
  permissions: Pick<CohortPermissions, 'canCloseQuestions' | 'canLockPosts'>,
): PostModerationAction[] {
  const actions: PostModerationAction[] = [];
  if (permissions.canCloseQuestions) {
    if (status === 'OPEN') actions.push('CLOSE');
    if (status === 'CLOSED') actions.push('REOPEN');
  }
  if (permissions.canLockPosts) {
    if (status === 'OPEN' || status === 'CLOSED') actions.push('LOCK');
    if (status === 'LOCKED') actions.push('UNLOCK');
  }
  return actions;
}

/**
 * Whether a question still takes new answers. The backend rejects them on a closed,
 * locked, duplicated or hidden question.
 *
 * @param status Current status of the question.
 */
export function acceptsAnswers(status: PostStatus): boolean {
  return (
    status !== 'CLOSED' && status !== 'LOCKED' && status !== 'DUPLICATE' && status !== 'HIDDEN'
  );
}
