import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericCallout, GenericStatusTone } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../core/i18n';
import {
  AttemptResult,
  AttemptResultStatus,
  StudentContent,
  engineClosesAtTimeUp,
} from '../../data-access/student-attempt.models';

/** Tone of the notice of each state without a grade (CA3). `OPEN` and `GRADED` show none. */
const NOTICE_TONES: Readonly<Partial<Record<AttemptResultStatus, GenericStatusTone>>> = {
  DEADLINE_PASSED: 'warning',
  UNDER_REVIEW: 'info',
  NO_ANSWERS: 'info',
  CORRECTION_EXPIRED: 'warning',
  CLOSED_BY_ENGINE: 'warning',
  LATE_REJECTED: 'danger',
};

/**
 * The notice of an attempt without a grade (HU62 CA3): under review, delivered with no answers,
 * past the deadline, closed or rejected. A graded attempt shows no notice: its summary is
 * `app-attempt-summary`. Presentational: it receives the result already loaded.
 */
@Component({
  selector: 'app-attempt-result',
  imports: [GenericCallout],
  template: `
    @if (notice(); as current) {
      <generic-callout [tone]="current.tone" [title]="current.title">
        <p>{{ current.message }}</p>
      </generic-callout>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      :host:empty {
        display: none;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptResultComponent {
  private readonly i18n = inject(I18nPort);

  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /**
   * HU102: what the engine does when the time is up. With SUBMIT or CLOSE a passed deadline does
   * not wait for the student: the notice says the engine hands in or closes the attempt.
   */
  readonly onTimeLimit = input<StudentContent['onTimeLimit']>(null);

  /** The notice of a state without a grade, or null when there is none to show. */
  readonly notice = computed(() => {
    this.i18n.lang();
    const status = this.result().status;
    const tone = NOTICE_TONES[status];
    const action = this.onTimeLimit();
    const key =
      status === 'DEADLINE_PASSED' && engineClosesAtTimeUp(action) ? `${status}_${action}` : status;
    return tone
      ? {
          tone,
          title: this.i18n.t(`attemptResult.notice.${key}.title`),
          message: this.i18n.t(`attemptResult.notice.${key}.message`),
        }
      : null;
  });
}
