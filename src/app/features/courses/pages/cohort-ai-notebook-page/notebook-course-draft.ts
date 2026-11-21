import {
  NotebookCourseSettings,
  NotebookCourseSettingsChange,
  NotebookResetPeriod,
} from '../../data-access/notebook-course-settings.models';

/** What the teacher is editing, as the controls hold it. */
export interface NotebookCourseDraft {
  readonly period: NotebookResetPeriod;
  /** WEEKLY '1'..'7'; MONTHLY '1'..'28' or '0' (last day); '' when DAILY. */
  readonly day: string;
  readonly hour: string;
  readonly minute: string;
  readonly limit: string;
  readonly files: string;
  readonly mb: string;
  readonly price: string;
  readonly notebookEnabled: boolean;
  readonly studentKeyEnabled: boolean;
}

/** Field of the draft with an invalid value. */
export type NotebookDraftField = 'day' | 'hour' | 'minute' | 'limit' | 'files' | 'mb' | 'price';

/** Whole number of the field, or null when it is not one. */
export function wholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The draft of what rules today in the course. */
export function draftOf(settings: NotebookCourseSettings): NotebookCourseDraft {
  const rules = settings.effective;
  return {
    period: rules.interactionPeriod ?? 'DAILY',
    day: rules.resetDay === null ? '' : String(rules.resetDay),
    hour: String(rules.resetHour ?? 0),
    minute: pad(rules.resetMinute ?? 0),
    limit: String(rules.interactionLimit ?? ''),
    files: String(rules.maxFiles ?? ''),
    mb: String(rules.maxFileMb ?? ''),
    price: String(rules.priceCredits ?? 0),
    notebookEnabled: rules.notebookEnabled ?? true,
    studentKeyEnabled: rules.studentKeyEnabled ?? false,
  };
}

/** The day a period starts on when the teacher picks it: Monday or the 1st. */
export function firstDayOf(period: NotebookResetPeriod): string {
  return period === 'DAILY' ? '' : '1';
}

/**
 * Most the teacher can set for a field; `null` when there is no cap. The teacher only edits with
 * their own key, where the upload limit is the only cap.
 */
export function ceilingOf(
  settings: NotebookCourseSettings,
  field: 'limit' | 'files' | 'mb',
): number | null {
  return field === 'mb' ? settings.uploadLimitMb : null;
}

/** Fields of the draft that the server would refuse, so the screen says it before saving. */
export function invalidFields(
  settings: NotebookCourseSettings,
  draft: NotebookCourseDraft,
): NotebookDraftField[] {
  const wrong: NotebookDraftField[] = [];
  const hour = wholeNumber(draft.hour);
  const minute = wholeNumber(draft.minute);
  if (hour === null || hour > 23) wrong.push('hour');
  if (minute === null || minute > 59) wrong.push('minute');
  if (draft.period !== 'DAILY' && draft.day === '') wrong.push('day');
  for (const field of ['limit', 'files', 'mb'] as const) {
    const value = wholeNumber(draft[field]);
    const top = ceilingOf(settings, field);
    if (value === null || value < 1 || (top !== null && value > top)) wrong.push(field);
  }
  if (wholeNumber(draft.price) === null) wrong.push('price');
  return wrong;
}

/**
 * The PUT body. A value equal to the institution's goes back as `null`, so it keeps following the
 * institution; the period and its day travel together because the day belongs to the period.
 */
export function changeOf(
  settings: NotebookCourseSettings,
  draft: NotebookCourseDraft,
): NotebookCourseSettingsChange {
  const inst = settings.defaults;
  const own = <T>(value: T, institution: T | null): T | null =>
    value === institution ? null : value;
  const day = draft.period === 'DAILY' ? null : Number(draft.day);
  const sameSchedule = draft.period === inst.interactionPeriod && day === inst.resetDay;
  return {
    interactionPeriod: sameSchedule ? null : draft.period,
    resetDay: sameSchedule ? null : day,
    resetHour: own(Number(draft.hour), inst.resetHour),
    resetMinute: own(Number(draft.minute), inst.resetMinute),
    interactionLimit: own(
      Number(draft.limit),
      inst.interactionPeriod === draft.period
        ? inst.interactionLimit
        : inst.interactionLimits[draft.period],
    ),
    maxFiles: own(Number(draft.files), inst.maxFiles),
    maxFileMb: own(Number(draft.mb), inst.maxFileMb),
    notebookEnabled: draft.notebookEnabled ? null : false,
    studentKeyEnabled: draft.studentKeyEnabled === inst.studentKeyEnabled ? null : false,
    priceCredits: own(Number(draft.price), inst.priceCredits),
  };
}
