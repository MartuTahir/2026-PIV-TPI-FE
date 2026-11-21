import type { NotebookCourseSettings } from '../../data-access/notebook-course-settings.models';

const INSTITUTION = {
  maxFileMb: 20,
  maxFiles: 10,
  interactionLimit: 200,
  interactionPeriod: 'WEEKLY' as const,
  resetDay: 1,
  resetTime: '00:00',
  notebookEnabled: true,
  studentKeyEnabled: true,
  questionPriceCredits: 50,
};

/** A course that set nothing and answers with the institution key. */
export function settingsFixture(
  overrides: Partial<NotebookCourseSettings> = {},
): NotebookCourseSettings {
  return {
    maxFileMb: null,
    maxFiles: null,
    interactionLimit: null,
    interactionPeriod: null,
    resetDay: null,
    resetTime: null,
    notebookEnabled: null,
    studentKeyEnabled: null,
    questionPriceCredits: null,
    effective: INSTITUTION,
    defaults: { ...INSTITUTION, interactionLimits: { DAILY: 40, WEEKLY: 200, MONTHLY: 800 } },
    ceilings: {
      maxFileMb: 24,
      maxFiles: 50,
      interactionLimit: 1000,
      interactionLimits: { DAILY: 200, WEEKLY: 1000, MONTHLY: 3000 },
    },
    updatedAt: null,
    updatedBy: null,
    answersWith: 'INSTITUTION',
    ceilingsApply: true,
    uploadLimitMb: 25,
    ...overrides,
  };
}
