import { describe, expect, it } from 'vitest';

import {
  addPayload,
  blockedInstant,
  pdfFileName,
  pdfKeyFor,
} from './course-notebook-page.component';

const extras = { name: '', labelIds: [] };

describe('addPayload', () => {
  it('tells apart two files and a link, so each add gets its own key', () => {
    const a = new File(['a'], 'a.pdf', { lastModified: 1 });
    const b = new File(['bb'], 'b.pdf', { lastModified: 1 });

    expect(addPayload({ ...extras, file: a })).toBe(addPayload({ ...extras, file: a }));
    expect(addPayload({ ...extras, file: a })).not.toBe(addPayload({ ...extras, file: b }));
    expect(addPayload({ ...extras, url: ' https://youtu.be/x ' })).toBe(
      addPayload({ ...extras, url: 'https://youtu.be/x' }),
    );
    expect(addPayload({ ...extras, url: 'https://youtu.be/x' })).not.toBe(
      addPayload({ ...extras, file: a }),
    );
  });
});

describe('blockedInstant', () => {
  const now = new Date('2026-11-19T15:00:00Z');
  const detail = { resetsAt: null, provider: null, reason: null };

  it('blocks until the reset the backend sends', () => {
    expect(
      blockedInstant({ ...detail, resetsAt: '2026-11-20T03:00:00Z', retryAfterSeconds: 60 }, now),
    ).toBe('2026-11-20T03:00:00Z');
  });

  it('falls back on Retry-After, counted from now', () => {
    expect(blockedInstant({ ...detail, retryAfterSeconds: 120 }, now)).toBe(
      '2026-11-19T15:02:00.000Z',
    );
  });

  it('blocks nothing when the backend says neither', () => {
    expect(blockedInstant(detail, now)).toBeNull();
    expect(blockedInstant({ ...detail, retryAfterSeconds: null }, now)).toBeNull();
  });
});

describe('pdfFileName', () => {
  it('names the download after its source, with .pdf once', () => {
    expect(pdfFileName('Microservicios')).toBe('Microservicios.pdf');
    expect(pdfFileName('Resumen.PDF')).toBe('Resumen.PDF');
    expect(pdfFileName('  ')).toBe('resumen.pdf');
  });
});

describe('pdfKeyFor', () => {
  const newKey = (): string => 'k-new';

  it('repeats the kept key only for the same request', () => {
    expect(pdfKeyFor('k-1', '{"a":1}', '{"a":1}', newKey)).toBe('k-1');
  });

  it('takes a new key when the request changed after a failed try', () => {
    expect(pdfKeyFor('k-1', '{"a":1}', '{"a":2}', newKey)).toBe('k-new');
  });

  it('takes a new key when none was kept', () => {
    expect(pdfKeyFor(null, '{"a":1}', '{"a":1}', newKey)).toBe('k-new');
  });
});
