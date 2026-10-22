import {
  CodeReviewList,
  GradingFeedback,
  GradingFeedbackComment,
  GradingFeedbackContent,
  GradingFeedbackDraft,
  GradingFeedbackEdit,
  GradingFeedbackView,
} from './code-review.models';

/** An empty view, for a read that has not answered or a response without automatic feedback. */
export const EMPTY_GRADING_FEEDBACK: GradingFeedbackView = { published: null, draft: null };

/**
 * Tolerant read of the automatic feedback of a code-review list. An older backend that does not
 * send `grading_feedback` yet answers as "no automatic feedback", never as an error.
 * @param list the read list, if any
 * @returns the published feedback and the caller's draft, both nullable
 */
export function gradingFeedbackOf(list: CodeReviewList | null | undefined): GradingFeedbackView {
  const view = list?.gradingFeedback;
  return {
    published: view?.published ?? null,
    draft: view?.draft ?? null,
  };
}

/** @returns whether the content has anything worth showing */
export function hasFeedbackContent(content: GradingFeedbackContent | null | undefined): boolean {
  if (!content) return false;
  return !!content.summary?.trim() || content.criteria.length > 0 || content.comments.length > 0;
}

/** @returns the label of a criterion, or its identifier while the rubric is unknown */
export function criterionLabel(
  criterionId: string,
  criteria: readonly { criterionId: string; label: string }[],
): string {
  return criteria.find(criterion => criterion.criterionId === criterionId)?.label ?? criterionId;
}

/** @returns the grade as text, or null while there is none */
export function gradeText(
  feedback: GradingFeedback | null | undefined,
  locale?: string,
): string | null {
  const grade = feedback?.grade;
  if (grade === null || grade === undefined || grade === '') return null;
  const value = typeof grade === 'number' ? grade : Number(grade);
  if (!Number.isFinite(value)) return String(grade);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

/** @returns the position of a comment, e.g. `src/Calculator.java:10-12` */
export function commentPosition(
  comment: Pick<GradingFeedbackComment, 'path' | 'startLine' | 'endLine'>,
): string {
  return comment.startLine === comment.endLine
    ? `${comment.path}:${comment.startLine}`
    : `${comment.path}:${comment.startLine}-${comment.endLine}`;
}

/**
 * Whether the teacher's draft carries changes the student cannot see yet.
 * @param view published feedback and the caller's draft
 * @returns true when a draft exists and differs from the publication
 */
export function hasUnpublishedDraft(view: GradingFeedbackView): boolean {
  if (!view.draft) return false;
  if (!view.published) return hasFeedbackContent(view.draft.content);
  return !sameContent(view.published.content, view.draft.content);
}

/** @returns whether two contents say the same thing */
export function sameContent(left: GradingFeedbackContent, right: GradingFeedbackContent): boolean {
  if ((left.summary ?? '') !== (right.summary ?? '')) return false;
  if (left.criteria.length !== right.criteria.length) return false;
  if (
    left.criteria.some(
      (criterion, index) =>
        criterion.criterionId !== right.criteria[index]?.criterionId ||
        criterion.feedback !== right.criteria[index]?.feedback,
    )
  ) {
    return false;
  }
  if (left.comments.length !== right.comments.length) return false;
  return left.comments.every((comment, index) => {
    const other = right.comments[index];
    return (
      !!other &&
      comment.commentId === other.commentId &&
      comment.body === other.body &&
      comment.path === other.path &&
      comment.startLine === other.startLine &&
      comment.endLine === other.endLine
    );
  });
}

/** The working copy of an edit: what the teacher sees while editing, before saving. */
export interface GradingFeedbackWorkingCopy {
  readonly summary: string;
  readonly criteria: readonly { criterionId: string; feedback: string }[];
  readonly comments: readonly GradingFeedbackComment[];
}

/** @returns the editable copy of a draft (or of the publication when no draft exists yet) */
export function workingCopyOf(
  source: GradingFeedbackDraft | GradingFeedback | null | undefined,
): GradingFeedbackWorkingCopy {
  return {
    summary: source?.content.summary ?? '',
    criteria: (source?.content.criteria ?? []).map(criterion => ({ ...criterion })),
    comments: (source?.content.comments ?? []).map(comment => ({ ...comment })),
  };
}

/** Builds the textual edit of the working copy against what is stored in the draft. */
export function editOf(
  working: GradingFeedbackWorkingCopy,
  stored: GradingFeedbackDraft | GradingFeedback | null | undefined,
  removedComments: readonly string[],
): GradingFeedbackEdit {
  const edit: {
    summary?: string | null;
    criterionFeedback?: Record<string, string>;
    commentBodies?: Record<string, string>;
    removedComments?: readonly string[];
  } = {};

  const storedSummary = stored?.content.summary ?? '';
  if (working.summary !== storedSummary) {
    edit.summary = working.summary.trim() ? working.summary : null;
  }

  const criterionChanges: Record<string, string> = {};
  for (const criterion of working.criteria) {
    const original = stored?.content.criteria.find(
      item => item.criterionId === criterion.criterionId,
    );
    if ((original?.feedback ?? '') !== criterion.feedback) {
      criterionChanges[criterion.criterionId] = criterion.feedback;
    }
  }
  if (Object.keys(criterionChanges).length > 0) edit.criterionFeedback = criterionChanges;

  const commentChanges: Record<string, string> = {};
  for (const comment of working.comments) {
    const original = stored?.content.comments.find(item => item.commentId === comment.commentId);
    if (original && original.body !== comment.body) {
      commentChanges[comment.commentId] = comment.body;
    }
  }
  if (Object.keys(commentChanges).length > 0) edit.commentBodies = commentChanges;

  if (removedComments.length > 0) edit.removedComments = removedComments;

  return edit;
}

/** @returns whether the edit carries anything to save */
export function editHasChanges(edit: GradingFeedbackEdit): boolean {
  return (
    edit.summary !== undefined ||
    edit.criterionFeedback !== undefined ||
    edit.commentBodies !== undefined ||
    (edit.removedComments?.length ?? 0) > 0
  );
}
