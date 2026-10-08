import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { LlmModelStatus } from '../../data-access/llm-model.models';

const STATUS_LABELS: Record<LlmModelStatus, string> = {
  PENDING_REVIEW: 'Pendiente de revisión',
  APPROVED: 'Aprobado',
  RESERVE: 'Reserva',
  REJECTED: 'Rechazado',
  ACTIVE: 'Activo',
  RETIRED: 'Retirado',
};

/**
 * Presentational badge that renders a model status with a tone and its text.
 */
@Component({
  selector: 'app-llm-model-status-badge',
  standalone: true,
  imports: [GenericBadge],
  template: `
    <generic-badge [tone]="tone()">{{ label() }}</generic-badge>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmModelStatusBadgeComponent {
  /**
   * Status to render.
   */
  readonly status = input.required<LlmModelStatus>();

  /**
   * Spanish display label for the status.
   */
  readonly label = computed<string>(() => STATUS_LABELS[this.status()]);

  /**
   * Badge tone for the status.
   */
  readonly tone = computed<'cyan' | 'gold' | 'red' | 'green' | 'neutral'>(() => {
    switch (this.status()) {
      case 'PENDING_REVIEW':
        return 'cyan';
      case 'APPROVED':
      case 'RESERVE':
        return 'gold';
      case 'REJECTED':
        return 'red';
      case 'ACTIVE':
        return 'green';
      case 'RETIRED':
        return 'neutral';
    }
  });
}
