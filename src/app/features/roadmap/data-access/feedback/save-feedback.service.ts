import { inject, Injectable } from '@angular/core';

import { ToastService } from '../../../../core/services/toast.service';

export type FeedbackType = 'ok' | 'error';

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
    this.toast.success(message);
  }

  error(message: string): void {
    this.toast.error(message);
  }
}
