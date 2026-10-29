import type { GenericAchievementBadge } from '@2026-p4-fe/ui';

import type { I18nPort } from '../../../../core/i18n';
import { insigniaArtOf, insigniaColorOf } from '../../ui/badge-icons/insignia-art';
import { badgeDescription, badgeName } from './badge-text';
import { CRITERIA_WITH_VALUE, type StudentBadge } from './badges.models';

/** Longest free description a showcase card shows; a longer one would overflow the card. */
export const MAX_REASON_LENGTH = 140;

/**
 * Cuts a free text to {@link MAX_REASON_LENGTH} characters, at a word, with an ellipsis.
 * @param text free text, e.g. the description a badge came with
 * @returns the text, shortened when it is too long
 */
export function clampReason(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= MAX_REASON_LENGTH) return clean;
  const cut = clean.slice(0, MAX_REASON_LENGTH - 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord > MAX_REASON_LENGTH / 2 ? cut.slice(0, atWord) : cut).trimEnd()}…`;
}

/**
 * Why a badge is earned: its criterion in words ("Sección completada sin perder vidas", with its
 * value when it has one, e.g. "XP mínimo acumulado: 500"), or the badge's own description when it
 * has no known criterion (the system badges).
 * @param i18n translation port
 * @param badge the student's badge
 * @returns the reason, or empty when there is none
 */
export function badgeReason(i18n: I18nPort, badge: StudentBadge): string {
  const key = `badges.criteria.${badge.criterion}`;
  if (!badge.criterion || !i18n.has(key)) return clampReason(badgeDescription(i18n, badge));
  const label = i18n.t(key);
  return CRITERIA_WITH_VALUE.has(badge.criterion) && badge.valueCriterion != null
    ? `${label}: ${badge.valueCriterion}`
    : label;
}

/**
 * Award date in the active language (dd/mm/yyyy in Spanish).
 * @param i18n translation port
 * @param isoDate ISO-8601 instant
 * @returns the date, or empty when unknown
 */
export function badgeDate(i18n: I18nPort, isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(
    i18n.lang() === 'en' ? 'en-US' : i18n.lang() === 'pt' ? 'pt-BR' : 'es-AR',
    {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    },
  ).format(date);
}

/**
 * A student's badge for the UI kit showcase. An earned one says why it was earned and when
 * ("Sección completada sin perder vidas · Obtenida el 12/10/2026"); a pending one, what earns it.
 * @param i18n translation port
 * @param badge the student's badge
 * @param earned whether the student already has it
 * @returns the showcase item
 */
export function badgeShowcaseItem(
  i18n: I18nPort,
  badge: StudentBadge,
  earned: boolean,
  imageUrl?: string,
): GenericAchievementBadge {
  const reason = badgeReason(i18n, badge);
  const date = earned ? badgeDate(i18n, badge.grantedIn) : '';
  const when = date ? i18n.t('badges.mine.earnedOn', { date }) : '';
  const description = [reason, when].filter(Boolean).join(' · ');
  return {
    id: badge.badgeId,
    label: badgeName(i18n, badge),
    imageUrl,
    imageAlt: '',
    art: insigniaArtOf(badge.code),
    // Badges sharing an art (bronze, silver and gold milestones) differ by their own color
    color: insigniaColorOf(badge.code),
    earned,
    description: description || undefined,
  };
}
