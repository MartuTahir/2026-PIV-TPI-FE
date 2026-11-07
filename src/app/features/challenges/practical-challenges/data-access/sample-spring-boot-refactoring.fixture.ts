import {
  buildRefactoringSample,
  REFACTORING_SAMPLE_POLICY_PATH,
} from './sample-refactoring.fixture';
import { WorkspaceFileDto } from './practical-challenges.models';
import {
  replaceOwnedFiles,
  springBootSampleOwnership,
} from './sample-spring-boot-bug-fixing.fixture';
import { sampleLines } from './sample-java-scaffold';

const TICKETS_MAIN = 'src/main/java/ar/edu/utn/tickets/TicketPricer.java';
const TICKETS_VISIBLE = 'src/test/java/ar/edu/utn/visible/TicketPricerVisibleTest.java';
const GRADING_PATH = 'tests/grading.yml';
const HIDDEN_PREFIX = 'tests/src/test/java/ar/edu/utn/hidden/';

/**
 * File the editor opens after the sample is loaded: the one the student has to refactor.
 *
 * @param root component folder, such as `components/api`
 * @returns the repository path of the file
 */
export function springBootRefactoringMainPath(root: string): string {
  return `${root}/${TICKETS_MAIN}`;
}

/**
 * Prepared refactoring sample for a Spring Boot component, reusing the ticket-price exercise of the plain Java sample
 * so both prove the same thing: the starter is correct and passes every regression test, but it is repetitive and
 * deeply nested, so the policy in `tests/refactoring.yml` measures room to improve. Only the build around it changes:
 * the code lives under the component folder and `grading.yml` names the stack's grading profile. The policy stays in
 * the private `tests/` folder, as the backend reads it from there. The reference refactoring is not part of it.
 *
 * @param root component folder, such as `components/api`
 * @param readme assignment text for the student, already translated
 * @returns the files the sample adds, paths relative to the repository root
 */
export function buildSpringBootRefactoringSample(
  root: string,
  readme: string,
): readonly WorkspaceFileDto[] {
  const plain = buildRefactoringSample(readme);
  const contentOf = (path: string): string => {
    const file = plain.find(item => item.path === path);
    if (!file) throw new Error(`The plain refactoring sample lost ${path}`);
    return file.content;
  };
  const hidden = plain.filter(file => file.path.startsWith(HIDDEN_PREFIX));
  return [
    { path: `${root}/README.md`, content: readme },
    { path: `${root}/${TICKETS_MAIN}`, content: contentOf(TICKETS_MAIN) },
    { path: `${root}/${TICKETS_VISIBLE}`, content: contentOf(TICKETS_VISIBLE) },
    { path: GRADING_PATH, content: springGrading() },
    { path: REFACTORING_SAMPLE_POLICY_PATH, content: contentOf(REFACTORING_SAMPLE_POLICY_PATH) },
    ...hidden.map(file => ({ path: file.path, content: file.content })),
  ];
}

/**
 * Replaces the exercise of a Spring Boot draft with the refactoring sample: it removes what the sample owns (the
 * starter exercise, its tests, the reference, the README, the grading and the policy), adds the sample files and keeps
 * every other file as it was.
 *
 * @param draft current editor files
 * @param root component folder, such as `components/api`
 * @param readme assignment text for the student, already translated
 * @returns the new draft
 */
export function replaceSpringBootRefactoringExercise(
  draft: readonly WorkspaceFileDto[],
  root: string,
  readme: string,
): readonly WorkspaceFileDto[] {
  const owned = springBootSampleOwnership(root);
  return replaceOwnedFiles(draft, buildSpringBootRefactoringSample(root, readme), {
    exact: [...owned.exact, REFACTORING_SAMPLE_POLICY_PATH],
    prefixes: owned.prefixes,
  });
}

function springGrading(): string {
  return sampleLines(
    'schemaVersion: 1',
    'profile: java21-spring',
    'limits:',
    '  timeoutSec: 120',
    '  memoryMb: 1024',
    'suites:',
    '  - id: prices',
    '    name: "Price table"',
    '    points: 70',
    '    visibility: score',
    '    scoring: proportional',
    '    select:',
    '      classes:',
    '        - ar.edu.utn.hidden.TicketPriceTableTest',
    '',
    '  - id: rules',
    '    name: "Category rules"',
    '    points: 30',
    '    visibility: score',
    '    scoring: proportional',
    '    select:',
    '      classes:',
    '        - ar.edu.utn.hidden.TicketCategoryRulesTest',
  );
}
