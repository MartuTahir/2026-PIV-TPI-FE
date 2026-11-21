/** How often the notebook questions go back to zero. */
export type NotebookResetPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/** Key the course agent answers with: the institution's or the teacher's own. */
export type NotebookAnswerKey = 'INSTITUTION' | 'TEACHER';

/**
 * Values of the course notebook. In `configured` a `null` follows the institution; in `effective`
 * and `defaults` every value is set (`resetDay` is `null` only for a daily reset).
 */
export interface NotebookCourseValues {
  readonly maxFileMb: number | null;
  readonly maxFiles: number | null;
  readonly interactionLimit: number | null;
  readonly interactionPeriod: NotebookResetPeriod | null;
  /** WEEKLY 1..7 (1 = Monday); MONTHLY 1..28 or 0 = last day. */
  readonly resetDay: number | null;
  /** HH:mm, Córdoba time. */
  readonly resetTime: string | null;
  readonly notebookEnabled: boolean | null;
  readonly studentKeyEnabled: boolean | null;
  readonly questionPriceCredits: number | null;
}

/** Most a teacher may set while the course answers with the institution key. */
export interface NotebookCourseCeilings {
  readonly maxFileMb: number;
  readonly maxFiles: number;
  readonly interactionLimit: number;
  readonly interactionLimits: Readonly<Record<NotebookResetPeriod, number>>;
}

/** GET/PUT `/llm/courses/{courseId}/agent/notebook/settings`. */
export interface NotebookCourseSettings extends NotebookCourseValues {
  readonly effective: NotebookCourseValues;
  /** What the institution sets; `studentKeyEnabled` here is whether it allows the student key. */
  readonly defaults: NotebookCourseValues & {
    readonly interactionLimits: Readonly<Record<NotebookResetPeriod, number>>;
  };
  readonly ceilings: NotebookCourseCeilings;
  readonly updatedAt: string | null;
  readonly updatedBy: string | null;
  readonly answersWith: NotebookAnswerKey;
  /** False with the teacher key: the institution values are only a reference. */
  readonly ceilingsApply: boolean;
  /** Technical limit per file, the only one with the teacher key. */
  readonly uploadLimitMb: number;
}

/** PUT body: a field left out keeps what was set, a `null` goes back to the institution. */
export type NotebookCourseSettingsChange = Partial<NotebookCourseValues>;
