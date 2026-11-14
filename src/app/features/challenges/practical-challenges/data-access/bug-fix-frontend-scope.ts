import { COMPOSITION_PATH } from './component-add.wire';

/** Which project of a bug-fixing challenge with a frontend is tested, so the author knows where a bug can go. */
export type BugFixFrontendScope = 'javaOnly' | 'eitherProject';

interface CompositionComponentLike {
  readonly function?: unknown;
  readonly stack_id?: unknown;
}

/**
 * Tells where the bug of a bug-fixing challenge with a frontend can be planted. The frontend is tested only when the
 * composition of the draft gives it a stack of its own (a JavaScript or TypeScript frontend graded with Vitest, which
 * the backend sets up when the deployment grades the frontend); otherwise only the Java project runs its tests, and a
 * bug in the frontend would never be detected. Angular has no runner, so it is always Java only.
 *
 * @param frontendKind the frontend of the challenge, lower case; null or `none` when it has none
 * @param files the files of the draft, the composition among them when it has one
 * @returns the scope, or null for a challenge without a frontend
 */
export function bugFixFrontendScope(
  frontendKind: string | null | undefined,
  files: readonly { readonly path: string; readonly content: string }[],
): BugFixFrontendScope | null {
  const kind = frontendKind?.trim().toLowerCase();
  if (!kind || kind === 'none') return null;
  const composition = files.find(file => file.path === COMPOSITION_PATH)?.content;
  return composition && gradesAFrontend(composition) ? 'eitherProject' : 'javaOnly';
}

function gradesAFrontend(composition: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(composition);
  } catch {
    return false;
  }
  const components = (parsed as { components?: unknown } | null)?.components;
  if (!Array.isArray(components)) return false;
  return components.some((component: CompositionComponentLike | null) => {
    const stack = component?.stack_id;
    return (
      component?.function === 'FRONTEND' && typeof stack === 'string' && stack.trim().length > 0
    );
  });
}
