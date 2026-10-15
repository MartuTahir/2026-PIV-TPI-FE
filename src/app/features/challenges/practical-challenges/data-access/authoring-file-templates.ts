export type AuthoringTemplate = 'java' | 'public-test' | 'private-test' | 'readme';

export const AUTHORING_TEMPLATE_PATHS: Record<AuthoringTemplate, string> = {
  java: 'src/main/java/ar/edu/utn/Main.java',
  'public-test': 'src/test/java/ar/edu/utn/visible/MainTest.java',
  'private-test': 'tests/src/test/java/ar/edu/utn/hidden/MainTest.java',
  readme: 'README.md',
};

/** Reject absolute paths, traversal, unsupported Git names and platform-specific ambiguity. */
export function isValidAuthoringPath(path: string): boolean {
  return (
    path.length > 0 &&
    !/[\\<>:"|?*]/.test(path) &&
    [...path].every(character => character.charCodeAt(0) >= 32) &&
    path
      .split('/')
      .every(
        part =>
          !!part &&
          part !== '.' &&
          part !== '..' &&
          part.toLowerCase() !== '.git' &&
          !/[. ]$/.test(part) &&
          !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(part),
      )
  );
}

/** Build a source template using the entered filename and Maven package path. */
export function buildAuthoringTemplate(template: AuthoringTemplate, path: string): string | null {
  if (template === 'readme') {
    return '# Challenge\n\nDescribe the task, inputs and expected outputs.\n';
  }
  const name =
    path
      .split('/')
      .pop()
      ?.replace(/\.java$/, '') ?? '';
  if (!path.endsWith('.java') || !/^[A-Za-z_$][\w$]*$/.test(name)) return null;
  const sourceRoot = path.lastIndexOf('/java/');
  const packagePath = sourceRoot >= 0 ? path.slice(sourceRoot + 6, path.lastIndexOf('/')) : '';
  const parts = packagePath ? packagePath.split('/') : [];
  if (parts.some(part => !/^[A-Za-z_$][\w$]*$/.test(part))) return null;
  const packageLine = parts.length ? `package ${parts.join('.')};\n\n` : '';
  if (template === 'java') {
    return `${packageLine}public class ${name} {\n    public static void main(String[] args) {\n        // TODO: implement the challenge.\n    }\n}\n`;
  }
  return `${packageLine}import org.junit.jupiter.api.Test;\nimport static org.junit.jupiter.api.Assertions.assertTrue;\n\nclass ${name} {\n    @Test\n    void solvesChallenge() {\n        // TODO: replace with assertions for the challenge.\n        assertTrue(true);\n    }\n}\n`;
}
