import { describe, expect, it } from 'vitest';

import { toHelpManual } from './help-manuals.models';

describe('toHelpManual', () => {
  it('adapta la respuesta del backend: versión con prefijo y archivo anidado', () => {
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

  it('conserva el motivo del fallo y tolera un nombre vacío', () => {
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
