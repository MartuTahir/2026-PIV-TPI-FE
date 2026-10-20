import { Injectable, signal } from '@angular/core';

/**
 * Remembers which blocked messages the signed-in person already sent for review,
 * and which of those the teacher kept blocked.
 */
@Injectable({ providedIn: 'root' })
export class AppealReviewState {
  private readonly pendingIds = signal<ReadonlySet<string>>(new Set());
  private readonly removedIds = signal<ReadonlySet<string>>(new Set());

  isPending(messageId: string): boolean {
    return this.pendingIds().has(messageId);
  }

  isRemoved(messageId: string): boolean {
    return this.removedIds().has(messageId);
  }

  markPending(messageId: string): void {
    if (!messageId) return;
    this.pendingIds.update(ids => new Set(ids).add(messageId));
    this.removedIds.update(ids => {
      if (!ids.has(messageId)) return ids;
      const next = new Set(ids);
      next.delete(messageId);
      return next;
    });
  }

  /** A resolution kept the pending messages blocked. */
  markPendingRemoved(): void {
    const pending = this.pendingIds();
    if (pending.size === 0) return;
    this.removedIds.update(ids => new Set([...ids, ...pending]));
    this.pendingIds.set(new Set());
  }
}
