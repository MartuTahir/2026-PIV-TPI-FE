import { describe, expect, it } from 'vitest';

import { foldForSearch } from './fold-for-search';

describe('foldForSearch', () => {
  it('drops accents, the tilde and the dieresis, and lowers the case', () => {
    expect(foldForSearch('Programación AÑO Pingüino')).toBe('programacion ano pinguino');
  });

  it('drops the spaces around the text, not the ones inside it', () => {
    expect(foldForSearch('  Bases de  Datos ')).toBe('bases de  datos');
  });

  it('keeps the characters that are not marks, like a caret or a backtick', () => {
    expect(foldForSearch('a^b`c')).toBe('a^b`c');
  });
});
