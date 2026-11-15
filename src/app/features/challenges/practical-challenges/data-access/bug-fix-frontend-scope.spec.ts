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

const COMPOSITION = '.tpi/composition.json';
const EVALUATION = 'tests/composition-evaluation.json';

const selecting = (...ids: string[]): string => JSON.stringify({ selected_components: ids });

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

  it('tests both projects when the frontend has its own stack and the evaluation selects it', () => {
    expect(
      bugFixFrontendScope('typescript', [
        { path: COMPOSITION, content: graded },
        { path: EVALUATION, content: selecting('api', 'web') },
      ]),
    ).toBe('eitherProject');
  });

  it('tests the Java project alone when the evaluation leaves out a frontend that has a stack', () => {
    expect(
      bugFixFrontendScope('typescript', [
        { path: COMPOSITION, content: graded },
        { path: EVALUATION, content: selecting('api') },
      ]),
    ).toBe('javaOnly');
  });

  it('tests the Java project alone when the draft has no readable evaluation', () => {
    expect(bugFixFrontendScope('typescript', [{ path: COMPOSITION, content: graded }])).toBe(
      'javaOnly',
    );
    for (const content of ['{ broken', 'null', '{}', '{"selected_components":"web"}']) {
      expect(
        bugFixFrontendScope('typescript', [
          { path: COMPOSITION, content: graded },
          { path: EVALUATION, content },
        ]),
      ).toBe('javaOnly');
    }
  });

  it('tests the Java project alone when the frontend of the composition has no stack', () => {
    expect(
      bugFixFrontendScope('angular', [
        { path: COMPOSITION, content: ungraded },
        { path: EVALUATION, content: selecting('api', 'web') },
      ]),
    ).toBe('javaOnly');
  });

  it('reads an unreadable composition as Java only instead of failing', () => {
    for (const content of ['{ broken', 'null']) {
      expect(
        bugFixFrontendScope('javascript', [
          { path: COMPOSITION, content },
          { path: EVALUATION, content: selecting('api', 'web') },
        ]),
      ).toBe('javaOnly');
    }
  });
});
