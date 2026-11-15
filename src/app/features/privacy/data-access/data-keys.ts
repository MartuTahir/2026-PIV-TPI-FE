import type { I18nPort } from '../../../core/i18n';

export type DataSection = 'profile' | 'security' | 'activity' | 'records' | 'other';

/** The groups of the screen, in the order the person reads them. */
export const DATA_SECTIONS: readonly DataSection[] = [
  'profile',
  'security',
  'activity',
  'records',
  'other',
];

/**
 * What users keeps and how it is treated (category A to D) and the group each datum belongs to.
 * The back end sends the category; this is the fallback when it does not, and the grouping.
 */
const CATALOG: Readonly<Record<string, { category: string; section: DataSection }>> = {
  'users.profile': { category: 'A', section: 'profile' },
  'users.preferences': { category: 'A', section: 'profile' },
  'users.profile_history': { category: 'B', section: 'profile' },
  'users.identity': { category: 'C', section: 'profile' },
  'users.credentials': { category: 'A', section: 'security' },
  'users.sessions': { category: 'A', section: 'security' },
  'users.linked_accounts': { category: 'A', section: 'security' },
  'users.permissions': { category: 'A', section: 'security' },
  'users.activity': { category: 'B', section: 'activity' },
  'users.login_history': { category: 'B', section: 'activity' },
  'users.outbox': { category: 'B', section: 'activity' },
  'users.processed_events': { category: 'D', section: 'activity' },
  'users.data_requests': { category: 'C', section: 'records' },
  'users.signup_requests': { category: 'B', section: 'records' },
  'users.terms_acceptances': { category: 'C', section: 'records' },
  'users.audit_trails': { category: 'C', section: 'records' },
};

/** Every datum users documents. */
export const KNOWN_DATA_KEYS: readonly string[] = Object.keys(CATALOG);

/** The category of a datum: the one the back end sent, or the one users documents for it. */
export function dataKeyCategory(term: { dataKey: string; category?: string | null }): string {
  return String(term.category ?? CATALOG[term.dataKey]?.category ?? '');
}

/** A is deleted at once on closing the account: its term is never edited, in any view. */
export function isImmediate(term: { dataKey: string; category?: string | null }): boolean {
  return dataKeyCategory(term) === 'A';
}

export function dataKeySection(dataKey: string): DataSection {
  return CATALOG[dataKey]?.section ?? 'other';
}

/** The last part of a key, readable: `users.login_history` becomes "Login history". */
export function humanizeDataKey(dataKey: string): string {
  const last = dataKey.split('.').pop() ?? dataKey;
  const text = last.replaceAll('_', ' ').trim();
  return text.replace(/^./, first => first.toUpperCase());
}

/** The name of a datum in the language of the person; a key with no text is never shown raw. */
export function dataKeyName(i18n: I18nPort, dataKey: string): string {
  const key = `privacy.dataKeys.${dataKey}`;
  const text = i18n.t(key);
  return text && text !== key ? text : humanizeDataKey(dataKey);
}

/** Days as a person says them: years when the term is whole years, days otherwise. */
export function formatDays(i18n: I18nPort, days: number): string {
  if (days === 0) return i18n.t('privacy.terms.immediate');
  if (days >= 365 && days % 365 === 0) {
    return i18n.t(days === 365 ? 'privacy.terms.yearOne' : 'privacy.terms.years', {
      years: days / 365,
    });
  }
  return i18n.t(days === 1 ? 'privacy.terms.dayOne' : 'privacy.terms.days', { days });
}
