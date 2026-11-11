import { describe, expect, it } from 'vitest';

import { toHelpManual, validateHelpManualFile } from './help-manuals.models';

describe('toHelpManual', () => {
  it('adapts the backend answer: prefixed version and nested file', () => {
    expect(
      toHelpManual({
        id: 'm1',
        audience: 'STUDENT',
        version: 2,
        status: 'ACTIVE',
        fileName: 'manual.pdf',
        fileSizeBytes: 2048,
      }),
    ).toEqual({
      id: 'm1',
      audience: 'STUDENT',
      version: 'v2',
      status: 'ACTIVE',
      file: { name: 'manual.pdf', size: 2048 },
      failureReason: null,
    });
  });

  it('keeps the failure reason and tolerates an empty name', () => {
    const manual = toHelpManual({
      id: 'm2',
      audience: 'ADMIN',
      version: 1,
      status: 'FAILED',
      fileName: '',
      fileSizeBytes: 0,
      failureReason: 'Estructura inválida',
    });
    expect(manual.file).toBeNull();
    expect(manual.failureReason).toBe('Estructura inválida');
  });
});

describe('validateHelpManualFile', () => {
  const pdf = (name: string, content: string, type = 'application/pdf'): File =>
    new File([content], name, { type });

  it('accepts a non-empty .pdf', () => {
    expect(validateHelpManualFile(pdf('manual.PDF', '%PDF'))).toEqual({ ok: true });
  });

  it('refuses a name that is not .pdf even when the media type says pdf', () => {
    expect(validateHelpManualFile(pdf('manual.exe', '%PDF'))).toEqual({
      ok: false,
      reason: 'type',
    });
  });

  it('refuses an empty file', () => {
    expect(validateHelpManualFile(pdf('manual.pdf', ''))).toEqual({ ok: false, reason: 'empty' });
  });

  it('refuses a file over the size limit', () => {
    const big = pdf('manual.pdf', '%PDF');
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    expect(validateHelpManualFile(big)).toEqual({ ok: false, reason: 'size' });
  });
});
