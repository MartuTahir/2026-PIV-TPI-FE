import { Injectable, signal } from '@angular/core';

import { onSessionReset } from '../../../core/auth/session-reset';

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
 * It lives in memory until `GET /api/notifications/chat/broadcasts` exists.
 */
export interface DifusionHistoryItem extends DifusionAudience {
  readonly id: string;
  readonly sentAt: string;
  readonly recipientCount: number;
  readonly messages: readonly DifusionStoredMessage[];
}

const HISTORY_LIMIT = 50;

/**
 * Remembers the diffusions of this visit so the same audience can be opened again.
 * Sends go to `POST /api/notifications/chat/broadcasts`. That API still has no list
 * or delete, so the history stays in a signal until it does, and logout clears it.
 */
@Injectable({ providedIn: 'root' })
export class ChatDifusionHistoryService {
  private readonly itemsState = signal<readonly DifusionHistoryItem[]>([]);

  readonly items = this.itemsState.asReadonly();

  constructor() {
    onSessionReset(() => this.reset());
  }

  /** Drops every diffusion. Called when the session ends. */
  reset(): void {
    this.itemsState.set([]);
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
