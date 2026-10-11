import {
  HistoryAuthorInfo,
  HistoryUser,
  HistoryVersionView,
  ParameterHistoryEntry,
} from './parameter-history.model';

/** Shown while the users directory is still loading and the author is not known yet. */
const LOADING_AUTHOR_LABEL = 'Cargando autor…';

/**
 * Resolves an author identifier into what the history displays: name, optional email and
 * the original identifier for the tooltip.
 *
 * Every `SYSTEM*` actor (`SYSTEM`, `SYSTEM_SEED`, `SYSTEM_ALIGN`, ...) is a write made by
 * the platform itself, never a directory user, so all of them read as "Sistema" while the
 * tooltip keeps the exact value.
 */
export function formatHistoryAuthor(
  changedBy: string | null | undefined,
  userMap?: Map<string, HistoryUser>,
  directoryLoading = false,
): HistoryAuthorInfo {
  if (!changedBy) {
    return { displayName: 'Sistema', tooltip: 'SYSTEM' };
  }
  if (changedBy.startsWith('SYSTEM')) {
    return { displayName: 'Sistema', tooltip: changedBy };
  }
  const user = userMap?.get(changedBy);
  if (user) {
    return {
      displayName: user.fullName,
      // The directory falls back to the email when a user has no names: show it only once.
      email: user.email !== user.fullName ? user.email : undefined,
      tooltip: changedBy,
    };
  }
  return {
    displayName: directoryLoading ? LOADING_AUTHOR_LABEL : changedBy,
    tooltip: changedBy,
  };
}

/** Directory users by id, with the name the history shows (the email when they have none). */
export function buildHistoryUserMap(
  users: readonly { id: string; firstNames?: string; lastNames?: string; email: string }[],
): Map<string, HistoryUser> {
  const map = new Map<string, HistoryUser>();
  for (const user of users) {
    const name = [user.firstNames, user.lastNames].filter(Boolean).join(' ').trim();
    map.set(user.id, { fullName: name || user.email, email: user.email });
  }
  return map;
}

/**
 * Newest version first, each with its author resolved, so the history page and the catalog
 * side panel render the same list.
 */
export function withHistoryAuthors(
  entries: readonly ParameterHistoryEntry[],
  userMap: Map<string, HistoryUser>,
  directoryLoading: boolean,
): HistoryVersionView[] {
  return [...entries]
    .sort((a, b) => b.version - a.version)
    .map(entry => ({
      ...entry,
      author: formatHistoryAuthor(entry.changedBy, userMap, directoryLoading),
    }));
}
