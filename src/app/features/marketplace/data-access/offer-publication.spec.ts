import {
  formatPublicationExpiry,
  isPublicationExpired,
  parseMarketDateTime,
  publicationState,
  publicationStatusView,
} from './offer-publication';

const NOW = new Date(2026, 9, 4, 12, 0);

describe('parseMarketDateTime', () => {
  it('reads a LocalDateTime without offset as local time', () => {
    expect(parseMarketDateTime('2026-10-11T18:30:00')).toEqual(new Date(2026, 9, 11, 18, 30));
  });

  it('accepts fractional seconds', () => {
    expect(parseMarketDateTime('2026-10-11T18:30:00.123456')).toEqual(
      new Date(2026, 9, 11, 18, 30),
    );
  });

  it('honours an explicit offset', () => {
    expect(parseMarketDateTime('2026-10-11T18:30:00Z')?.getTime()).toBe(
      Date.UTC(2026, 9, 11, 18, 30),
    );
  });

  it('returns undefined for missing or malformed values', () => {
    expect(parseMarketDateTime(undefined)).toBeUndefined();
    expect(parseMarketDateTime(null)).toBeUndefined();
    expect(parseMarketDateTime('')).toBeUndefined();
    expect(parseMarketDateTime('mañana')).toBeUndefined();
  });
});

describe('isPublicationExpired', () => {
  it('is false when the offer has no deadline', () => {
    expect(isPublicationExpired(undefined, NOW)).toBe(false);
  });

  it('is false before the deadline and true from the deadline on', () => {
    expect(isPublicationExpired('2026-10-04T12:01:00', NOW)).toBe(false);
    expect(isPublicationExpired('2026-10-04T12:00:00', NOW)).toBe(true);
    expect(isPublicationExpired('2026-10-01T08:00:00', NOW)).toBe(true);
  });
});

describe('publicationState', () => {
  it('follows the active flag while the publication runs', () => {
    expect(publicationState({ active: true }, NOW)).toBe('ACTIVE');
    expect(publicationState({ active: false }, NOW)).toBe('INACTIVE');
    expect(
      publicationState({ active: true, publicationExpiresAt: '2026-12-01T00:00:00' }, NOW),
    ).toBe('ACTIVE');
  });

  it('reports EXPIRED once the deadline passed, whatever the active flag says', () => {
    expect(
      publicationState({ active: true, publicationExpiresAt: '2026-10-01T00:00:00' }, NOW),
    ).toBe('EXPIRED');
    expect(
      publicationState({ active: false, publicationExpiresAt: '2026-10-01T00:00:00' }, NOW),
    ).toBe('EXPIRED');
  });
});

describe('publicationStatusView', () => {
  it('gives a Spanish label and a tone for each state', () => {
    expect(publicationStatusView({ active: true }, NOW)).toEqual({
      state: 'ACTIVE',
      label: 'Activa',
      tone: 'green',
    });
    expect(publicationStatusView({ active: false }, NOW).label).toBe('Inactiva');
    expect(
      publicationStatusView({ active: true, publicationExpiresAt: '2026-10-01T00:00:00' }, NOW)
        .label,
    ).toBe('Vencida');
  });
});

describe('formatPublicationExpiry', () => {
  it('formats the deadline as dd/mm/aaaa and hh:mm', () => {
    const text = formatPublicationExpiry('2026-10-11T18:30:00');
    expect(text).toContain('11/10/2026');
    expect(text).toContain('18:30');
  });

  it('is empty when there is no deadline', () => {
    expect(formatPublicationExpiry(undefined)).toBe('');
  });
});
