/**
 * The last copilot conversation the teacher opened in this browser, per course and challenge, so a
 * reload after the handoff can show the finished conversation (H16) instead of "no conversation
 * open". It stores only two opaque ids: the copilot conversation and, once it was handed off, the
 * calibration draft to review. It carries no credential, token or role (FORBIDDEN #10), and every
 * read or write is guarded because storage can be blocked.
 */

/** What the browser remembers of one course (and challenge) copilot. */
export interface CopilotPointer {
  /** The id of the last conversation opened (`GET /calibration-copilot/sessions/{id}`). */
  readonly conversationId: string;
  /** The calibration draft the handoff created, when the conversation was handed off. */
  readonly draftId: string | null;
}

const KEY_PREFIX = 'copilot-pointer:';

/** @returns the storage key of a course and challenge (no auth-looking words, see FORBIDDEN #10). */
function keyOf(courseId: string, challengeId: string | null): string {
  return `${KEY_PREFIX}${courseId}:${challengeId ?? 'course'}`;
}

/** @returns the remembered pointer, or null when there is none or it is not readable. */
export function readCopilotPointer(
  courseId: string,
  challengeId: string | null,
): CopilotPointer | null {
  try {
    const raw = localStorage.getItem(keyOf(courseId, challengeId));
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    const conversationId = parsed?.['conversationId'];
    const draftId = parsed?.['draftId'];
    if (typeof conversationId !== 'string' || conversationId === '') return null;
    return {
      conversationId,
      draftId: typeof draftId === 'string' && draftId !== '' ? draftId : null,
    };
  } catch {
    return null;
  }
}

/** Remembers the conversation (and its draft, when known) for the next reload. */
export function writeCopilotPointer(
  courseId: string,
  challengeId: string | null,
  pointer: CopilotPointer,
): void {
  try {
    localStorage.setItem(keyOf(courseId, challengeId), JSON.stringify(pointer));
  } catch {
    // Without storage the finished conversation is not restored after a reload; the page still works.
  }
}

/** Forgets the pointer, so a deleted conversation is never asked for again. */
export function clearCopilotPointer(courseId: string, challengeId: string | null): void {
  try {
    localStorage.removeItem(keyOf(courseId, challengeId));
  } catch {
    // Without storage there was nothing to forget.
  }
}
