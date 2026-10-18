import { UserLookup } from '../../admin/data-access/user-lookup.service';

/**
 * What the marketplace knows so far about the accounts behind its author ids, as
 * `UserLookupService` exposes it: the resolved accounts and the ids it could not read.
 */
export interface MarketplaceAuthorDirectory {
  users: ReadonlyMap<string, UserLookup>;
  unknown: ReadonlySet<string>;
  failed: ReadonlySet<string>;
}

/**
 * How the author of a shared challenge is shown (G09-HU41): by name once users-service
 * answers, as loading while the lookup is in flight, unidentified when there is no
 * account or no name, and unavailable when the lookup itself failed (worth a retry). The raw id is never shown to the professor.
 */
export type MarketplaceAuthor =
  | { status: 'resolved'; name: string }
  | { status: 'loading' }
  | { status: 'unidentified' }
  | { status: 'unavailable' };

/** Joins first and last names, dropping blanks and repeated spaces; empty when both are blank. */
export function authorFullName(
  firstNames: string | null | undefined,
  lastNames: string | null | undefined,
): string {
  return [firstNames, lastNames]
    .map(part => (part ?? '').trim().replace(/\s+/g, ' '))
    .filter(part => part !== '')
    .join(' ');
}

/** Resolves the author shown for one id from what the lookup knows so far. */
export function resolveMarketplaceAuthor(
  authorId: string | null | undefined,
  directory: MarketplaceAuthorDirectory,
): MarketplaceAuthor {
  if (!authorId || authorId.trim() === '') {
    return { status: 'unidentified' };
  }
  const user = directory.users.get(authorId);
  if (user) {
    const name = authorFullName(user.firstNames, user.lastNames);
    return name === '' ? { status: 'unidentified' } : { status: 'resolved', name };
  }
  if (directory.unknown.has(authorId)) {
    return { status: 'unidentified' };
  }
  if (directory.failed.has(authorId)) {
    return { status: 'unavailable' };
  }
  return { status: 'loading' };
}

/** Distinct, non-blank author ids in their first order, so each account is asked for once. */
export function distinctAuthorIds(authorIds: Iterable<string | null | undefined>): string[] {
  const ids: string[] = [];
  for (const id of authorIds) {
    if (id && id.trim() !== '' && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}
