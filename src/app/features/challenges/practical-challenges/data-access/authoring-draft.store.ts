import { WorkspaceFileDto } from './practical-challenges.models';
import { DraftStorage, isWorkspaceFile } from './workspace-draft.store';

/**
 * Version of the persisted authoring draft payload. Bumping it invalidates older
 * drafts instead of reading a shape this build cannot interpret.
 */
export const AUTHORING_DRAFT_VERSION = 1;

/**
 * Local, per-device draft of a challenge template the professor is authoring.
 * It is only a cache: the source of truth is always the template the backend
 * returns. The `originalPaths` are the paths the template had when it was
 * loaded, so a removal can still be told from a file added in this session after
 * a page reload.
 */
export interface AuthoringDraft {
  readonly version: number;
  readonly challengeId: string;
  readonly savedAt: string;
  readonly files: readonly WorkspaceFileDto[];
  readonly originalPaths: readonly string[];
}

/**
 * Builds the storage key of a challenge authoring draft.
 * @param challengeId challenge identifier
 * @returns the storage key
 */
export const authoringDraftKey = (challengeId: string): string =>
  `practical-challenge:authoring-draft:${challengeId}`;

/**
 * Parses a persisted authoring draft, discarding anything this build cannot
 * read.
 * @param raw raw payload read from storage
 * @returns the parsed draft, or null when it is missing or invalid
 */
export const parseAuthoringDraft = (raw: string | null): AuthoringDraft | null => {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const candidate = parsed as Partial<AuthoringDraft>;
    if (
      candidate.version !== AUTHORING_DRAFT_VERSION ||
      typeof candidate.challengeId !== 'string' ||
      !Array.isArray(candidate.files) ||
      !Array.isArray(candidate.originalPaths)
    ) {
      return null;
    }
    return {
      version: AUTHORING_DRAFT_VERSION,
      challengeId: candidate.challengeId,
      savedAt: typeof candidate.savedAt === 'string' ? candidate.savedAt : '',
      files: candidate.files.filter(isWorkspaceFile),
      originalPaths: candidate.originalPaths.filter(
        (path): path is string => typeof path === 'string',
      ),
    };
  } catch {
    return null;
  }
};

/**
 * Reads the authoring draft of a challenge.
 * @param storage draft storage
 * @param challengeId challenge identifier
 * @returns the stored draft, or null when there is none or it is invalid
 */
export const readAuthoringDraft = (
  storage: DraftStorage,
  challengeId: string,
): AuthoringDraft | null => parseAuthoringDraft(storage.getItem(authoringDraftKey(challengeId)));

/**
 * Persists the authoring draft of a challenge, ignoring storage failures so a
 * full or disabled storage never breaks the editor.
 * @param storage draft storage
 * @param draft draft to persist
 */
export const writeAuthoringDraft = (storage: DraftStorage, draft: AuthoringDraft): void => {
  try {
    storage.setItem(authoringDraftKey(draft.challengeId), JSON.stringify(draft));
  } catch {
    // A failed write only costs the local cache; the editor keeps the content.
  }
};

/**
 * Removes the authoring draft of a challenge.
 * @param storage draft storage
 * @param challengeId challenge identifier
 */
export const clearAuthoringDraft = (storage: DraftStorage, challengeId: string): void => {
  try {
    storage.removeItem(authoringDraftKey(challengeId));
  } catch {
    // Nothing to recover from a failed removal.
  }
};
