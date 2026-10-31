import type { TimelineItem } from '../evidence-panel.models';

/** The event types the work profile reads: the code that changed and the moments the student left. */
export const WORK_PROFILE_TYPES: readonly string[] = [
  'APP_FOCUS_GAINED',
  'APP_FOCUS_LOST',
  'EDITOR_INSERTION',
  'EDITOR_PASTE',
  'FILE_CHANGED',
];

/** A stretch in which the app was not in the foreground; `toMs` is null while it was still away. */
export interface FocusAbsence {
  readonly fromMs: number;
  readonly toMs: number | null;
  /** Milliseconds away; for an open absence, up to the last event read. */
  readonly durationMs: number;
}

/** One point of the code of the attempt: how many lines it had after a change. */
export interface CodePoint {
  readonly atMs: number;
  readonly lines: number;
}

/** A moment text came from outside the keyboard: a paste or a block inserted at once. */
export interface ExternalInsertion {
  readonly atMs: number;
  readonly type: 'EDITOR_PASTE' | 'EDITOR_INSERTION';
  readonly file: string | null;
  readonly lines: number | null;
}

type Fact = Pick<TimelineItem, 'type' | 'serverTs'> & Partial<Pick<TimelineItem, 'preview'>>;

const byTime = (left: Fact, right: Fact): number =>
  Date.parse(left.serverTs) - Date.parse(right.serverTs);

/**
 * The stretches the app lost the foreground, paired from the focus events in time order. A second loss
 * without a gain in between keeps the first start; a gain with nothing open is ignored. An absence still
 * open at the end counts up to the last event read, and says so by its null end.
 */
export function focusAbsences(facts: readonly Fact[]): readonly FocusAbsence[] {
  const sorted = [...facts].sort(byTime);
  const lastMs = sorted.length ? Date.parse(sorted[sorted.length - 1].serverTs) : 0;
  const result: FocusAbsence[] = [];
  let openedMs: number | null = null;
  for (const fact of sorted) {
    const atMs = Date.parse(fact.serverTs);
    if (fact.type === 'APP_FOCUS_LOST' && openedMs === null) {
      openedMs = atMs;
    } else if (fact.type === 'APP_FOCUS_GAINED' && openedMs !== null) {
      result.push({ fromMs: openedMs, toMs: atMs, durationMs: Math.max(0, atMs - openedMs) });
      openedMs = null;
    }
  }
  if (openedMs !== null) {
    result.push({ fromMs: openedMs, toMs: null, durationMs: Math.max(0, lastMs - openedMs) });
  }
  return result;
}

/** Total time away from the app across the absences. */
export function totalAbsenceMs(absences: readonly FocusAbsence[]): number {
  return absences.reduce((sum, absence) => sum + absence.durationMs, 0);
}

/**
 * The running line count of the attempt from the file changes in time order. A change that removes more
 * lines than the code has leaves it at zero; it is a trend to read, not the exact size of the files.
 */
export function cumulativeCode(facts: readonly Fact[]): readonly CodePoint[] {
  let lines = 0;
  return [...facts]
    .filter(fact => fact.type === 'FILE_CHANGED')
    .sort(byTime)
    .map(fact => {
      lines = Math.max(
        0,
        lines + (fact.preview?.addedLines ?? 0) - (fact.preview?.removedLines ?? 0),
      );
      return { atMs: Date.parse(fact.serverTs), lines };
    });
}

/** The pastes and the blocks inserted at once, in time order, for marking on the code. */
export function externalInsertions(facts: readonly Fact[]): readonly ExternalInsertion[] {
  return [...facts]
    .filter(fact => fact.type === 'EDITOR_PASTE' || fact.type === 'EDITOR_INSERTION')
    .sort(byTime)
    .map(fact => ({
      atMs: Date.parse(fact.serverTs),
      type: fact.type as ExternalInsertion['type'],
      file: fact.preview?.subject ?? null,
      lines: fact.preview?.lines ?? null,
    }));
}

/** Whole minutes and seconds of a duration, for a sentence: "3 min 05 s". */
export function formatDuration(durationMs: number): { minutes: number; seconds: number } {
  const total = Math.max(0, Math.round(durationMs / 1000));
  return { minutes: Math.floor(total / 60), seconds: total % 60 };
}
