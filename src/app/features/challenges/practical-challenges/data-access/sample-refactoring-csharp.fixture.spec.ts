import { languageDefinition, validLanguageTestPath } from './language-registry';
import { isValidAuthoringPath, REFACTORING_POLICY_PATH } from './authoring-file-templates';
import {
  buildCsharpRefactoringSample,
  CSHARP_REFACTORING_SAMPLE_MAIN_PATH,
  CSHARP_REFACTORING_SAMPLE_REFERENCE_PATH,
} from './sample-refactoring-csharp.fixture';

/** Shape checks of the C# refactoring sample; compiling it is proven by running it with the .NET SDK. */
describe('C# refactoring sample fixture', () => {
  const readme = '# Assignment text for the student';
  const files = buildCsharpRefactoringSample(readme);
  const content = (path: string): string => files.find(file => file.path === path)?.content ?? '';
  const csharp = languageDefinition('CSHARP');

  it('uses valid, unique repository paths', () => {
    const paths = files.map(file => file.path);

    expect(paths.every(isValidAuthoringPath)).toBe(true);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('keeps the structure of the C# language definition: project, visible and hidden tests', () => {
    expect(content('README.md')).toBe(readme);
    expect(content(csharp.descriptor)).toContain('net10.0');
    expect(content(CSHARP_REFACTORING_SAMPLE_MAIN_PATH)).toContain('class TicketPricer');
    expect(content('visible/VisibleTests.csproj')).toContain('IsTestProject');
    expect(content('tests/hidden/HiddenTests.csproj')).toContain('IsTestProject');
    const tests = files.filter(file => /Tests\.cs$/.test(file.path)).map(file => file.path);
    expect(tests.length).toBeGreaterThanOrEqual(3);
    expect(tests.every(path => validLanguageTestPath(path, csharp))).toBe(true);
  });

  it('has the starter as nested branches and a reference solution that is flatter', () => {
    const starter = content(CSHARP_REFACTORING_SAMPLE_MAIN_PATH);
    const reference = content(CSHARP_REFACTORING_SAMPLE_REFERENCE_PATH);

    expect(starter.match(/\bif \(/g)?.length).toBeGreaterThan(10);
    expect(reference.match(/\bif \(/g)?.length).toBeLessThanOrEqual(2);
    expect(reference).toContain('class TicketPricer');
  });

  it('grades the hidden classes it ships, with the .NET profile', () => {
    const grading = content('tests/grading.yml');
    const selected = [...grading.matchAll(/^\s+- (Exercise\.Hidden\.\w+)$/gm)].map(
      match => match[1],
    );

    expect(grading).toContain('profile: dotnet10-mstest');
    expect(selected.length).toBe(2);
    for (const type of selected) {
      const name = type.split('.').pop();
      expect(content(`tests/hidden/${name}.cs`)).toContain(`class ${name}`);
    }
  });

  it('ships the refactoring policy at the path the authoring page knows', () => {
    const policy = content(REFACTORING_POLICY_PATH);

    expect(policy).toContain('type: REFACTORING');
    expect(policy).toContain('require_all_regression_tests_pass: true');
    expect(policy).toContain('min_improvement_pct: 25');
  });

  it('returns fresh objects on every call', () => {
    expect(buildCsharpRefactoringSample(readme)).not.toBe(files);
    expect(buildCsharpRefactoringSample(readme)[0]).not.toBe(files[0]);
  });
});
