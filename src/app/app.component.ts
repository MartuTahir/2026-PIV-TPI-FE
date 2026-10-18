import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { GenericToast } from '@2026-p4-fe/ui';

import { LateAttemptNoticeComponent } from './features/challenges/practical-challenges/pages/late-attempt-notice/late-attempt-notice.component';

/**
 * Root application component.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, GenericToast, LateAttemptNoticeComponent],
  template: `
    <router-outlet />
    <generic-toast />
    <app-late-attempt-notice />
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {}
