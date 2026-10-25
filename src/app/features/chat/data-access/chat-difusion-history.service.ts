import { Injectable, effect, signal } from '@angular/core';

/** One text already sent inside a diffusion. */
export interface DifusionStoredMessage {
  readonly id: string;
  readonly body: string;
  readonly sentAt: string;
}

/** The audience a diffusion keeps until the owner deletes it. */
export interface DifusionAudience {
  readonly name: string;
  readonly recipientIds: readonly string[];
  readonly recipientNames: readonly string[];
  readonly courseIds: readonly string[];
  readonly courseNames: readonly string[];
}

/**
 * A diffusion the signed-in person keeps reusing: the name, the participants and every message.
 * This is chat history, not an authentication token or a role.
 */
export interface DifusionHistoryItem extends DifusionAudience {
  readonly id: string;
  readonly sentAt: string;
  readonly recipientCount: number;
  readonly messages: readonly DifusionStoredMessage[];
}

const DIFUSION_HISTORY_KEY = 'tpi.chat.difusion-history';
const HISTORY_LIMIT = 50;

/**
 * Remembers the diffusions of this browser so the same audience can be opened again.
 * The notifications API can create a broadcast, but it still has no list or delete for them.
 */
@Injectable({ providedIn: 'root' })
export class ChatDifusionHistoryService {
  private readonly itemsState = signal<readonly DifusionHistoryItem[]>(readDifusionHistory());

  readonly items = this.itemsState.asReadonly();

  constructor() {
    effect(() => {
      const items = this.itemsState();
      localStorage.setItem(DIFUSION_HISTORY_KEY, JSON.stringify(items));
    });
  }

  add(item: DifusionHistoryItem): DifusionHistoryItem {
    this.itemsState.update(history =>
      [item, ...history.filter(entry => entry.id !== item.id)].slice(0, HISTORY_LIMIT),
    );
    return item;
  }

  /** Adds one message and refreshes the audience. The diffusion stays the same one. */
  append(
    id: string,
    message: DifusionStoredMessage,
    audience: DifusionAudience,
  ): DifusionHistoryItem | null {
    const current = this.itemsState().find(item => item.id === id);
    if (!current) return null;
    const saved: DifusionHistoryItem = {
      ...current,
      ...audience,
      sentAt: message.sentAt,
      recipientCount: audience.recipientIds.length,
      messages: [message, ...current.messages],
    };
    this.itemsState.update(history => [saved, ...history.filter(item => item.id !== id)]);
    return saved;
  }

  remove(id: string): void {
    this.itemsState.update(history => history.filter(item => item.id !== id));
  }
}

function readDifusionHistory(): DifusionHistoryItem[] {
  try {
    const raw = localStorage.getItem(DIFUSION_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeHistoryItem)
      .filter((item): item is DifusionHistoryItem => item !== null)
      .slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function normalizeMessage(value: unknown): DifusionStoredMessage | null {
  if (!value || typeof value !== 'object') return null;
  const message = value as Partial<DifusionStoredMessage>;
  if (typeof message.body !== 'string' || typeof message.sentAt !== 'string') return null;
  return {
    id: typeof message.id === 'string' && message.id.length > 0 ? message.id : crypto.randomUUID(),
    body: message.body,
    sentAt: message.sentAt,
  };
}

function normalizeHistoryItem(value: unknown): DifusionHistoryItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<DifusionHistoryItem> & { message?: unknown };
  if (typeof item.id !== 'string' || typeof item.name !== 'string') return null;
  const stored = Array.isArray(item.messages)
    ? item.messages
        .map(normalizeMessage)
        .filter((message): message is DifusionStoredMessage => message !== null)
    : [];
  const messages =
    stored.length > 0
      ? stored
      : typeof item.message === 'string' && typeof item.sentAt === 'string'
        ? [{ id: `${item.id}-legacy`, body: item.message, sentAt: item.sentAt }]
        : [];
  if (messages.length === 0) return null;
  const recipientIds = stringList(item.recipientIds);
  return {
    id: item.id,
    name: item.name,
    sentAt: typeof item.sentAt === 'string' ? item.sentAt : messages[0].sentAt,
    recipientCount:
      typeof item.recipientCount === 'number' ? item.recipientCount : recipientIds.length,
    courseNames: stringList(item.courseNames),
    recipientIds,
    recipientNames: stringList(item.recipientNames),
    courseIds: stringList(item.courseIds),
    messages,
  };
}
