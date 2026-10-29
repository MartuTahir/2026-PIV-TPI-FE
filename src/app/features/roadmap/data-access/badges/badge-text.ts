import type { I18nPort } from '../../../../core/i18n';
import { type BadgeCriterion, type BadgeType, describeBadge } from './badges.models';

/** What the texts of a badge are built from; a catalog badge and a student's badge both fit. */
export interface BadgeTextSource {
  /** Icon code. The 8 fixed badges of the platform have theirs in `SYSTEM_SEED_NAMES`. */
  code: string;
  name: string;
  description?: string;
  type: BadgeType;
  criterion?: BadgeCriterion;
  valueCriterion?: number;
}

/**
 * Name each fixed badge of the platform was seeded with (Spanish), by icon code. A badge is one of
 * them when it has that icon and that name: a teacher can pick the same icon but not the same name
 * (names are unique in a course), so a badge of the course is never taken for a fixed one.
 */
const SYSTEM_SEED_NAMES: Record<string, string> = {
  badge_first_steps: 'Primeros pasos',
  badge_explorer: 'Explorador',
  badge_marathon: 'Maratón',
  badge_pioneer: 'Pionero',
  badge_perfect_section: 'Sección perfecta',
  badge_first_try: 'A la primera',
  badge_second_chance: 'Segunda oportunidad',
  badge_elite_zone: 'Zona de élite',
};

function systemKey(badge: BadgeTextSource, field: 'name' | 'description'): string | null {
  const code = badge.code?.toLowerCase();
  return code && SYSTEM_SEED_NAMES[code] === badge.name ? `badges.system.${code}.${field}` : null;
}

/**
 * Name of a badge in the active language. The fixed badges of the platform are stored in Spanish;
 * the others are the teacher's own text and are shown as written.
 * @param i18n translation port
 * @param badge the badge
 * @returns the name to show
 */
export function badgeName(i18n: I18nPort, badge: BadgeTextSource): string {
  const key = systemKey(badge, 'name');
  return key && i18n.has(key) ? i18n.t(key) : badge.name;
}

/**
 * Description of a badge in the active language. A fixed badge of the platform is translated; one
 * of a teacher whose description is the one built from its rule (not something they wrote) says
 * its rule in the active language; any other text is shown as written.
 * @param i18n translation port
 * @param badge the badge
 * @returns the description to show
 */
export function badgeDescription(i18n: I18nPort, badge: BadgeTextSource): string {
  const key = systemKey(badge, 'description');
  if (key && i18n.has(key)) return i18n.t(key);
  const stored = badge.description ?? '';
  if (stored === '' || stored !== describeBadge(badge)) return stored;
  return ruleText(i18n, badge) || stored;
}

/** The rule of a badge as a sentence, for a description the system built. */
function ruleText(i18n: I18nPort, badge: BadgeTextSource): string {
  if (badge.type === 'PER_NODE') return i18n.t('badges.rule.perNodeAuto');
  const criterion = badge.criterion;
  if (!criterion) return '';
  if (criterion === 'SPECIFIC_MANDATORY_NODE') return i18n.t(`badges.criteria.${criterion}`);
  const key = `badges.rule.${criterion}`;
  return i18n.has(key) ? i18n.t(key, { value: badge.valueCriterion ?? '', node: '' }) : '';
}
