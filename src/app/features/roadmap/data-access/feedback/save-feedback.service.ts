import { inject, Injectable } from '@angular/core';

import { ToastService } from '../../../../core/services/toast.service';

export type FeedbackType = 'ok' | 'error';

/** Copies of the same message kept on screen at once, so a row of deletions does not stack a wall. */
const MAX_SAME_MESSAGE = 2;

/**
 * Explicit save feedback for the teacher's view (05-design-system.md §6/§7): "no invisible
 * autosave" — every create/edit/remove shows a brief message that dismisses itself.
 *
 * Delegates to the application `ToastService` (which wraps the institutional UI kit
 * `ToastService` and is rendered by the global `<generic-toast />`), so the roadmap shows no
 * bespoke toast of its own.
 */
@Injectable({ providedIn: 'root' })
export class SaveFeedbackService {
  private readonly toast = inject(ToastService);

  ok(message: string): void {
    this.show('success', message);
  }

  error(message: string): void {
    this.show('error', message);
  }

  /**
   * Shows the message while keeping at most {@link MAX_SAME_MESSAGE} copies of the same text on
   * screen: the oldest duplicate is dismissed first, so the latest action is always acknowledged
   * but repeated feedback (e.g. deleting several nodes) cannot fill the corner with toasts.
   */
  private show(kind: FeedbackType, message: string): void {
    const same = this.toast.toasts().filter(current => current.message === message);
    if (same.length >= MAX_SAME_MESSAGE) {
      this.toast.dismiss(same[0].id);
    }
    if (kind === 'ok') {
      this.toast.success(message);
    } else {
      this.toast.error(message);
    }
  }
}
