import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { PracticalLaunchHandoff } from '../../data-access/practical-launch-handoff';

/**
 * Persistent notice for an attempt that the Motor created after the student had already left the
 * preparing screen. The attempt exists (and may have consumed a life), so it is never dropped or
 * opened behind the student's back: this notice says so and offers to open it. It stays until the
 * student opens or dismisses it, and it never takes focus. Mounted once in the app shell.
 */
@Component({
  selector: 'app-late-attempt-notice',
  imports: [GenericButton, GenericCallout, TPipe],
  template: `
    @if (handoff.lateAttempt()) {
      <div class="late-attempt" data-testid="late-attempt-notice">
        <generic-callout tone="success" [title]="'attemptPreparing.openedLateTitle' | t">
          <p>{{ 'attemptPreparing.openedLateBody' | t }}</p>
          <generic-button
            action
            variant="primary"
            size="sm"
            (click)="open()"
            data-testid="late-attempt-open"
          >
            {{ 'attemptPreparing.openedLateAction' | t }}
          </generic-button>
          <generic-button
            action
            variant="ghost"
            size="sm"
            (click)="handoff.dismissLate()"
            data-testid="late-attempt-dismiss"
          >
            {{ 'attemptPreparing.openedLateDismiss' | t }}
          </generic-button>
        </generic-callout>
      </div>
    }
  `,
  styleUrl: './late-attempt-notice.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LateAttemptNoticeComponent {
  protected readonly handoff = inject(PracticalLaunchHandoff);
  private readonly router = inject(Router);

  /** Opens the attempt page; it asks for the pairing code by itself, as after the normal flow. */
  open(): void {
    const attempt = this.handoff.takeLate();
    if (attempt) {
      void this.router.navigate(['/challenges/practical/attempts', attempt.attemptId], {
        queryParams: { ...attempt.queryParams },
      });
    }
  }
}
