import { HistoryAuthorInfo, HistoryUser } from './parameter-history.model';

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
