import { COMPOSITION_PATH } from './component-add.wire';
import { WorkspaceFileDto } from './practical-challenges.models';

/** Private evaluation of a composed challenge: which components are graded and from which folder. */
const EVALUATION_PATH = 'tests/composition-evaluation.json';

/** Grading file on the tests branch. */
const GRADING_PATH = 'tests/grading.yml';

/** Folder of the private tests of the plain Java samples. */
const CLASSIC_HIDDEN = 'tests/src/test/java/';

/** A Vitest file name, the only kind the frontend runner selects. */
const VITEST_FILE = /\.(?:test|spec)\.[mc]?[jt]s$/i;

interface ComponentLike {
  readonly id?: unknown;
  readonly function?: unknown;
  readonly root?: unknown;
  readonly stack_id?: unknown;
}

/** The two components of a Java bug-fixing challenge whose frontend is graded too. */
interface GradedLayout {
  readonly backendId: string;
  readonly frontendId: string;
}

/**
 * Fits a plain Java bug-fixing sample into a draft whose frontend is graded too (the composition gives the frontend a
 * stack of its own). Without it, loading the sample would drop the composition, the evaluation and the frontend's
 * private tests, and leave its own private tests in the classic folder, which a per-component run never reads.
 *
 * The sample stays the Java side of the challenge: its private tests move under the backend component's folder, the
 * composition, the evaluation and the frontend's private tests are kept as the draft holds them, and the grading file
 * gets a frontend suite next to the sample's own suites, so both projects keep being tested. A draft whose frontend is
 * not graded gets the sample unchanged.
 *
 * @param draft the files of the draft before the sample
 * @param sample the files of the plain Java bug-fixing sample
 * @returns the sample to apply over the draft, with the kept files of the graded layout
 */
export function fitSampleToGradedFrontend(
  draft: readonly WorkspaceFileDto[],
  sample: readonly WorkspaceFileDto[],
): WorkspaceFileDto[] {
  const composition = draft.find(file => file.path === COMPOSITION_PATH);
  const layout = composition ? gradedLayout(composition.content) : null;
  if (!composition || !layout) return sample.map(file => ({ ...file }));
  const frontendTests = `tests/components/${layout.frontendId}/`;
  const backendTests = `tests/components/${layout.backendId}/src/test/java/`;
  const kept = draft.filter(
    file =>
      file.path === COMPOSITION_PATH ||
      file.path === EVALUATION_PATH ||
      file.path.startsWith(frontendTests),
  );
  const vitestFiles = kept
    .filter(file => file.path.startsWith(frontendTests) && VITEST_FILE.test(file.path))
    .map(file => file.path.slice(frontendTests.length))
    .sort();
  const fitted = sample.map(file => {
    if (file.path.startsWith(CLASSIC_HIDDEN)) {
      return { path: backendTests + file.path.slice(CLASSIC_HIDDEN.length), content: file.content };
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
 * The backend at the repository root and the frontend with a stack of its own, as the backend lays out a Java
 * bug-fixing challenge whose frontend is graded; null for any other composition.
 */
function gradedLayout(composition: string): GradedLayout | null {
  let components: unknown;
  try {
    components = (JSON.parse(composition) as { components?: unknown } | null)?.components;
  } catch {
    return null;
  }
  if (!Array.isArray(components)) return null;
  const items = components as (ComponentLike | null)[];
  const backend = items.find(item => item?.function === 'BACKEND' && item.root === '.');
  const frontend = items.find(
    item =>
      item?.function === 'FRONTEND' &&
      typeof item.stack_id === 'string' &&
      item.stack_id.trim().length > 0,
  );
  if (typeof backend?.id !== 'string' || typeof frontend?.id !== 'string') return null;
  return { backendId: backend.id, frontendId: frontend.id };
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
