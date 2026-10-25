const TYPING_KEY = 'tpi.chat.typing';
const READ_KEY = 'tpi.chat.read';
const TYPING_MS = 2500;

interface ChatNote {
  readonly channelId: string;
  readonly userId: string;
  readonly at: number;
}

function notes(key: string): ChatNote[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (note): note is ChatNote =>
        !!note &&
        typeof note === 'object' &&
        typeof (note as ChatNote).channelId === 'string' &&
        typeof (note as ChatNote).userId === 'string' &&
        typeof (note as ChatNote).at === 'number',
    );
  } catch {
    return [];
  }
}

function writeNotes(key: string, next: readonly ChatNote[]): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(key, JSON.stringify(next));
}

/** The open room is being written in. Another session of this browser can show "escribiendo…". */
export function noteTyping(channelId: string, userId: string): void {
  const now = Date.now();
  const kept = notes(TYPING_KEY).filter(
    note => now - note.at < TYPING_MS && !(note.channelId === channelId && note.userId === userId),
  );
  writeNotes(TYPING_KEY, [...kept, { channelId, userId, at: now }]);
}

/** The room is on screen, so messages up to this moment count as read for this person. */
export function noteRead(channelId: string, userId: string): void {
  const kept = notes(READ_KEY).filter(
    note => !(note.channelId === channelId && note.userId === userId),
  );
  writeNotes(READ_KEY, [...kept, { channelId, userId, at: Date.now() }]);
}

/** Someone else in this room wrote in the last few seconds. */
export function othersTyping(channelId: string, selfId: string | null): boolean {
  const now = Date.now();
  return notes(TYPING_KEY).some(
    note => note.channelId === channelId && note.userId !== selfId && now - note.at < TYPING_MS,
  );
}

/**
 * Every other member opened the room after this message.
 * A group shows "visto" only then. A 1:1 has a single other member.
 */
export function seenByEveryone(
  channelId: string,
  selfId: string | null,
  memberIds: readonly string[],
  messageAt: number,
): boolean {
  if (!Number.isFinite(messageAt)) return false;
  const others = memberIds.filter(id => id && id !== selfId);
  if (others.length === 0) return false;
  const reads = notes(READ_KEY).filter(note => note.channelId === channelId);
  return others.every(id => reads.some(note => note.userId === id && note.at >= messageAt));
}

/** A message that can carry "visto": one of mine, already delivered, with a send time. */
export interface SeenCandidate {
  readonly id: string;
  readonly from: 'me' | 'them';
  readonly status: string;
  readonly createdAt?: string | null;
}

/**
 * The newest message of mine that the other members already opened the room after.
 * A later message of mine stays unmarked until they read that one too.
 */
export function lastSeenOwnId(
  channelId: string,
  selfId: string | null,
  memberIds: readonly string[],
  messages: readonly SeenCandidate[],
): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.from !== 'me' || message.status !== 'DELIVERED' || !message.createdAt) continue;
    if (seenByEveryone(channelId, selfId, memberIds, Date.parse(message.createdAt))) {
      return message.id;
    }
  }
  return null;
}
