import { describe, expect, it } from 'vitest';

import { RoleLabelPipe } from './role-label.pipe';

describe('RoleLabelPipe', () => {
  const pipe = new RoleLabelPipe();

  it('maps known roles to Spanish labels', () => {
    expect(pipe.transform('ADMIN')).toBe('Administrador');
    expect(pipe.transform('PROFESSOR')).toBe('Profesor');
    expect(pipe.transform('GESTOR')).toBe('Gestor');
    expect(pipe.transform('STUDENT')).toBe('Alumno');
  });

  it('returns unknown values unchanged and empty for nullish', () => {
    expect(pipe.transform('OTHER')).toBe('OTHER');
    expect(pipe.transform(null)).toBe('');
  });
});
