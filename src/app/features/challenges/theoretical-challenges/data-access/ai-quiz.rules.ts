import { DraftQuestion, DraftView } from './question-generator.models';
import { canApproveQuestion, describeDraftError } from './draft-review.rules';
import { failureMessage } from './question-generator.rules';
import { ImportResult } from './question-import';
import { TheoryItem } from './theory-bank.models';
import { TheoryTranslate } from './theory-translate';

/**
 * Building a whole quiz with AI: the steps the front chains from one request. It is the walk the
 * professor does by hand (ask, review the draft, import into the bank) without the screens in
 * between; the quiz only exists once the professor saves it.
 */
export type AiQuizStage = 'requesting' | 'generating' | 'reviewing' | 'importing';

/** The steps in the order they happen, to show the progress. */
export const AI_QUIZ_STAGES: readonly AiQuizStage[] = [
  'requesting',
  'generating',
  'reviewing',
  'importing',
];

/** Where the flow is: the current step and how many of that step's questions are done. */
export interface AiQuizProgress {
  stage: AiQuizStage;
  /** Questions already handled in the step (reviewed or imported); 0 in steps without a count. */
  done: number;
  /** Questions the step has; 0 in steps without a count. */
  total: number;
}

/** What ended up in the bank. */
export interface AiQuizResult {
  /** The generation request the questions came from. */
  requestId: string;
  /** The bank questions, in draft order and without repeats. */
  items: TheoryItem[];
  /** One line per imported question, to tell which ones did not get in. */
  imports: ImportResult[];
  /** Questions not approved on their own: the ones that could not be generated or were flagged as suspect. */
  skipped: number;
}

/** The step the flow failed in, to say what to do next. */
export type AiQuizFailureKind = 'generation' | 'review' | 'approval' | 'nothing' | 'importAll';

/**
 * A failure of the flow with the step that caused it. HTTP errors that are not about the flow
 * travel unwrapped, and the message is decided by {@link aiQuizErrorView}.
 */
export class AiQuizError extends Error {
  constructor(
    readonly kind: AiQuizFailureKind,
    readonly requestId?: string,
    readonly failureCode?: string,
    readonly detail?: unknown,
  ) {
    super(`ai-quiz:${kind}`);
    this.name = 'AiQuizError';
  }
}

/** What is done with the pending questions of a draft. */
export interface DraftReviewPlan {
  /** Approved on their own. */
  approve: DraftQuestion[];
  /** Discarded: they cannot be approved, or a person has to see them. */
  discard: DraftQuestion[];
}

/**
 * Decides what happens to each pending question when no professor reviews them one by one. What
 * the generator trusts is approved; what could not be generated and what it flagged as following
 * an instruction hidden in the material is discarded, because nobody read it and approving it
 * blind would take it into the course bank (HU86 CA7).
 * @param draft the draft as it is
 * @returns the questions to approve and to discard; the ones already reviewed are left alone
 */
export const planDraftReview = (draft: DraftView): DraftReviewPlan => {
  const pending = draft.questions.filter(question => question.reviewStatus === 'PENDING');
  const approvable = (question: DraftQuestion): boolean =>
    canApproveQuestion(question) && !question.source?.instructionSuspect;
  return {
    approve: pending.filter(approvable),
    discard: pending.filter(question => !approvable(question)),
  };
};

/**
 * The questions already approved plus the ones about to be, to know whether anything is left.
 * @param draft the draft as it is
 * @param plan what was decided
 * @returns how many questions are approved once the review ends
 */
export const approvedAfter = (draft: DraftView, plan: DraftReviewPlan): number =>
  draft.questions.filter(question => question.reviewStatus === 'APPROVED').length +
  plan.approve.length;

/**
 * Drops repeated bank questions: a quiz does not accept the same question twice
 * (`eachItemOnce`), and two draft positions may end up as the same bank question.
 * @param items the questions in draft order
 * @returns the same ones, without repeating a version
 */
export const uniqueByVersion = (items: readonly TheoryItem[]): TheoryItem[] =>
  items.filter(
    (item, index) => items.findIndex(other => other.itemVersionId === item.itemVersionId) === index,
  );

/** How a failure is told to the professor. */
export interface AiQuizErrorView {
  message: string;
  /** When the draft is left to review by hand, the request to take the professor to. */
  reviewRequestId?: string;
  /** Whether asking again as is makes sense: the service returns the same request for the same key. */
  retryable: boolean;
}

/**
 * Explains a failure of the flow in words, by the step it happened in.
 * @param error what failed
 * @param t translator
 * @returns the message, whether it can be repeated and where to go to review by hand
 */
export const aiQuizErrorView = (
  error: unknown,
  t: TheoryTranslate = key => key,
): AiQuizErrorView => {
  if (!(error instanceof AiQuizError)) {
    const view = describeDraftError(error, t);
    return { message: view.message, retryable: view.retryable };
  }
  switch (error.kind) {
    case 'generation':
      return { message: failureMessage(error.failureCode, t), retryable: false };
    case 'nothing':
      return {
        message: t('theoretical.aiQuiz.errors.nothing'),
        reviewRequestId: error.requestId,
        retryable: false,
      };
    case 'importAll':
      return {
        message: t('theoretical.aiQuiz.errors.importAll'),
        reviewRequestId: error.requestId,
        retryable: false,
      };
    case 'review':
    case 'approval':
    default: {
      const view = describeDraftError(error.detail, t);
      return {
        message: view.message,
        reviewRequestId: error.requestId,
        retryable: false,
      };
    }
  }
};
