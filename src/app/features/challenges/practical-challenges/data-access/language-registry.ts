import {
  RUBRIC_DIMENSIONS,
  RUBRIC_STYLE_CHECKS,
  RUBRIC_COMMON_STYLE_CHECKS,
  RubricDimension,
  RubricStyleCheck,
} from './rubric-authoring.models';
import {
  TemplateFileKind,
  TEMPLATE_PATHS,
  EXAMPLE_FILE_NAME,
  buildFilePath,
  buildFileContent,
  buildExampleContent,
} from './java-setup-templates';
import { javaAuthoringTemplate } from './java-authoring-templates';
import type { AuthoringTemplate } from './authoring-file-templates';

/** Refactoring capability of one language, as the language catalog reports it. */
export interface RefactoringCapability {
  readonly supported: boolean;
  readonly applicableDimensions: readonly RubricDimension[];
  readonly availableStyleChecks: readonly RubricStyleCheck[];
  readonly defaultStyleChecks: readonly RubricStyleCheck[];
}

/** Camel-case projection of GET /languages, converted by the shared interceptor. */
export interface LanguageDescriptor {
  readonly code: string;
  readonly name: string;
  readonly extensions: readonly string[];
  readonly defaultFile: string;
  readonly applicableDimensions: readonly RubricDimension[];
  readonly availableStyleChecks: readonly RubricStyleCheck[];
  readonly defaultStyleChecks: readonly RubricStyleCheck[];
  readonly availableFrontendKinds: readonly string[];
  /** Challenge types the deployment can create in this language; absent on an older catalog. */
  readonly challengeTypes?: readonly string[];
  /** Refactoring capability of the language; absent on an older catalog. */
  readonly refactoring?: RefactoringCapability;
}

export interface LanguageDefinition {
  readonly authoringTemplate: (template: AuthoringTemplate, path: string) => string | null;
  readonly code: string;
  readonly label: string;
  readonly monacoId: string;
  readonly gradingProfile: string | null;
  readonly javaTestSelectors: boolean;
  readonly extensions: readonly string[];
  readonly mainSource: string;
  readonly descriptor: string;
  readonly publicTests: string;
  readonly privateTests: string;
  readonly testFile: string;
  /** File name of a new hidden test when it differs from the visible one. */
  readonly privateTestFile?: string;
  readonly testExtension: string;
  readonly testNamePattern: RegExp | null;
  /** Exact file-name endings the backend treats as test sources. */
  readonly testNameEndings: readonly string[];
  readonly scaffolding: readonly { readonly path: string; readonly content: string }[];
  readonly setupPaths: Readonly<Record<TemplateFileKind, string>>;
  readonly setupExamples: Readonly<Record<TemplateFileKind, string>>;
  readonly setupPath: (kind: TemplateFileKind, name: string) => string;
  readonly setupContent: (kind: TemplateFileKind) => string;
  readonly setupExampleContent: (kind: TemplateFileKind) => string;
}

export const JAVA_LANGUAGE: LanguageDescriptor = {
  code: 'JAVA',
  name: 'Java',
  extensions: ['java'],
  defaultFile: 'Main.java',
  applicableDimensions: RUBRIC_DIMENSIONS,
  availableStyleChecks: RUBRIC_STYLE_CHECKS,
  defaultStyleChecks: RUBRIC_COMMON_STYLE_CHECKS,
  availableFrontendKinds: ['none'],
};

const javascript_source = 'export function solve() {\n  return 0;\n}\n';
const javascript_test = (hidden: boolean): string =>
  `import { expect, test } from 'vitest';\nimport { solve } from '${hidden ? '../../' : '../'}src/index.js';\n\ntest('solves the challenge', () => {\n  expect(solve()).toBe(0);\n});\n`;

/** Same runner configuration as the base template: visible and hidden suites, both name patterns. */
const javascript_vitest_config =
  "import { defineConfig } from 'vitest/config';\n\nexport default defineConfig({\n  test: { include: ['visible/**/*.{test,spec}.js', 'tests/hidden/**/*.{test,spec}.js'] },\n});\n";

/** One entry owns every local language-specific editor and layout decision. */
export const LANGUAGE_REGISTRY: Readonly<Record<string, LanguageDefinition>> = {
  JAVA: {
    authoringTemplate: javaAuthoringTemplate,
    code: 'JAVA',
    label: 'Java',
    monacoId: 'java',
    gradingProfile: 'java21-junit',
    javaTestSelectors: true,
    extensions: ['java'],
    mainSource: 'src/main/java/ar/edu/utn/Main.java',
    descriptor: 'pom.xml',
    publicTests: 'src/test/java/ar/edu/utn/visible',
    privateTests: 'tests/src/test/java/ar/edu/utn/hidden',
    testFile: 'MainTest.java',
    testExtension: '.java',
    testNamePattern: null,
    testNameEndings: ['Test.java', 'Tests.java', 'IT.java'],
    scaffolding: (['readme', 'pom', 'main', 'test-public', 'test-private'] as const).map(kind => ({
      path: buildFilePath(kind, EXAMPLE_FILE_NAME[kind]),
      content: buildFileContent(kind),
    })),
    setupPaths: TEMPLATE_PATHS,
    setupExamples: EXAMPLE_FILE_NAME,
    setupPath: buildFilePath,
    setupContent: buildFileContent,
    setupExampleContent: buildExampleContent,
  },
  JAVASCRIPT: {
    authoringTemplate: (template, path) => {
      if (template === 'readme')
        return '# Challenge\n\nDescribe the task, inputs and expected outputs.\n';
      if (!/\.[cm]?js$/i.test(path)) return null;
      if (template === 'java') return javascript_source;
      return javascript_test(template === 'private-test').replace(
        template === 'private-test' ? '../../src/index.js' : '../src/index.js',
        '../'.repeat(path.split('/').length - 1) + 'src/index.js',
      );
    },
    code: 'JAVASCRIPT',
    label: 'JavaScript',
    monacoId: 'javascript',
    gradingProfile: 'node22-vitest',
    javaTestSelectors: false,
    extensions: ['js', 'mjs', 'cjs'],
    mainSource: 'src/index.js',
    descriptor: 'package.json',
    publicTests: 'visible',
    privateTests: 'tests/hidden',
    testFile: 'index.test.js',
    privateTestFile: 'index.spec.js',
    testExtension: '.test.js',
    testNamePattern: /\.(test|spec)\.js$/i,
    testNameEndings: ['.test.js', '.spec.js', '.test.mjs', '.spec.mjs', '.test.cjs', '.spec.cjs'],
    setupPaths: {
      readme: 'README.md',
      pom: 'package.json',
      main: 'src/index.js',
      'test-public': 'visible',
      'test-private': 'tests/hidden',
    },
    setupExamples: {
      readme: 'README.md',
      pom: 'package.json',
      main: 'index.js',
      'test-public': 'index.test.js',
      'test-private': 'index.spec.js',
    },
    setupPath: (kind, name) => {
      const definition = LANGUAGE_REGISTRY['JAVASCRIPT'];
      const base = definition.setupPaths[kind];
      return kind === 'test-public' || kind === 'test-private'
        ? `${base}/${/\.(test|spec)\.js$/.test(name) ? name : name + '.test.js'}`
        : base;
    },
    setupContent: kind => {
      const definition = LANGUAGE_REGISTRY['JAVASCRIPT'];
      return kind === 'test-private' || kind === 'test-public'
        ? javascript_test(kind === 'test-private')
        : (definition.scaffolding.find(file => file.path === definition.setupPaths[kind])
            ?.content ?? '');
    },
    setupExampleContent: kind => LANGUAGE_REGISTRY['JAVASCRIPT'].setupContent(kind),
    scaffolding: [
      {
        path: 'package.json',
        content:
          JSON.stringify(
            {
              name: 'challenge',
              private: true,
              type: 'module',
              scripts: { test: 'vitest run' },
              devDependencies: { vitest: '5.0.3' },
            },
            null,
            2,
          ) + '\n',
      },
      {
        path: 'README.md',
        content: '# Challenge\n\nImplement `src/index.js`. Run `npm install` and `npm test`.\n',
      },
      { path: 'vitest.config.js', content: javascript_vitest_config },
      { path: 'src/index.js', content: javascript_source },
      { path: 'visible/index.test.js', content: javascript_test(false) },
      { path: 'tests/hidden/index.spec.js', content: javascript_test(true) },
    ],
  },
  SQL: {
    authoringTemplate: template =>
      template === 'readme' ? '# Challenge\n\nDescribe the task and the tables involved.\n' : null,
    code: 'SQL',
    label: 'SQL',
    monacoId: 'sql',
    gradingProfile: null,
    javaTestSelectors: false,
    extensions: ['sql'],
    mainSource: 'starter.sql',
    descriptor: '',
    publicTests: '',
    privateTests: '',
    testFile: '',
    testExtension: '',
    testNamePattern: null,
    testNameEndings: [],
    // A SQL challenge has no project: its template is the statement, an optional starter and the key.
    scaffolding: [
      { path: 'README.md', content: '# Challenge\n\nDescribe the task and the tables involved.\n' },
      { path: 'starter.sql', content: '-- Write your query here\nSELECT\n' },
    ],
    setupPaths: {
      readme: 'README.md',
      pom: '',
      main: 'starter.sql',
      'test-public': '',
      'test-private': '',
    },
    setupExamples: {
      readme: 'README.md',
      pom: '',
      main: 'starter.sql',
      'test-public': '',
      'test-private': '',
    },
    setupPath: kind => LANGUAGE_REGISTRY['SQL'].setupPaths[kind],
    setupContent: kind =>
      LANGUAGE_REGISTRY['SQL'].scaffolding.find(
        file => file.path === LANGUAGE_REGISTRY['SQL'].setupPaths[kind],
      )?.content ?? '',
    setupExampleContent: kind => LANGUAGE_REGISTRY['SQL'].setupContent(kind),
  },
};

/** Unknown server codes remain readable without borrowing the Java layout. */
export function languageDefinition(
  code = 'JAVA',
  catalog?: LanguageDescriptor,
): LanguageDefinition {
  return (
    LANGUAGE_REGISTRY[code.toUpperCase()] ?? {
      authoringTemplate: () => null,
      code,
      label: catalog?.name ?? code,
      monacoId: 'plaintext',
      gradingProfile: null,
      javaTestSelectors: false,
      extensions: catalog?.extensions ?? [],
      mainSource: catalog?.defaultFile ?? '',
      descriptor: '',
      publicTests: '',
      privateTests: '',
      testFile: '',
      testExtension: '',
      testNamePattern: null,
      testNameEndings: [],
      scaffolding: [],
      setupPaths: {
        readme: 'README.md',
        pom: '',
        main: catalog?.defaultFile ?? '',
        'test-public': '',
        'test-private': '',
      },
      setupExamples: {
        readme: 'README.md',
        pom: '',
        main: catalog?.defaultFile ?? '',
        'test-public': '',
        'test-private': '',
      },
      setupPath: () => '',
      setupContent: () => '',
      setupExampleContent: () => '',
    }
  );
}

export function monacoLanguageForPath(path: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  const language = Object.values(LANGUAGE_REGISTRY).find(entry =>
    entry.extensions.includes(extension),
  );
  return (
    language?.monacoId ??
    (
      {
        ts: 'typescript',
        html: 'html',
        css: 'css',
        scss: 'scss',
        json: 'json',
        xml: 'xml',
        md: 'markdown',
        yml: 'yaml',
        yaml: 'yaml',
      } as Record<string, string>
    )[extension] ??
    'plaintext'
  );
}

export function isLanguageTestPath(path: string, language: LanguageDefinition): boolean {
  return [language.publicTests, language.privateTests].some(
    directory => !!directory && path.startsWith(`${directory}/`),
  );
}

export function validLanguageTestPath(path: string, language: LanguageDefinition): boolean {
  if (
    !language.testNamePattern ||
    !language.extensions.includes(path.split('.').pop()?.toLowerCase() ?? '')
  )
    return true;
  const test_name = language.testNamePattern.test(path);
  return isLanguageTestPath(path, language) ? test_name : !test_name;
}
