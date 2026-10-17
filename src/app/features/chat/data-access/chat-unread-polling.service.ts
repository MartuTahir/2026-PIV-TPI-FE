import { DestroyRef, Injectable, computed, inject } from '@angular/core';

import { ChatPanelDataService } from './chat-panel-data.service';

/** How often the unread counts are refreshed while the tab is visible. */
export const CHAT_UNREAD_POLL_MS = 30_000;

/**
 * Keeps the unread counts fresh without a WebSocket: it asks the backend every
 * {@link CHAT_UNREAD_POLL_MS} and stays quiet while the tab is hidden, refreshing
 * once as soon as the tab is visible again. `total` is the number for the topbar badge.
 */
@Injectable({ providedIn: 'root' })
export class ChatUnreadPollingService {
  private readonly data = inject(ChatPanelDataService);

  private timer: ReturnType<typeof setInterval> | null = null;

  /** Unread messages across every channel of the caller. */
  readonly total = computed(() => {
    let sum = 0;
    for (const count of this.data.unread().values()) {
      sum += count;
    }
    return sum;
  });

  private readonly onVisibilityChange = (): void => {
    if (this.isVisible()) {
      this.data.refreshUnread();
    }
  };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Starts polling. Calling it again while running does nothing. */
  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.timer = setInterval(() => this.tick(), CHAT_UNREAD_POLL_MS);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.tick();
  }

  /** Stops polling and stops listening to the tab visibility. */
  stop(): void {
    if (this.timer === null) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private tick(): void {
    if (this.isVisible()) {
      this.data.refreshUnread();
    }
  }

  private isVisible(): boolean {
    return document.visibilityState === 'visible';
  }
}
