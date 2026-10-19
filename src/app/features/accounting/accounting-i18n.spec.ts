import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../../assets/i18n/en.json';
import es from '../../../assets/i18n/es.json';
import { I18nPort } from '../../core/i18n';
import { FakeI18nPort } from '../../core/i18n/i18n-testing';
import { ITEM_REJECTION_CODES } from './data-access/accounting-error';
import type { AccountingLoadErrorKind } from './data-access/accounting-error';
import type {
  BackendCoinMovementType,
  BackendItemStatus,
  BackendLifeMovementType,
} from './data-access/accounting-http/backend-accounting.dto';
import type { CustomRangeProblem } from './data-access/accounting-movements';
import { COURSES_FIXTURE } from './data-access/accounting.fixtures';
import { ITEM_SCOPE_SECTIONS } from './data-access/accounting.models';
import type { PurchaseKind } from './data-access/accounting.models';
import { EconomyStatsComponent } from './ui/economy-stats/economy-stats.component';

/** Flattens a nested dictionary into dot-separated keys, e.g. `accounting.page.title`. */
function flatten(node: unknown, prefix = ''): Record<string, string> {
  if (typeof node !== 'object' || node === null) return { [prefix]: String(node) };
  return Object.entries(node).reduce<Record<string, string>>(
    (flat, [key, value]) => ({ ...flat, ...flatten(value, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

const ES = flatten(es);
const EN = flatten(en);

/**
 * Every failure the feature explains with its own copy: each one needs its translation. The ones
 * common to every service (session, forbidden, unavailable) show the interceptor message.
 */
const ERROR_KINDS: AccountingLoadErrorKind[] = [
  'no-account',
  'provisioning',
  'inactive',
  'busy',
  'client-error',
  'unknown',
];
const ITEM_STATUSES: BackendItemStatus[] = ['AVAILABLE', 'EQUIPPED', 'RESERVED', 'CONSUMED'];
const COIN_TYPES: BackendCoinMovementType[] = [
  'CHALLENGE_CREDIT',
  'DIRECT_PURCHASE_DEBIT',
  'AUCTION_WIN_DEBIT',
  'COINS_REVERSAL',
];
const LIFE_TYPES: BackendLifeMovementType[] = [
  'INITIAL_CREDIT',
  'CHALLENGE_DEDUCT',
  'CHALLENGE_RECOVERY_CREDIT',
  'LIFE_PURCHASE_CREDIT',
  'LIFE_REVERSAL',
];

const PURCHASE_KINDS: PurchaseKind[] = ['DIRECT_PURCHASE', 'AUCTION_BID'];
const RANGE_PROBLEMS: CustomRangeProblem[] = ['incomplete', 'invalid', 'future'];

const keysBuiltInCode = (): string[] => [
  ...ITEM_SCOPE_SECTIONS.flatMap(section => [section.labelKey, section.descriptionKey]),
  ...ERROR_KINDS.flatMap(kind => [
    `accounting.errors.${kind}.title`,
    `accounting.errors.${kind}.description`,
  ]),
  ...ITEM_STATUSES.map(status => `accounting.itemStatus.${status}`),
  ...COIN_TYPES.map(type => `accounting.movements.kinds.coins.${type}`),
  ...LIFE_TYPES.map(type => `accounting.movements.kinds.lives.${type}`),
  ...COIN_TYPES.map(type => `accounting.movements.types.coins.${type}`),
  ...LIFE_TYPES.map(type => `accounting.movements.types.lives.${type}`),
  'accounting.movements.origins.market',
  'accounting.movements.origins.challenge',
  ...PURCHASE_KINDS.map(kind => `accounting.purchases.kinds.${kind}`),
  ...RANGE_PROBLEMS.map(problem => `accounting.movements.range.${problem}`),
  'accounting.errors.busy.wait',
  'accounting.errors.general.title',
  ...ITEM_REJECTION_CODES.map(code => `accounting.inventory.rejected.${code}`),
  'accounting.inventory.saveBusy',
  'accounting.inventory.saveInactive',
];

describe('accounting translations', () => {
  it('has the same accounting keys in Spanish and English', () => {
    const accountingKeys = (dictionary: Record<string, string>): string[] =>
      Object.keys(dictionary)
        .filter(key => key.startsWith('accounting.'))
        .sort();

    expect(accountingKeys(EN)).toEqual(accountingKeys(ES));
  });

  it('translates every code the backend sends, in both languages', () => {
    const missing = keysBuiltInCode().filter(key => !(key in ES) || !(key in EN));

    expect(missing).toEqual([]);
  });

  it('shows the copy and the numbers in English once the user picks it', async () => {
    const i18n = new FakeI18nPort(EN);
    TestBed.configureTestingModule({ providers: [{ provide: I18nPort, useValue: i18n }] });
    await i18n.setLang('en');
    const fixture = TestBed.createComponent(EconomyStatsComponent);
    fixture.componentRef.setInput('course', { ...COURSES_FIXTURE[0], coins: 1234 });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Lives');
    expect(text).toContain('See movements');
    expect(text).toContain('1,234');
    expect(text).not.toContain('Vidas');
  });
});
