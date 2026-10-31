import { I18nPort } from '../../../../../core/i18n';
import { ChallengeHistoryEntry } from '../../data-access/content-catalog.models';

/** The settings of a quiz the history snapshot keeps, in the order they are told. */
const CONFIG_FIELDS = [
  'gradeScale',
  'quizMode',
  'presentationMode',
  'navigation',
  'levelKind',
  'shuffleQuestions',
] as const;

/** How many questions a snapshot holds, or null when it holds none (a creation has no "before"). */
function questionCount(snapshot: unknown): number | null {
  const items = (snapshot as { items?: unknown } | null | undefined)?.items;
  return Array.isArray(items) ? items.length : null;
}

/** A setting as the professor reads it: a word of the composer, "sí"/"no", or the scale itself. */
function settingValue(field: string, value: unknown, i18n: I18nPort): string {
  if (field === 'shuffleQuestions') {
    return i18n.t(value === true ? 'quizHistory.config.yes' : 'quizHistory.config.no');
  }
  if (field === 'gradeScale') return String(value);
  return i18n.t(`quizHistory.config.values.${String(value)}`);
}

/** The settings that differ between two snapshots, each as "Navegación: Libre → Secuencial". */
function configChanges(before: unknown, after: unknown, i18n: I18nPort): string[] {
  const was = (before ?? {}) as Record<string, unknown>;
  const now = (after ?? {}) as Record<string, unknown>;
  return CONFIG_FIELDS.filter(
    field => was[field] !== undefined && now[field] !== undefined && was[field] !== now[field],
  ).map(
    field =>
      `${i18n.t(`quizHistory.config.fields.${field}`)}: ${settingValue(field, was[field], i18n)} → ${settingValue(field, now[field], i18n)}`,
  );
}

/** What changed in the questions, told by how many there were and are: that is all a snapshot can tell. */
function questionChange(before: unknown, after: unknown, i18n: I18nPort): string {
  const total = questionCount(after);
  const was = questionCount(before);
  if (total === null) return i18n.t('quizHistory.changeDetail');
  if (was === null) return i18n.t('quizHistory.questionDetail', { count: total });
  const delta = total - was;
  if (delta === 0) return i18n.t('quizHistory.questionsSameCount', { count: total });
  const key = delta > 0 ? 'questionsAdded' : 'questionsRemoved';
  const count = Math.abs(delta);
  return i18n.t(`quizHistory.${key}${count === 1 ? 'One' : ''}`, { count, total });
}

/**
 * What a history entry says it changed, in the professor's words. A snapshot keeps the questions of
 * each version under new ids (every save copies them), so a question cannot be followed from one
 * version to the next: the questions are told by count, and the settings by their values.
 * @param entry the entry as the backend sent it
 * @param restoredVersion the version a restore went back to, when the history knows it
 * @param i18n the translations
 * @returns one sentence, or two when a save changed the questions and the settings
 */
export function entryDetail(
  entry: ChallengeHistoryEntry,
  restoredVersion: number | undefined,
  i18n: I18nPort,
): string {
  const { before, after } = entry.detail;
  switch (entry.operation) {
    case 'DEACTIVATE':
      return i18n.t('quizHistory.deactivated');
    case 'EDIT_POINTS': {
      const affected = entry.detail['affectedCount'];
      return i18n.t('quizHistory.pointsDetail', {
        count: typeof affected === 'number' ? affected : 0,
      });
    }
    case 'RESTORE':
      return restoredVersion === undefined
        ? i18n.t('quizHistory.restoreDetailUnknown')
        : i18n.t('quizHistory.restoreDetail', { number: restoredVersion });
    case 'EDIT_QUESTION_TEXT': {
      const edited = entry.detail['editedItemIds'];
      const count = Array.isArray(edited) ? edited.length : 0;
      if (count === 0) return i18n.t('quizHistory.changeDetail');
      return i18n.t(`quizHistory.textDetail${count === 1 ? 'One' : ''}`, { count });
    }
    case 'EDIT_CONFIG': {
      const changes = configChanges(before, after, i18n);
      return changes.length > 0
        ? i18n.t('quizHistory.configDetail', { changes: changes.join('; ') })
        : i18n.t('quizHistory.changeDetail');
    }
    case 'CREATE': {
      const count = questionCount(after);
      if (count === null) return i18n.t('quizHistory.changeDetail');
      return i18n.t(`quizHistory.createDetail${count === 1 ? 'One' : ''}`, { count });
    }
    default: {
      const changes = configChanges(before, after, i18n);
      const questions = questionChange(before, after, i18n);
      return changes.length > 0
        ? `${questions} ${i18n.t('quizHistory.configDetail', { changes: changes.join('; ') })}`
        : questions;
    }
  }
}
