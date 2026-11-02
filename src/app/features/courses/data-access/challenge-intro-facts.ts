import { I18nParams } from '../../../core/i18n';
import { ChallengeIntro } from './challenge-intro.service';

/** One fact of the rules of an attempt, already in words. */
export interface IntroFact {
  key: string;
  label: string;
  value: string;
}

/** Translator of the introduction keys (`courses.challengeIntro.*`). */
export type IntroTranslate = (key: string, params?: I18nParams) => string;

/**
 * Attempts in words: unlimited, used of total once the history is read, or only the total while
 * it is not, so a screen never claims «0 used» it does not know.
 * @param retries attempts the challenge allows, or null when unlimited
 * @param used attempts the student already used, or null while the history is unknown
 * @param t translator of the introduction keys
 * @returns the attempts fact value
 */
export function introAttemptsValue(
  retries: number | null,
  used: number | null,
  t: IntroTranslate,
): string {
  if (retries === null) return t('facts.unlimited');
  if (used === null) return t('facts.attemptsTotal', { total: retries });
  return t('facts.attemptsOf', { used, total: retries });
}

/**
 * The rules that decide how an attempt goes, only the ones the challenge defines. Shared by the
 * introduction and the launch wizard, so both say the same thing with the same words.
 * @param intro the introduction the Motor returned
 * @param t translator of the introduction keys
 * @param attempts the attempts fact value, from {@link introAttemptsValue}
 * @param formatDate formats the due date of the challenge
 * @returns the facts, in display order
 */
export function introFacts(
  intro: ChallengeIntro,
  t: IntroTranslate,
  attempts: string,
  formatDate: (value: string) => string,
): IntroFact[] {
  const facts: IntroFact[] = [];
  facts.push({ key: 'attempts', label: t('facts.attempts'), value: attempts });
  facts.push({
    key: 'time',
    label: t('facts.time'),
    value:
      intro.timeLimitMinutes === null
        ? t('facts.noTimeLimit')
        : t('facts.minutes', { minutes: intro.timeLimitMinutes }),
  });
  if (intro.approvalThreshold !== null) {
    facts.push({
      key: 'threshold',
      label: t('facts.threshold'),
      value: t(intro.thresholdInclusive ? 'facts.thresholdFrom' : 'facts.thresholdAbove', {
        score: intro.approvalThreshold,
      }),
    });
  }
  if (intro.dueDate) {
    facts.push({ key: 'due', label: t('facts.due'), value: formatDate(intro.dueDate) });
  }
  if (intro.xp !== null) {
    facts.push({
      key: 'xp',
      label: t('facts.xp'),
      value: t('facts.xpValue', { amount: intro.xp }),
    });
  }
  if (intro.coins !== null) {
    facts.push({
      key: 'coins',
      label: t('facts.coins'),
      value: t('facts.coinsValue', { amount: intro.coins }),
    });
  }
  return facts;
}

/**
 * A date the way the introduction says it: day and time, in the language of the page.
 * @param value ISO date
 * @param locale locale of the page
 * @returns the date in words, or the value itself when it is not a date
 */
export function formatIntroDate(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
