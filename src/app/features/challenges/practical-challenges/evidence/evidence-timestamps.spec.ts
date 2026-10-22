import { formatDate } from '@angular/common';

import { spanishI18n } from '../../../../core/i18n/i18n-testing';

import {
  EVIDENCE_TICK_FORMAT,
  EVIDENCE_TIMESTAMP_FORMAT,
  formatEvidenceTick,
  formatEvidenceTimestamp,
} from './evidence-timestamps';

describe('evidence timestamps', () => {
  const locale = spanishI18n().locale();

  it('formats an instant with the medium format of the active locale', () => {
    const value = '2026-01-01T10:00:00Z';

    expect(formatEvidenceTimestamp(value, locale)).toBe(
      formatDate(value, EVIDENCE_TIMESTAMP_FORMAT, locale),
    );
  });

  it('falls back to a placeholder when there is nothing to format', () => {
    expect(formatEvidenceTimestamp(null, locale)).toBe('?');
    expect(formatEvidenceTimestamp(undefined, locale)).toBe('?');
    expect(formatEvidenceTimestamp('', locale)).toBe('?');
  });

  it('formats a tick as a short time of the active locale', () => {
    const value = '2026-01-01T10:00:00Z';

    expect(formatEvidenceTick(value, locale)).toBe(formatDate(value, EVIDENCE_TICK_FORMAT, locale));
  });
});
