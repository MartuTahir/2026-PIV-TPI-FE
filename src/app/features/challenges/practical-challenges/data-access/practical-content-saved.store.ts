/**
 * Marker the practical editor leaves in the tab when it saves the content of a challenge.
 * The roadmap wizard uses it when the editor hands the challenge back, including a browser
 * back or a reload, where the navigation history state is not available.
 */
const KEY_PREFIX = 'practical-challenge:content-saved:';

/**
 * Builds the storage key of the marker of a challenge.
 * @param challengeId challenge identifier
 * @returns the storage key
 */
export const practicalContentSavedKey = (challengeId: string): string =>
  `${KEY_PREFIX}${challengeId}`;

/**
 * Marks the content of a challenge as saved in this tab.
 * @param challengeId challenge identifier
 */
export const markPracticalContentSaved = (challengeId: string): void => {
  try {
    sessionStorage.setItem(practicalContentSavedKey(challengeId), 'true');
  } catch {
    // A disabled storage only costs the hand-back hint; the save itself already landed.
  }
};

/**
 * Whether the practical editor saved the content of a challenge in this tab.
 * @param challengeId challenge identifier
 * @returns true when the editor reported a successful save
 */
export const isPracticalContentSaved = (challengeId: string): boolean => {
  try {
    return sessionStorage.getItem(practicalContentSavedKey(challengeId)) === 'true';
  } catch {
    return false;
  }
};

/**
 * Forgets the saved-content marker of a challenge in this tab.
 * @param challengeId challenge identifier
 */
export const clearPracticalContentSaved = (challengeId: string): void => {
  try {
    sessionStorage.removeItem(practicalContentSavedKey(challengeId));
  } catch {
    // Nothing to remove when the storage is unavailable.
  }
};
