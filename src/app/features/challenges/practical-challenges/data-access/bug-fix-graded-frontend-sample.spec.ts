import { describe, expect, it } from 'vitest';

import { fitSampleToGradedFrontend } from './bug-fix-graded-frontend-sample';
import { WorkspaceFileDto } from './practical-challenges.models';
import { buildBugFixingSample } from './sample-bug-fixing.fixture';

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

/** A Java bug-fixing draft whose frontend is graded, as the backend lays it out. */
const DRAFT: readonly WorkspaceFileDto[] = [
  { path: '.tpi/composition.json', content: graded },
  { path: 'tests/composition-evaluation.json', content: '{"selected_components":["api","web"]}' },
  { path: 'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java', content: 'old' },
  { path: 'tests/components/web/tests/hidden/bug-fix.test.ts', content: 'web test' },
  { path: 'tests/components/web/tests/hidden/helpers.ts', content: 'helper' },
  { path: 'frontend/src/main.ts', content: 'app' },
];

const paths = (files: readonly WorkspaceFileDto[]): string[] => files.map(file => file.path);

describe('fitSampleToGradedFrontend', () => {
  const sample = buildBugFixingSample('readme');

  it('leaves the sample as it is when the frontend is not graded', () => {
    const plain = fitSampleToGradedFrontend(
      [{ path: '.tpi/composition.json', content: ungraded }],
      sample,
    );

    expect(plain).toEqual(sample);
    expect(fitSampleToGradedFrontend([], sample)).toEqual(sample);
  });

  it('leaves the sample as it is when the evaluation leaves out a frontend that has a stack', () => {
    const backendOnly = DRAFT.map(file =>
      file.path === 'tests/composition-evaluation.json'
        ? { path: file.path, content: '{"selected_components":["api"]}' }
        : file,
    );

    const fitted = fitSampleToGradedFrontend(backendOnly, sample);

    expect(fitted).toEqual(sample);
    // No suite for a component the evaluation excludes, and no evaluation kept next to a grading file that
    // would contradict it.
    expect(fitted.find(file => file.path === 'tests/grading.yml')?.content).not.toContain(
      '- id: frontend',
    );
    expect(paths(fitted)).not.toContain('tests/composition-evaluation.json');
    expect(paths(fitted).some(path => path.startsWith('tests/components/'))).toBe(false);
  });

  it('leaves the sample as it is when the draft has no evaluation or it does not select the backend', () => {
    const withoutEvaluation = DRAFT.filter(
      file => file.path !== 'tests/composition-evaluation.json',
    );
    const frontendOnly = DRAFT.map(file =>
      file.path === 'tests/composition-evaluation.json'
        ? { path: file.path, content: '{"selected_components":["web"]}' }
        : file,
    );

    expect(fitSampleToGradedFrontend(withoutEvaluation, sample)).toEqual(sample);
    expect(fitSampleToGradedFrontend(frontendOnly, sample)).toEqual(sample);
  });

  it('moves the private Java tests of the sample under the backend component', () => {
    const fitted = paths(fitSampleToGradedFrontend(DRAFT, sample));

    expect(fitted).toContain(
      'tests/components/api/src/test/java/ar/edu/utn/hidden/ShippingBoundaryTest.java',
    );
    expect(fitted).toContain(
      'tests/components/api/src/test/java/ar/edu/utn/hidden/ShippingRulesTest.java',
    );
    expect(fitted.some(path => path.startsWith('tests/src/'))).toBe(false);
  });

  it('keeps the composition, the evaluation and the frontend tests of the draft', () => {
    const fitted = fitSampleToGradedFrontend(DRAFT, sample);

    for (const kept of DRAFT.slice(0, 2).concat(DRAFT.slice(3, 5))) {
      expect(fitted).toContainEqual(kept);
    }
    // The old Java tests and the frontend project are not the sample's: the editor keeps or drops them itself.
    expect(paths(fitted)).not.toContain(
      'tests/components/api/src/test/java/ar/edu/utn/hidden/MainTest.java',
    );
    expect(paths(fitted)).not.toContain('frontend/src/main.ts');
  });

  it('grades the frontend next to the suites of the sample', () => {
    const grading =
      fitSampleToGradedFrontend(DRAFT, sample).find(file => file.path === 'tests/grading.yml')
        ?.content ?? '';

    expect(grading).toContain('ar.edu.utn.hidden.ShippingBoundaryTest');
    expect(grading).toContain('- id: frontend');
    expect(grading).toContain('- tests/hidden/bug-fix.test.ts');
    expect(grading).not.toContain('helpers.ts');
  });

  it('never changes the files it was given', () => {
    const before = JSON.stringify([DRAFT, sample]);

    fitSampleToGradedFrontend(DRAFT, sample);

    expect(JSON.stringify([DRAFT, sample])).toBe(before);
  });
});
