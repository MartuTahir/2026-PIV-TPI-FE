import { Injectable, signal } from '@angular/core';

import { tabForCategory, type NotificationFilterTabId } from './notification-filter-tabs';

const STORAGE_KEY = 'tpi.notification.mutedCategories';

/**
 * Categories whose arrival sound is silenced. The choice stays in this browser.
 */
@Injectable({ providedIn: 'root' })
export class NotificationMuteService {
  private readonly mutedState = signal<ReadonlySet<NotificationFilterTabId>>(this.read());

  readonly muted = this.mutedState.asReadonly();

  isMuted(category: string | null | undefined): boolean {
    return this.mutedState().has(tabForCategory(category));
  }

  toggle(category: string | null | undefined): void {
    const tab = tabForCategory(category);
    const next = new Set(this.mutedState());
    if (next.has(tab)) {
      next.delete(tab);
    } else {
      next.add(tab);
    }
    this.mutedState.set(next);
    this.write(next);
  }

  private read(): ReadonlySet<NotificationFilterTabId> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      return new Set(
        parsed.filter((value): value is NotificationFilterTabId => typeof value === 'string'),
      );
    } catch {
      return new Set();
    }
  }

  private write(muted: ReadonlySet<NotificationFilterTabId>): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...muted]));
    } catch {
      // A private window can refuse storage; the mute still applies for this visit.
    }
  }
}
