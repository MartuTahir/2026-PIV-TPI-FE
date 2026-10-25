import { Injectable, effect, signal } from '@angular/core';

/** One broadcast the signed-in person already sent, kept so the list is there on the next visit. */
export interface DifusionHistoryItem {
  readonly id: string;
  readonly name: string;
  readonly message: string;
  readonly sentAt: string;
  readonly recipientCount: number;
  readonly courseNames: readonly string[];
  /** People the broadcast reached, so a later message can use the same audience. */
  readonly recipientIds: readonly string[];
  /** Courses those people were picked from. */
  readonly courseIds: readonly string[];
}

const DIFUSION_HISTORY_KEY = 'tpi.chat.difusion-history';
const HISTORY_LIMIT = 50;

/**
 * Broadcasts this browser already sent.
 *
 * The chat API stores a broadcast when it is sent, but it does not list or delete them yet.
 * This key is a history of messages, not an authentication token or a role.
 */
@Injectable({ providedIn: 'root' })
export class ChatDifusionHistoryService {
  private readonly itemsState = signal<readonly DifusionHistoryItem[]>(readDifusionHistory());

  /** Newest first. */
  readonly items = this.itemsState.asReadonly();

  constructor() {
    effect(() => {
      const history = this.itemsState();
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(DIFUSION_HISTORY_KEY, JSON.stringify(history));
    });
  }

  record(item: DifusionHistoryItem): void {
    this.itemsState.update(history => [item, ...history].slice(0, HISTORY_LIMIT));
  }

  remove(id: string): void {
    this.itemsState.update(history => history.filter(item => item.id !== id));
  }
}

function readDifusionHistory(): DifusionHistoryItem[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(DIFUSION_HISTORY_KEY) ?? '[]') as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap(item => normalizeHistoryItem(item) ?? []);
  } catch {
    return [];
  }
}

function normalizeHistoryItem(value: unknown): DifusionHistoryItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<DifusionHistoryItem>;
  if (
    typeof item.id !== 'string' ||
    typeof item.name !== 'string' ||
    typeof item.message !== 'string'
  ) {
    return null;
  }
  return {
    id: item.id,
    name: item.name,
    message: item.message,
    sentAt: typeof item.sentAt === 'string' ? item.sentAt : '',
    recipientCount: typeof item.recipientCount === 'number' ? item.recipientCount : 0,
    courseNames: stringList(item.courseNames),
    recipientIds: stringList(item.recipientIds),
    courseIds: stringList(item.courseIds),
  };
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}
