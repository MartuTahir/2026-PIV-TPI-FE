import { describe, expect, it } from 'vitest';

import { bugFixFrontendScope } from './bug-fix-frontend-scope';

const graded = JSON.stringify({
  composition_version: 2,
  components: [
    { id: 'api', function: 'BACKEND', root: '.' },
    { id: 'web', function: 'FRONTEND', root: 'frontend', stack_id: 'typescript-frontend' },
  ],
});

const ungraded = JSON.stringify({
  composition_version: 2,
  components: [
    { id: 'api', function: 'BACKEND', root: '.' },
    { id: 'web', function: 'FRONTEND', root: 'frontend' },
  ],
});

describe('bugFixFrontendScope', () => {
  it('has no scope without a frontend', () => {
    expect(bugFixFrontendScope(null, [])).toBeNull();
    expect(bugFixFrontendScope('none', [])).toBeNull();
    expect(bugFixFrontendScope('  ', [])).toBeNull();
  });

  it('tests the Java project alone when the draft has no composition', () => {
    expect(bugFixFrontendScope('typescript', [{ path: 'frontend/src/main.ts', content: '' }])).toBe(
      'javaOnly',
    );
  });

  it('tests both projects when the composition gives the frontend its own stack', () => {
    expect(
      bugFixFrontendScope('typescript', [{ path: '.tpi/composition.json', content: graded }]),
    ).toBe('eitherProject');
  });

  it('tests the Java project alone when the frontend of the composition has no stack', () => {
    expect(
      bugFixFrontendScope('angular', [{ path: '.tpi/composition.json', content: ungraded }]),
    ).toBe('javaOnly');
  });

  it('reads an unreadable composition as Java only instead of failing', () => {
    expect(
      bugFixFrontendScope('javascript', [{ path: '.tpi/composition.json', content: '{ broken' }]),
    ).toBe('javaOnly');
    expect(
      bugFixFrontendScope('javascript', [{ path: '.tpi/composition.json', content: 'null' }]),
    ).toBe('javaOnly');
  });
});
