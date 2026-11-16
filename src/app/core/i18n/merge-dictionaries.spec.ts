import { describe, expect, it } from 'vitest';

import { mergeDictionaries } from './merge-dictionaries';

describe('mergeDictionaries', () => {
  it('merges a group that is spread over several dictionaries', () => {
    const merged = mergeDictionaries(
      { courses: { title: 'Cursos' }, a: { b: '1' } },
      { courses: { roles: { teacher: 'Docente' } } },
    );

    expect(merged).toEqual({
      courses: { title: 'Cursos', roles: { teacher: 'Docente' } },
      a: { b: '1' },
    });
  });

  it('does not change the dictionaries it merges', () => {
    const first = { courses: { title: 'Cursos' } };
    mergeDictionaries(first, { courses: { other: 'x' } });

    expect(first).toEqual({ courses: { title: 'Cursos' } });
  });
});
