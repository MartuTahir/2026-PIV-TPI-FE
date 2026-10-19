import type { HelpTopic } from '../../../core/ui/help-hint/help-hint.models';

/** Approved review definitions; source metadata stays in the test-only help-sources file. */
export const PRACTICAL_REVIEW_HELP_TOPICS: Readonly<Record<'grade' | 'review', HelpTopic>> = {
  grade: {
    id: 'practicalReviewGrade',
    titleKey: 'practicalReview.help.grade.title',
    stepKeys: [
      'practicalReview.help.grade.step1',
      'practicalReview.help.grade.step2',
      'practicalReview.help.grade.step3',
    ],
  },
  review: {
    id: 'practicalReviewContents',
    titleKey: 'practicalReview.help.review.title',
    stepKeys: [
      'practicalReview.help.review.step1',
      'practicalReview.help.review.step2',
      'practicalReview.help.review.step3',
    ],
  },
};
