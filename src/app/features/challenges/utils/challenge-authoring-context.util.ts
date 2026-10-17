import { DefaultUrlSerializer, ParamMap } from '@angular/router';

import { safeReturnUrl } from '../../../core/utils/safe-return-url';

/**
 * Course context carried through challenge authoring when the professor started
 * from a course section. Every field is optional and only present when the URL
 * carries a valid value; consumers can pass the result straight to
 * `queryParams` so the context survives the next screen of the flow.
 */
export interface ChallengeAuthoringContext {
  readonly origin?: 'course';
  readonly courseCohortId?: string;
  readonly sectionId?: string;
  readonly returnUrl?: string;
}

/** Canonical UUID form: eight-four-four-four-twelve hexadecimal digits. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readUuid(params: Pick<ParamMap, 'get'>, name: string): string | undefined {
  const value = params.get(name)?.trim() ?? '';
  return UUID_PATTERN.test(value) ? value : undefined;
}

/**
 * Reads the allowlisted challenge-authoring context out of a query-param map.
 * Angular already decoded each value once, so `returnUrl` goes straight to
 * `safeReturnUrl`: local paths keep their literal query and fragment, and
 * anything that could redirect off-origin is dropped. Invalid or absent fields
 * are omitted instead of guessed.
 */
export function readChallengeAuthoringContext(
  params: Pick<ParamMap, 'get'> | null,
): ChallengeAuthoringContext {
  if (!params) {
    return {};
  }
  const origin = params.get('origin')?.trim();
  const courseCohortId = readUuid(params, 'courseCohortId');
  const sectionId = readUuid(params, 'sectionId');
  let returnUrl = safeReturnUrl(params.get('returnUrl'));
  if (returnUrl) {
    try {
      // Validate router syntax without changing the original query or fragment.
      new DefaultUrlSerializer().parse(returnUrl);
    } catch {
      returnUrl = null;
    }
  }
  return {
    ...(origin === 'course' ? { origin: 'course' as const } : {}),
    ...(courseCohortId ? { courseCohortId } : {}),
    ...(sectionId ? { sectionId } : {}),
    ...(returnUrl ? { returnUrl } : {}),
  };
}
