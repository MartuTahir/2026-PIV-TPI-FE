import { languageDefinition, LanguageDefinition, validLanguageTestPath } from './language-registry';
export type AuthoringTemplate = 'java' | 'public-test' | 'private-test' | 'readme';

export const AUTHORING_TEMPLATE_PATHS = authoringTemplatePaths(languageDefinition());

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
export function buildAuthoringTemplate(
  template: AuthoringTemplate,
  path: string,
  language: LanguageDefinition = languageDefinition(),
): string | null {
  if (!validLanguageTestPath(path, language)) return null;
  return language.authoringTemplate(template, path);
}

export function authoringTemplatePaths(
  language: LanguageDefinition,
): Record<AuthoringTemplate, string> {
  return {
    java: language.mainSource,
    'public-test': `${language.publicTests}/${language.testFile}`,
    'private-test': `${language.privateTests}/${language.privateTestFile ?? language.testFile}`,
    readme: 'README.md',
  };
}
