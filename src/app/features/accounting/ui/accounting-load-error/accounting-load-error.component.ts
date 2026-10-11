import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import type {
  AccountingLoadError,
  AccountingLoadErrorKind,
} from '../../data-access/accounting-error';
import { TPipe } from '../../../../core/i18n';

/** Whether retrying can help, for each kind of failure; its copy is `accounting.errors.<kind>`. */
const RETRY: Record<AccountingLoadErrorKind, boolean> = {
  'no-account': true,
  forbidden: false,
  unavailable: true,
  unknown: true,
};

/**
 * Failed read of the economy page: a translated explanation of the failure, a retry when
 * it can help and the request id, so the team can find the case in the Accounting logs.
 * It never shows the backend message.
 */
@Component({
  selector: 'app-accounting-load-error',
  imports: [TPipe, GenericButton, GenericEmptyState],
  template: `
    <generic-empty-state [title]="copy().titleKey | t" [description]="copy().descriptionKey | t">
      @if (copy().retry) {
        <generic-button action variant="ghost" size="sm" (click)="retry.emit()">
          {{ 'accounting.errors.retry' | t }}
        </generic-button>
      }
    </generic-empty-state>
    @if (error().requestId; as requestId) {
      <p class="reference">
        {{ 'accounting.errors.reference' | t }}
        <code>{{ requestId }}</code>
      </p>
    }
  `,
  styleUrl: './accounting-load-error.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingLoadErrorComponent {
  readonly error = input.required<AccountingLoadError>();
  readonly retry = output<void>();

  protected readonly copy = computed(() => {
    const { kind } = this.error();
    return {
      titleKey: `accounting.errors.${kind}.title`,
      descriptionKey: `accounting.errors.${kind}.description`,
      retry: RETRY[kind],
    };
  });
}
