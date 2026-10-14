import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { GenericCallout, type GenericCalloutTone } from '@2026-p4-fe/ui';

import {
  SaveFeedbackService,
  type FeedbackType,
} from '../../data-access/feedback/save-feedback.service';

const TONE_OF: Record<FeedbackType, GenericCalloutTone> = {
  ok: 'green',
  error: 'red',
};

/**
 * Renders `SaveFeedbackService.items()` as dismissible toasts, one `generic-callout`
 * (the library's component, not a bespoke one) per item — this file only adds the
 * floating stack and the auto/click dismiss, since the library has no toast/snackbar
 * primitive of its own. Nothing consumed that signal before this component existed:
 * every `feedback.ok`/`feedback.error` call across the roadmap feature was silently
 * queued and never shown on screen. Mounted once in the shell, so every roadmap page
 * gets it for free.
 */
@Component({
  selector: 'app-feedback-toast',
  standalone: true,
  imports: [GenericCallout],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast-stack" role="status" aria-live="polite">
      @for (item of feedback.items(); track item.id) {
        <button type="button" class="toast-item" (click)="dismiss(item.id)">
          <generic-callout [tone]="toneOf(item.type)">{{ item.message }}</generic-callout>
        </button>
      }
    </div>
  `,
  styles: `
    .toast-stack {
      position: fixed;
      right: 1rem;
      bottom: 1rem;
      z-index: 1000;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: 20rem;
      max-width: calc(100vw - 2rem);
      pointer-events: none;
    }
    .toast-item {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      text-align: left;
      cursor: pointer;
      pointer-events: auto;
      filter: drop-shadow(0 2px 8px color-mix(in srgb, var(--tpi-text) 25%, transparent));
    }
  `,
})
export class FeedbackToastComponent {
  protected readonly feedback = inject(SaveFeedbackService);

  protected toneOf(type: FeedbackType): GenericCalloutTone {
    return TONE_OF[type];
  }

  dismiss(id: number): void {
    this.feedback.dismiss(id);
  }
}
