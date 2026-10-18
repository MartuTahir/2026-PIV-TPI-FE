import { cohortPublicationCutoff, remainingPublicationMinutes } from './cohort-publication-cutoff';

describe('cohort publication cutoff', () => {
  it('uses exclusive Buenos Aires midnight on the following day', () => {
    expect(cohortPublicationCutoff('2026-11-30')?.toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });
  it('accepts an ISO endDate with time', () => {
    expect(cohortPublicationCutoff('2026-11-30T00:00:00')?.toISOString()).toBe(
      '2026-12-01T03:00:00.000Z',
    );
  });
  it('keeps complete minutes including the last available minute', () => {
    expect(remainingPublicationMinutes('2026-11-30', new Date('2026-12-01T02:59:00Z'))).toBe(1);
    expect(remainingPublicationMinutes('2026-11-30', new Date('2026-12-01T02:59:01Z'))).toBe(0);
    expect(remainingPublicationMinutes('2026-11-30', new Date('2026-12-01T03:00:00Z'))).toBe(0);
  });
  it('fails closed for missing and invalid dates', () => {
    expect(cohortPublicationCutoff('2026-02-30')).toBeUndefined();
    expect(remainingPublicationMinutes(null)).toBe(0);
  });
});
