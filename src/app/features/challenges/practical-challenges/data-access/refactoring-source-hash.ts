import type { LanguageDefinition } from './language-registry';
import { WorkspaceFileDto } from './practical-challenges.models';
import { isRefactoringTestPath } from './refactoring-baseline-notice';

const STATEMENT_FILE = 'consigna.md';
const README_FILE = 'readme.md';

/** Normalizes a repository path the same way the backend reads it. */
const normalizePath = (path: string): string => path.replaceAll('\\', '/');

/** Whether a path is the statement or the readme, which affects no analysis or baseline. */
export const isRefactoringDocumentation = (path: string): boolean => {
  const normalized = normalizePath(path).toLowerCase();
  return (
    normalized === STATEMENT_FILE ||
    normalized.endsWith(`/${STATEMENT_FILE}`) ||
    normalized === README_FILE ||
    normalized.endsWith(`/${README_FILE}`)
  );
};

/**
 * Deterministic SHA-256 of the non-test starter files, matching
 * `RefactoringSourceSet.sourceHash` in the backend: sorted paths and contents separated by NUL.
 * @param files files of the saved template
 * @param language language definition used to leave tests out
 * @returns the hash, or null when Web Crypto is unavailable
 */
export async function refactoringSourceHash(
  files: readonly WorkspaceFileDto[],
  language: LanguageDefinition,
): Promise<string | null> {
  const identityFiles = files
    .filter(file => !isRefactoringTestPath(file.path, language))
    .filter(file => !isRefactoringDocumentation(file.path))
    .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  identityFiles.forEach(file => {
    parts.push(encoder.encode(normalizePath(file.path)));
    parts.push(new Uint8Array([0]));
    parts.push(encoder.encode(file.content));
    parts.push(new Uint8Array([0]));
  });
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  parts.forEach(part => {
    bytes.set(part, offset);
    offset += part.length;
  });
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}
