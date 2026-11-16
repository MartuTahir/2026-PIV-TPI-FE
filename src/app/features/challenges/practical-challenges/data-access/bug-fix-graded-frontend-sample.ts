import { draftComponents, gradedFrontend, selectedComponents } from './bug-fix-frontend-scope';
import { COMPOSITION_EVALUATION_PATH, COMPOSITION_PATH } from './component-add.wire';
import { WorkspaceFileDto } from './practical-challenges.models';

/** Grading file on the tests branch. */
const GRADING_PATH = 'tests/grading.yml';

/** Folder of the private tests of the plain Java samples. */
const CLASSIC_HIDDEN = 'tests/src/test/java/';

/** A Vitest file name, the only kind the frontend runner selects. */
const VITEST_FILE = /\.(?:test|spec)\.[mc]?[jt]s$/i;

/** Folder of the private tests of a component. */
const componentTests = (id: string): string => `tests/components/${id}/`;

/**
 * Fits a plain Java bug-fixing sample into a draft that has a composition. The sample is the Java side of the
 * challenge and replaces the exercise, never the structure: loading it must not delete the composition, the evaluation
 * that selects its components or the private tests of another component, which the next save would then remove from
 * the repository.
 *
 * What the draft declares decides how the sample is laid out:
 * - The composition and the evaluation are kept as the draft holds them, with the private tests of every component
 *   other than the backend the sample fills.
 * - When the evaluation selects the backend at the repository root, each component is graded from its own folder, so
 *   the private tests of the sample move from the classic folder to the backend component's. Otherwise they stay in
 *   the classic folder, where a run without that selection reads them.
 * - The grading file gets a frontend suite next to the sample's own suites only when the frontend is graded: it has a
 *   stack of its own and the evaluation selects it. A frontend the evaluation leaves out keeps its files and gets no
 *   suite, because a suite for a component the evaluation does not select would grade nothing.
 *
 * A draft without a composition gets the sample unchanged.
 *
 * @param draft the files of the draft before the sample
 * @param sample the files of the plain Java bug-fixing sample
 * @returns the sample to apply over the draft, with the files of the composition it keeps
 */
export function fitSampleToComposition(
  draft: readonly WorkspaceFileDto[],
  sample: readonly WorkspaceFileDto[],
): WorkspaceFileDto[] {
  if (!draft.some(file => file.path === COMPOSITION_PATH)) return sample.map(file => ({ ...file }));
  const backend = selectedComponents(draft).find(
    component => component.function === 'BACKEND' && component.root === '.',
  );
  const otherTests = draftComponents(draft)
    .filter(component => component.id !== backend?.id)
    .map(component => componentTests(component.id));
  const kept = draft.filter(
    file =>
      file.path === COMPOSITION_PATH ||
      file.path === COMPOSITION_EVALUATION_PATH ||
      otherTests.some(folder => file.path.startsWith(folder)),
  );
  const vitestFiles = gradedVitestFiles(draft, kept);
  const fitted = sample.map(file => {
    if (backend && file.path.startsWith(CLASSIC_HIDDEN)) {
      return {
        path: `${componentTests(backend.id)}src/test/java/${file.path.slice(CLASSIC_HIDDEN.length)}`,
        content: file.content,
      };
    }
    if (file.path === GRADING_PATH && vitestFiles.length > 0) {
      return { path: file.path, content: withFrontendSuite(file.content, vitestFiles) };
    }
    return { ...file };
  });
  const fittedPaths = new Set(fitted.map(file => file.path));
  return [
    ...fitted,
    ...kept.filter(file => !fittedPaths.has(file.path)).map(file => ({ ...file })),
  ];
}

/**
 * The private Vitest files of the frontend the draft grades, relative to the tests folder of its component, which is
 * how the runner names them; none when the draft grades no frontend.
 */
function gradedVitestFiles(
  draft: readonly WorkspaceFileDto[],
  kept: readonly WorkspaceFileDto[],
): string[] {
  const frontend = gradedFrontend(draft);
  if (!frontend) return [];
  const folder = componentTests(frontend.id);
  return kept
    .filter(file => file.path.startsWith(folder) && VITEST_FILE.test(file.path))
    .map(file => file.path.slice(folder.length))
    .sort();
}

/** Appends the suite that grades the frontend's private Vitest files to a grading file. */
function withFrontendSuite(grading: string, vitestFiles: readonly string[]): string {
  const base = grading.endsWith('\n') ? grading : `${grading}\n`;
  return [
    base,
    '  - id: frontend',
    '    name: "Frontend tests"',
    '    points: 50',
    '    scoring: proportional',
    '    select:',
    '      classes:',
    ...vitestFiles.map(file => `        - ${file}`),
    '',
  ].join('\n');
}
