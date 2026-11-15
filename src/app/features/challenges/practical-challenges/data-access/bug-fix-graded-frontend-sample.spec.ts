import { describe, expect, it } from 'vitest';

import { fitSampleToComposition } from './bug-fix-graded-frontend-sample';
import { WorkspaceFileDto } from './practical-challenges.models';
import { buildBugFixingSample } from './sample-bug-fixing.fixture';

const COMPOSITION = '.tpi/composition.json';
const EVALUATION = 'tests/composition-evaluation.json';
const GRADING = 'tests/grading.yml';
const BACKEND_TEST =
  'tests/components/api/src/test/java/ar/edu/utn/hidden/ShippingBoundaryTest.java';
const CLASSIC_TEST = 'tests/src/test/java/ar/edu/utn/hidden/ShippingBoundaryTest.java';
const FRONTEND_TEST = 'tests/components/web/tests/hidden/bug-fix.test.ts';
const FRONTEND_HELPER = 'tests/components/web/tests/hidden/helpers.ts';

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

const selecting = (...ids: string[]): string => JSON.stringify({ selected_components: ids });

/** A Java bug-fixing draft whose frontend is graded, as the backend lays it out. */
const DRAFT: readonly WorkspaceFileDto[] = [
  { path: COMPOSITION, content: graded },
  { path: EVALUATION, content: selecting('api', 'web') },
  { path: 'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java', content: 'old' },
  { path: FRONTEND_TEST, content: 'web test' },
  { path: FRONTEND_HELPER, content: 'helper' },
  { path: 'frontend/src/main.ts', content: 'app' },
];

/** The same draft with another evaluation, or with none. */
const draftSelecting = (evaluation: string | null): WorkspaceFileDto[] =>
  DRAFT.flatMap(file => {
    if (file.path !== EVALUATION) return [file];
    return evaluation === null ? [] : [{ path: EVALUATION, content: evaluation }];
  });

const paths = (files: readonly WorkspaceFileDto[]): string[] => files.map(file => file.path);

const gradingOf = (files: readonly WorkspaceFileDto[]): string =>
  files.find(file => file.path === GRADING)?.content ?? '';

/** The draft files a save would delete: the ones the fitted sample no longer holds, the frontend project aside. */
const dropped = (
  draft: readonly WorkspaceFileDto[],
  fitted: readonly WorkspaceFileDto[],
): string[] =>
  paths(draft).filter(path => !path.startsWith('frontend/') && !paths(fitted).includes(path));

describe('fitSampleToComposition', () => {
  const sample = buildBugFixingSample('readme');

  it('leaves the sample as it is when the draft has no composition', () => {
    expect(fitSampleToComposition([], sample)).toEqual(sample);
    expect(
      fitSampleToComposition([{ path: 'frontend/src/main.ts', content: 'app' }], sample),
    ).toEqual(sample);
  });

  describe('with both components selected', () => {
    it('moves the private Java tests of the sample under the backend component', () => {
      const fitted = paths(fitSampleToComposition(DRAFT, sample));

      expect(fitted).toContain(BACKEND_TEST);
      expect(fitted).toContain(
        'tests/components/api/src/test/java/ar/edu/utn/hidden/ShippingRulesTest.java',
      );
      expect(fitted.some(path => path.startsWith('tests/src/'))).toBe(false);
    });

    it('keeps the composition, the evaluation and the frontend tests of the draft', () => {
      const fitted = fitSampleToComposition(DRAFT, sample);

      for (const kept of DRAFT.slice(0, 2).concat(DRAFT.slice(3, 5))) {
        expect(fitted).toContainEqual(kept);
      }
      // The old Java tests and the frontend project are not the sample's: the editor keeps or drops them itself.
      expect(dropped(DRAFT, fitted)).toEqual([
        'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java',
      ]);
      expect(paths(fitted)).not.toContain('frontend/src/main.ts');
    });

    it('grades the frontend next to the suites of the sample', () => {
      const grading = gradingOf(fitSampleToComposition(DRAFT, sample));

      expect(grading).toContain('ar.edu.utn.hidden.ShippingBoundaryTest');
      expect(grading).toContain('- id: frontend');
      expect(grading).toContain('- tests/hidden/bug-fix.test.ts');
      expect(grading).not.toContain('helpers.ts');
    });
  });

  describe('when the evaluation leaves out a frontend that has a stack', () => {
    const backendOnly = draftSelecting(selecting('api'));

    it('keeps the composition, its selection and the private tests of the frontend', () => {
      const fitted = fitSampleToComposition(backendOnly, sample);

      for (const kept of [backendOnly[0], backendOnly[1], backendOnly[3], backendOnly[4]]) {
        expect(fitted).toContainEqual(kept);
      }
      // Only the old tests of the backend go, which the sample replaces: a save deletes nothing else.
      expect(dropped(backendOnly, fitted)).toEqual([
        'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java',
      ]);
    });

    it('puts the private Java tests under the backend component, which the evaluation grades from there', () => {
      const fitted = paths(fitSampleToComposition(backendOnly, sample));

      expect(fitted).toContain(BACKEND_TEST);
      expect(fitted.some(path => path.startsWith('tests/src/'))).toBe(false);
    });

    it('adds no frontend suite, so the grading file agrees with the evaluation', () => {
      const grading = gradingOf(fitSampleToComposition(backendOnly, sample));

      expect(grading).toBe(gradingOf(sample));
      expect(grading).not.toContain('- id: frontend');
    });
  });

  it('keeps the composition of a frontend without a stack and adds no suite for it', () => {
    const draft = [
      { path: COMPOSITION, content: ungraded },
      ...draftSelecting(selecting('api', 'web')).slice(1),
    ];

    const fitted = fitSampleToComposition(draft, sample);

    expect(dropped(draft, fitted)).toEqual([
      'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java',
    ]);
    expect(paths(fitted)).toContain(BACKEND_TEST);
    expect(gradingOf(fitted)).not.toContain('- id: frontend');
  });

  it('keeps the composition and leaves the tests in the classic folder when no evaluation selects the backend', () => {
    for (const draft of [draftSelecting(null), draftSelecting('{ broken')]) {
      const fitted = fitSampleToComposition(draft, sample);

      expect(paths(fitted)).toContain(COMPOSITION);
      expect(paths(fitted)).toContain(CLASSIC_TEST);
      expect(paths(fitted)).not.toContain(BACKEND_TEST);
      expect(gradingOf(fitted)).not.toContain('- id: frontend');
      // Without a selected backend the sample fills no component, so the tests of both are the draft's own.
      expect(dropped(draft, fitted)).toEqual([]);
    }
  });

  it('never changes the files it was given', () => {
    const before = JSON.stringify([DRAFT, sample]);

    fitSampleToComposition(DRAFT, sample);

    expect(JSON.stringify([DRAFT, sample])).toBe(before);
  });
});
