import { BugFixBaseline } from './challenge-authoring.models';

/** Lines of a test method and its outcome, ready to be drawn as an editor line mark. */
export interface BugFixTestMark {
  readonly from: number;
  readonly to: number;
  readonly label: string;
  readonly tone: 'danger' | 'success';
}

/** Tags of the marked test methods: what each color means, so it is never conveyed by color alone. */
export interface BugFixTestMarkLabels {
  /** Tag of a test that fails with the original code: it detects the bug. */
  readonly failing: string;
  /** Tag of a test that already passes with the original code. */
  readonly passing: string;
}

/** A test of the run, as `package.Class#method`. */
interface TestId {
  readonly classPath: string;
  readonly method: string;
}

/**
 * Marks, in an open file, the test methods of the last run against the original code: red the
 * ones that fail there (they detect the bug), green the ones that already pass. A test belongs to
 * the file when its class path ends the file path; the mark spans the method, from its
 * annotations to its closing brace. Tests of other files, and methods not found, are skipped.
 * @param path path of the open file
 * @param content current content of the open file
 * @param baseline last run, or null when there is none
 * @param labels tags of each outcome
 * @returns the marks of the tests declared in the file
 */
export function bugFixTestMarks(
  path: string | null,
  content: string,
  baseline: BugFixBaseline | null,
  labels: BugFixTestMarkLabels,
): BugFixTestMark[] {
  if (!path || !baseline) return [];
  if (TYPESCRIPT_PATH.test(path)) return vitestTestMarks(path, content, baseline, labels);
  if (!path.endsWith('.java')) return [];
  const code = withoutLiterals(content.split(/\r?\n/));
  const outcomes = [
    ...baseline.failingTests.map(id => ({ id, tone: 'danger' as const, label: labels.failing })),
    ...baseline.passingTests.map(id => ({ id, tone: 'success' as const, label: labels.passing })),
  ];
  const marks = new Map<string, BugFixTestMark>();
  const spans = new Map<string, { from: number; to: number } | null>();
  for (const outcome of outcomes) {
    const test = parseTestId(outcome.id);
    if (!test || !declaredIn(path, test.classPath)) continue;
    if (!spans.has(test.method)) spans.set(test.method, methodSpan(code, test.method));
    const span = spans.get(test.method);
    if (!span) continue;
    const key = `${span.from}:${span.to}`;
    if (!marks.has(key) || outcome.tone === 'danger') {
      marks.set(key, { ...span, label: outcome.label, tone: outcome.tone });
    }
  }
  return [...marks.values()].sort((first, second) => first.from - second.from);
}

/** Source files of TypeScript, whose tests are read as Vitest cases. */
const TYPESCRIPT_PATH = /\.(?:ts|mts|cts)$/i;

/** A Vitest case of the run, as `suite#describe > it#index`: the suite is the path of the test file. */
interface VitestCase {
  readonly suite: string;
  readonly title: string;
}

/**
 * Reads `hidden/boundary.test.ts#describe > it#3`: the suite, and the title of the `it` that closes the name.
 * @param id case id of the run
 * @returns the suite and the title, or null when the id names no case
 */
function parseVitestCase(id: string): VitestCase | null {
  const separator = id.indexOf('#');
  if (separator <= 0) return null;
  const name = id.slice(separator + 1).replace(/#\d+$/, '');
  const title = name.split(' > ').pop()?.trim() ?? '';
  return title ? { suite: id.slice(0, separator).replaceAll('\\', '/'), title } : null;
}

/**
 * The Vitest version of {@link bugFixTestMarks}: a case belongs to the file when its suite ends the file path, and
 * the mark spans its `it('title', ...)` call up to the brace that closes it.
 */
function vitestTestMarks(
  path: string,
  content: string,
  baseline: BugFixBaseline,
  labels: BugFixTestMarkLabels,
): BugFixTestMark[] {
  const normalized = `/${path.replaceAll('\\', '/')}`;
  const lines = content.split(/\r?\n/);
  const code = withoutLiterals(lines);
  const outcomes = [
    ...baseline.failingTests.map(id => ({ id, tone: 'danger' as const, label: labels.failing })),
    ...baseline.passingTests.map(id => ({ id, tone: 'success' as const, label: labels.passing })),
  ];
  const marks = new Map<string, BugFixTestMark>();
  for (const outcome of outcomes) {
    const test = parseVitestCase(outcome.id);
    if (!test || !normalized.endsWith(`/${test.suite}`)) continue;
    const span = vitestCaseSpan(lines, code, test.title);
    if (!span) continue;
    const key = `${span.from}:${span.to}`;
    if (!marks.has(key) || outcome.tone === 'danger') {
      marks.set(key, { ...span, label: outcome.label, tone: outcome.tone });
    }
  }
  return [...marks.values()].sort((first, second) => first.from - second.from);
}

/** Lines of the `it` or `test` call with a title, up to the brace that closes its body. */
function vitestCaseSpan(
  lines: readonly string[],
  code: readonly string[],
  title: string,
): { from: number; to: number } | null {
  const call = new RegExp(`\\b(?:it|test)\\(\\s*(['"\`])${escapeRegExp(title)}\\1`);
  const start = lines.findIndex(line => call.test(line));
  if (start < 0) return null;
  let depth = 0;
  let opened = false;
  for (let index = start; index < code.length; index += 1) {
    for (const character of code[index]) {
      if (character === '{') {
        depth += 1;
        opened = true;
      } else if (character === '}') {
        depth -= 1;
      }
    }
    if (opened && depth <= 0) return { from: start + 1, to: index + 1 };
    if (!opened && /\)\s*;?\s*$/.test(code[index])) return { from: start + 1, to: index + 1 };
  }
  return { from: start + 1, to: start + 1 };
}

/**
 * Reads `package.Class#method`, dropping the parameters JUnit may append (`name()`, `name(int)[1]`)
 * and the nested class of `Outer$Inner`, which is declared in `Outer.java`.
 * @param id test id of the run
 * @returns the class path and the method, or null when the id names no method
 */
function parseTestId(id: string): TestId | null {
  const separator = id.lastIndexOf('#');
  if (separator <= 0) return null;
  const method = id.slice(separator + 1).replace(/[([].*$/, '');
  const className = id.slice(0, separator).split('$')[0];
  return method ? { classPath: className.replace(/\./g, '/'), method } : null;
}

function declaredIn(path: string, classPath: string): boolean {
  const normalized = `/${path.replace(/\\/g, '/')}`;
  return normalized.endsWith(`/${classPath}.java`);
}

/** Words that start a statement, never a method declaration (`return add(1);`). */
const STATEMENT_KEYWORDS = /^\s*(return|new|throw|else|case|yield|assert)\b/;

/**
 * Finds the lines of a method: its declaration, the annotations right above it and its body up to
 * the brace that closes it. Only a declaration counts (a type or modifier before the name, never a
 * call such as `calc.add(`); when several match, the one annotated with `@Test` wins. Braces inside
 * strings, characters and comments are not counted.
 * @param code lines of the file with literals and comments removed
 * @param method method name
 * @returns the 1-based span, or null when the method is not declared in the file
 */
function methodSpan(code: readonly string[], method: string): { from: number; to: number } | null {
  const declaration = new RegExp(
    `^\\s*(?:@\\w+(?:\\([^)]*\\))?\\s+)*(?:[\\w$<>\\[\\],.?]+\\s+)+${escapeRegExp(method)}\\s*\\(`,
  );
  const candidates = code
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => declaration.test(line) && !STATEMENT_KEYWORDS.test(line))
    .map(({ index }) => ({ index, from: annotationsStart(code, index) }));
  const chosen =
    candidates.find(({ index, from }) => isTestAnnotated(code, from, index)) ?? candidates[0];
  if (!chosen) return null;
  let depth = 0;
  let opened = false;
  for (let index = chosen.index; index < code.length; index += 1) {
    for (const character of code[index]) {
      if (character === '{') {
        depth += 1;
        opened = true;
      } else if (character === '}') {
        depth -= 1;
      }
    }
    if (opened && depth <= 0) return { from: chosen.from + 1, to: index + 1 };
  }
  return { from: chosen.from + 1, to: chosen.index + 1 };
}

function annotationsStart(code: readonly string[], declaration: number): number {
  let from = declaration;
  while (from > 0 && /^\s*@/.test(code[from - 1])) from -= 1;
  return from;
}

function isTestAnnotated(code: readonly string[], from: number, declaration: number): boolean {
  return code
    .slice(from, declaration + 1)
    .some(line => /@(Test|ParameterizedTest|RepeatedTest|TestFactory)\b/.test(line));
}

/**
 * Blanks the content of strings, text blocks, characters and comments, keeping the line count, so
 * the braces and names inside them are never read as code.
 * @param lines lines of the file
 * @returns the same lines with only code left
 */
function withoutLiterals(lines: readonly string[]): string[] {
  let state: 'code' | 'block' | 'text' = 'code';
  return lines.map(line => {
    let result = '';
    let index = 0;
    while (index < line.length) {
      if (state === 'block') {
        const end = line.indexOf('*/', index);
        if (end < 0) break;
        state = 'code';
        index = end + 2;
      } else if (state === 'text') {
        const end = line.indexOf('"""', index);
        if (end < 0) break;
        state = 'code';
        index = end + 3;
      } else if (line.startsWith('//', index)) {
        break;
      } else if (line.startsWith('/*', index)) {
        state = 'block';
        index += 2;
      } else if (line.startsWith('"""', index)) {
        state = 'text';
        index += 3;
      } else if (line[index] === '"' || line[index] === "'") {
        index = closingQuote(line, index) + 1;
        result += ' ';
      } else {
        result += line[index];
        index += 1;
      }
    }
    return result;
  });
}

function closingQuote(line: string, open: number): number {
  for (let index = open + 1; index < line.length; index += 1) {
    if (line[index] === '\\') index += 1;
    else if (line[index] === line[open]) return index;
  }
  return line.length;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
