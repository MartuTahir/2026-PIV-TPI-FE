import { firstNameOf } from './first-name';

describe('firstNameOf', () => {
  it('keeps only the first of several given names', () => {
    expect(firstNameOf('Valentina Del Valle')).toBe('Valentina');
  });

  it('returns a single given name as it is', () => {
    expect(firstNameOf('Alumno1')).toBe('Alumno1');
  });

  it('ignores the spaces around and between the names', () => {
    expect(firstNameOf('  Juli   Abadin ')).toBe('Juli');
  });

  it('returns null when there is no name', () => {
    for (const value of [null, undefined, '', '   ']) {
      expect(firstNameOf(value)).toBeNull();
    }
  });
});
