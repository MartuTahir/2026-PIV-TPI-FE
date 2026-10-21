import { HttpErrorResponse } from '@angular/common/http';

import {
  DraftCounts,
  DraftQuestion,
  DraftQuestionEdit,
  DraftView,
  GeneratedQuestionType,
  GeneratorProblem,
} from './question-generator.models';
import { TheoryTranslate } from './theory-translate';
import { describeGeneratorError } from './question-generator.rules';

/** Shortest statement llm-service accepts. */
export const STATEMENT_MIN_LENGTH = 10;
/** Longest statement llm-service accepts. */
export const STATEMENT_MAX_LENGTH = 500;
/** A multiple choice question has exactly this many options. */
export const MULTIPLE_CHOICE_OPTIONS = 4;
/** Longest option of a multiple choice question. */
export const OPTION_MAX_LENGTH = 200;
/** Longest answer of a single word question. */
export const SHORT_ANSWER_MAX_LENGTH = 40;
/** Shortest guide answer of an essay question. */
export const ESSAY_ANSWER_MIN_LENGTH = 20;
/** Longest guide answer of an essay question. */
export const ESSAY_ANSWER_MAX_LENGTH = 1000;
/** How many times a question can be regenerated. */
export const MAX_REGENERATIONS = 3;

/**
 * Checks an edition before sending it (E5). llm-service validates again.
 * @param type the type of the question, which the edition cannot change
 * @param edit the statement and the answer fields of the type
 * @returns the messages to show; empty when the edition can be sent
 */
export const validateQuestionEdit = (
  type: GeneratedQuestionType,
  edit: DraftQuestionEdit,
  t: TheoryTranslate = key => key,
): string[] => {
  const errors: string[] = [];
  const statement = edit.statement.trim();
  if (statement.length < STATEMENT_MIN_LENGTH || statement.length > STATEMENT_MAX_LENGTH) {
    errors.push(
      t('theoretical.draftReview.validation.statement', {
        min: STATEMENT_MIN_LENGTH,
        max: STATEMENT_MAX_LENGTH,
      }),
    );
  }
  switch (type) {
    case 'MULTIPLE_CHOICE': {
      const options = (edit.options ?? []).map(option => option.trim());
      if (options.length !== MULTIPLE_CHOICE_OPTIONS || options.some(option => option === '')) {
        errors.push(
          t('theoretical.draftReview.validation.options', { count: MULTIPLE_CHOICE_OPTIONS }),
        );
      } else if (new Set(options.map(option => option.toLowerCase())).size !== options.length) {
        errors.push(t('theoretical.draftReview.validation.distinct'));
      }
      if (options.some(option => option.length > OPTION_MAX_LENGTH)) {
        errors.push(
          t('theoretical.draftReview.validation.optionLength', { max: OPTION_MAX_LENGTH }),
        );
      }
      const index = edit.correctOptionIndex;
      if (
        index === undefined ||
        !Number.isInteger(index) ||
        index < 0 ||
        index >= MULTIPLE_CHOICE_OPTIONS
      ) {
        errors.push(t('theoretical.draftReview.validation.correctOption'));
      }
      break;
    }
    case 'TRUE_FALSE':
      if (edit.correctAnswer === undefined) {
        errors.push(t('theoretical.draftReview.validation.trueFalse'));
      }
      break;
    case 'SHORT_ANSWER': {
      const answer = (edit.expectedAnswer ?? '').trim();
      if (answer === '' || /\s/.test(answer)) {
        errors.push(t('theoretical.draftReview.validation.singleWord'));
      } else if (answer.length > SHORT_ANSWER_MAX_LENGTH) {
        errors.push(
          t('theoretical.draftReview.validation.answerLength', { max: SHORT_ANSWER_MAX_LENGTH }),
        );
      }
      break;
    }
    case 'OPEN_ANSWER': {
      const answer = (edit.expectedAnswer ?? '').trim();
      if (answer.length < ESSAY_ANSWER_MIN_LENGTH || answer.length > ESSAY_ANSWER_MAX_LENGTH) {
        errors.push(
          t('theoretical.draftReview.validation.essay', {
            min: ESSAY_ANSWER_MIN_LENGTH,
            max: ESSAY_ANSWER_MAX_LENGTH,
          }),
        );
      }
      break;
    }
  }
  return errors;
};

/**
 * The edition of a question as it is now, to start editing from it.
 * @param question the question of the draft
 * @returns its statement and the answer fields of its type
 */
export const editOf = (question: DraftQuestion): DraftQuestionEdit => {
  switch (question.type) {
    case 'MULTIPLE_CHOICE':
      return {
        statement: question.statement,
        options: [...(question.options ?? [])],
        correctOptionIndex: question.correctOptionIndex,
      };
    case 'TRUE_FALSE':
      return { statement: question.statement, correctAnswer: question.correctAnswer };
    default:
      return { statement: question.statement, expectedAnswer: question.expectedAnswer ?? '' };
  }
};

/**
 * Leaves in an edition only what E5 accepts for the type, trimmed.
 * @param type the type of the question
 * @param edit the edition typed by the professor
 * @returns the body of E5
 */
export const toQuestionEdit = (
  type: GeneratedQuestionType,
  edit: DraftQuestionEdit,
): DraftQuestionEdit => {
  const statement = edit.statement.trim();
  switch (type) {
    case 'MULTIPLE_CHOICE':
      return {
        statement,
        options: (edit.options ?? []).map(option => option.trim()),
        correctOptionIndex: edit.correctOptionIndex,
      };
    case 'TRUE_FALSE':
      return { statement, correctAnswer: edit.correctAnswer };
    default:
      return { statement, expectedAnswer: (edit.expectedAnswer ?? '').trim() };
  }
};

/**
 * Whether a question can be approved: one that could not be generated can only
 * be regenerated or discarded (HU86 CA7).
 */
export const canApproveQuestion = (question: DraftQuestion): boolean => !question.generationFailed;

/** Whether the question can still be regenerated. */
export const canRegenerate = (question: DraftQuestion): boolean => question.regenerationsLeft > 0;

/**
 * Whether the whole set can be approved: in review, nothing pending and at
 * least one question approved. llm-service checks it again.
 */
export const canApproveDraft = (draft: DraftView): boolean =>
  draft.status === 'IN_REVIEW' && draft.counts.pending === 0 && draft.counts.approved > 0;

/**
 * Counts the questions in each review state.
 * @param questions the questions of the draft
 * @returns how many are pending, approved and discarded
 */
export const countsOf = (questions: DraftQuestion[]): DraftCounts => ({
  pending: questions.filter(question => question.reviewStatus === 'PENDING').length,
  approved: questions.filter(question => question.reviewStatus === 'APPROVED').length,
  discarded: questions.filter(question => question.reviewStatus === 'DISCARDED').length,
});

/**
 * Puts the answer of E5, E6 or E7 in the draft, without reading it again.
 * @param draft the draft shown
 * @param question the question as llm-service returned it
 * @returns the draft with that question replaced and the counts updated
 */
export const withQuestion = (draft: DraftView, question: DraftQuestion): DraftView => {
  const questions = draft.questions.map(current =>
    current.id === question.id ? question : current,
  );
  return { ...draft, questions, counts: countsOf(questions) };
};

/** The 409 codes of the draft (contract with Tema 07, section 6). */
export type DraftConflict =
  | 'request_not_ready'
  | 'draft_not_editable'
  | 'regeneration_limit_reached'
  | 'pending_questions'
  | 'retired_sources'
  | 'version_in_review_exists';

/** What the review page shows after a failed action on the draft. */
export interface DraftErrorView {
  message: string;
  /** The 409 code, when it is one the page reacts to. */
  conflict?: DraftConflict;
  /** Questions to highlight: the pending ones or the ones from retired material. */
  questionIds: string[];
  /** Whether the same action can be retried as is (a 503, a timeout). */
  retryable: boolean;
}

const DRAFT_CONFLICT_MESSAGES: Record<DraftConflict, string> = {
  request_not_ready: 'theoretical.draftReview.conflicts.requestNotReady',
  draft_not_editable: 'theoretical.draftReview.conflicts.draftNotEditable',
  regeneration_limit_reached: 'theoretical.draftReview.conflicts.regenerationLimitReached',
  pending_questions: 'theoretical.draftReview.conflicts.pendingQuestions',
  retired_sources: 'theoretical.draftReview.conflicts.retiredSources',
  version_in_review_exists: 'theoretical.draftReview.conflicts.versionInReviewExists',
};

const isDraftConflict = (code: string | undefined): code is DraftConflict =>
  code !== undefined && code in DRAFT_CONFLICT_MESSAGES;

/**
 * Explains a failed action on the draft, deciding by `status` and `error`.
 * @param error what the call failed with
 * @returns the message, the conflict code and the questions to highlight
 */
export const describeDraftError = (
  error: unknown,
  t: TheoryTranslate = key => key,
): DraftErrorView => {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    const problem: GeneratorProblem =
      error.error !== null && typeof error.error === 'object'
        ? (error.error as GeneratorProblem)
        : {};
    if (isDraftConflict(problem.error)) {
      return {
        message: t(DRAFT_CONFLICT_MESSAGES[problem.error], { max: MAX_REGENERATIONS }),
        conflict: problem.error,
        questionIds: problem.pendingQuestionIds ?? problem.affectedQuestionIds ?? [],
        retryable: false,
      };
    }
    return {
      message: t('theoretical.draftReview.errors.changed'),
      questionIds: [],
      retryable: false,
    };
  }
  if (error instanceof HttpErrorResponse && error.status === 404) {
    return {
      message: t('theoretical.draftReview.errors.notFound'),
      questionIds: [],
      retryable: false,
    };
  }
  const generic = describeGeneratorError(error, t);
  return { message: generic.message, questionIds: [], retryable: generic.retryable };
};
