import {
  isValidComponentName,
  isValidRootPath,
  normalizeRootPath,
  rootsOverlap,
  suggestComponentName,
  suggestRootPath,
  toComponentSlug,
} from './component-add.models';

describe('component add models', () => {
  it('slugs a name to kebab-case', () => {
    expect(toComponentSlug('  Java Backend! ')).toBe('java-backend');
  });

  it('repeats the same technology and function with -2, -3 and never an existing id', () => {
    const existing = [
      { id: 'java-backend', rootPath: 'api' },
      { id: 'java-backend-2', rootPath: 'api-2' },
    ];
    expect(suggestComponentName('java', 'BACKEND', [])).toBe('java-backend');
    expect(suggestComponentName('java', 'BACKEND', existing)).toBe('java-backend-3');
    expect(suggestRootPath('BACKEND', existing)).toBe('api-3');
    expect(suggestRootPath('FRONTEND', existing)).toBe('web');
  });

  it('treats the top folder of a nested root as taken', () => {
    expect(suggestRootPath('BACKEND', [{ id: 'a', rootPath: 'api/v1' }])).toBe('api-2');
  });

  it('accepts only lowercase kebab-case ids', () => {
    expect(isValidComponentName('java-backend-2')).toBe(true);
    for (const bad of ['', 'Java', 'a_b', '-a', 'a--b', 'a b']) {
      expect(isValidComponentName(bad)).toBe(false);
    }
  });

  it('accepts relative paths of plain segments only', () => {
    expect(isValidRootPath('services/api')).toBe(true);
    expect(isValidRootPath('services\\api/')).toBe(true);
    for (const bad of ['', '/etc', '\\x', '../x', 'a/./b', 'a/../b', 'C:/x', 'a b']) {
      expect(isValidRootPath(bad)).toBe(false);
    }
    expect(normalizeRootPath(' services\\\\api// ')).toBe('services/api');
  });

  it('flags equal and nested roots but not siblings with a shared prefix', () => {
    expect(rootsOverlap('api', 'api')).toBe(true);
    expect(rootsOverlap('api', 'api/v2')).toBe(true);
    expect(rootsOverlap('api/v2', 'api')).toBe(true);
    expect(rootsOverlap('api', 'api-2')).toBe(false);
  });
});
