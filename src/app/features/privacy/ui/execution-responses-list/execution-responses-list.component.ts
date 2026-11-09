import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericTable,
  GenericTableCell,
  type GenericIconName,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { ExecutionResponse, MicroState } from '../../data-access/privacy.models';

const TONES: Record<MicroState, 'success' | 'danger' | 'gold' | 'neutral' | 'primary'> = {
  EXECUTED: 'success',
  NOT_APPLICABLE: 'neutral',
  PENDING: 'primary',
  PARTIAL: 'gold',
  BLOCKED_BY_HOLD: 'gold',
  ERROR: 'danger',
  TIMED_OUT: 'danger',
};
const ICONS: Record<MicroState, GenericIconName> = {
  EXECUTED: 'check',
  NOT_APPLICABLE: 'minus',
  PENDING: 'clock',
  PARTIAL: 'alert',
  BLOCKED_BY_HOLD: 'lock',
  ERROR: 'alert',
  TIMED_OUT: 'clock',
};

/**
 * Status of an execution, one row per service. Each state has an icon and a text besides its tone.
 * A service in error or timed out can be resent; one with an unclassified datum asks a justification;
 * a hold keeps the execution open until it is released, so it offers neither.
 */
@Component({
  selector: 'app-execution-responses-list',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericIcon, GenericTable, GenericTableCell, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [compact]="true"
      [caption]="i18n.t('privacy.execution.caption')"
      [emptyMessage]="i18n.t('privacy.execution.empty')"
    >
      <ng-template genericTableCell="state" let-row>
        <generic-badge [tone]="tone(row['stateCode'])">
          <generic-icon [name]="icon(row['stateCode'])" [size]="14" />
          {{ 'privacy.execution.states.' + row['stateCode'] | t }}
        </generic-badge>
      </ng-template>
      <ng-template genericTableCell="actions" let-row>
        @if (row['canResend']) {
          <generic-button size="sm" variant="secondary" (click)="resend.emit(row['service'])">
            {{ 'privacy.execution.resend' | t }}
          </generic-button>
        }
        @if (row['canJustify']) {
          <generic-button size="sm" variant="secondary" (click)="justify.emit(row['service'])">
            {{ 'privacy.execution.justify' | t }}
          </generic-button>
        }
      </ng-template>
    </generic-table>
  `,
})
export class ExecutionResponsesListComponent {
  protected readonly i18n = inject(I18nPort);

  readonly responses = input<readonly ExecutionResponse[] | undefined>();
  /** The resolver can act; false for the requester or a read-only view. */
  readonly canAct = input(false);
  readonly resend = output<string>();
  readonly justify = output<string>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      { key: 'state', header: this.i18n.t('privacy.execution.state'), priority: 'primary' },
      { key: 'counts', header: this.i18n.t('privacy.execution.counts') },
      { key: 'actions', header: this.i18n.t('privacy.execution.actions') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const canAct = this.canAct();
    return (this.responses() ?? []).map(response => ({
      id: `${response.service}-${response.phase}`,
      service: response.service,
      serviceName: this.i18n.t(`privacy.services.${response.service}`),
      stateCode: response.state,
      state: response.state,
      counts: Object.entries(response.counts ?? {})
        .map(([key, value]) => `${key}: ${value}`)
        .join(', '),
      actions: '',
      canResend: canAct && (response.state === 'ERROR' || response.state === 'TIMED_OUT'),
      canJustify: canAct && response.state === 'PARTIAL' && !response.justified,
    }));
  });

  protected tone(state: string): (typeof TONES)[MicroState] {
    return TONES[state as MicroState] ?? 'neutral';
  }

  protected icon(state: string): GenericIconName {
    return ICONS[state as MicroState] ?? 'minus';
  }
}
