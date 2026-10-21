import { Injectable, signal } from '@angular/core';

/** The verdict a teacher gave an appeal. */
export type AppealVerdict = 'ACCEPTED' | 'REJECTED';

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

  /**
   * A teacher closed the appeal of one message. Only that message changes: a verdict
   * never reaches the other messages the person has under review.
   */
  resolve(messageId: string, verdict: AppealVerdict): void {
    if (!messageId || !this.pendingIds().has(messageId)) return;
    this.pendingIds.update(ids => {
      const next = new Set(ids);
      next.delete(messageId);
      return next;
    });
    if (verdict === 'REJECTED') {
      this.removedIds.update(ids => new Set(ids).add(messageId));
    }
  }
}
