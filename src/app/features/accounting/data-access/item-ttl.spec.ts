import { describe, expect, it } from 'vitest';

import type { RegionalFormatService } from '../../../core/format';
import { FakeI18nPort } from '../../../core/i18n/i18n-testing';
import { formatItemTtl, isNotActivatedTtl } from './item-ttl';

describe('formatItemTtl and isNotActivatedTtl', () => {
  const dictionary: Record<string, string> = {
    'accounting.inventory.ttlNotActivatedOne': 'Se activa al equiparlo · dura {{ n }} minuto',
    'accounting.inventory.ttlNotActivatedMany': 'Se activa al equiparlo · dura {{ n }} minutos',
    'accounting.inventory.ttlActivated': 'Vence {{ date }}',
    'accounting.inventory.ttlExpired': 'Venció {{ date }}',
  };
  const i18n = new FakeI18nPort(dictionary);
  const regionalFormat = {
    dateTime: (val: unknown) => (val === '2099-10-20T14:30:00Z' ? '20/10/2099 11:30' : String(val)),
  } as unknown as RegionalFormatService;

  it('recognizes a not-activated TTL item', () => {
    expect(isNotActivatedTtl({ durationMinutes: 30, expiresAt: null })).toBe(true);
    expect(isNotActivatedTtl({ durationMinutes: 1, expiresAt: undefined })).toBe(true);
    expect(isNotActivatedTtl({ durationMinutes: 30, expiresAt: '2099-10-20T14:30:00Z' })).toBe(
      false,
    );
    expect(isNotActivatedTtl({ durationMinutes: null, expiresAt: null })).toBe(false);
    expect(isNotActivatedTtl({ durationMinutes: undefined, expiresAt: undefined })).toBe(false);
  });

  it('formats not-activated TTL items with singular for 1 minute', () => {
    const text = formatItemTtl({ durationMinutes: 1, expiresAt: null }, i18n, regionalFormat);
    expect(text).toBe('Se activa al equiparlo · dura 1 minuto');
  });

  it('formats not-activated TTL items with plural for multiple minutes', () => {
    const text = formatItemTtl({ durationMinutes: 30, expiresAt: null }, i18n, regionalFormat);
    expect(text).toBe('Se activa al equiparlo · dura 30 minutos');
  });

  it('formats activated TTL items with expiration date and time in Buenos Aires', () => {
    const text = formatItemTtl(
      { durationMinutes: 60, expiresAt: '2099-10-20T14:30:00Z' },
      i18n,
      regionalFormat,
    );
    expect(text).toBe('Vence 20/10/2099 11:30');
  });

  it('formats a TTL item whose expiration is in the past as expired', () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const past = new Date(Date.now() - 3_600_000).toISOString();
    const fmt = { dateTime: (val: unknown) => String(val) } as unknown as RegionalFormatService;

    expect(formatItemTtl({ durationMinutes: 60, expiresAt: future }, i18n, fmt)).toBe(
      `Vence ${future}`,
    );
    expect(formatItemTtl({ durationMinutes: 60, expiresAt: past }, i18n, fmt)).toBe(
      `Venció ${past}`,
    );
  });

  it('returns null for items with charges (no durationMinutes or expiresAt)', () => {
    expect(
      formatItemTtl({ durationMinutes: null, expiresAt: null }, i18n, regionalFormat),
    ).toBeNull();
    expect(formatItemTtl({}, i18n, regionalFormat)).toBeNull();
  });
});
