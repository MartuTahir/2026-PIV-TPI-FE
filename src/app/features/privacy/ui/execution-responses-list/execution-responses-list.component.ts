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
import type { ExecutionResponse } from '../../data-access/privacy.models';
import { humanizeDataKey } from '../../data-access/data-keys';

type Tone = 'success' | 'danger' | 'gold' | 'neutral' | 'primary';

const TONES: Readonly<Record<string, Tone>> = {
  EXECUTED: 'success',
  ACKNOWLEDGED: 'primary',
  NOT_APPLICABLE: 'neutral',
  PARTIAL: 'gold',
  BLOCKED_BY_HOLD: 'gold',
  ERROR: 'danger',
  TIMED_OUT: 'danger',
};
const ICONS: Readonly<Record<string, GenericIconName>> = {
  EXECUTED: 'check',
  ACKNOWLEDGED: 'clock',
  NOT_APPLICABLE: 'minus',
  PARTIAL: 'alert',
  BLOCKED_BY_HOLD: 'lock',
  ERROR: 'alert',
  TIMED_OUT: 'clock',
};
/** The answers that need the resolver before the execution can close. */
const NEEDS_JUSTIFICATION = ['PARTIAL', 'ERROR', 'TIMED_OUT'];

/**
 * The answers of the services of an execution. Each state has an icon and a text besides its tone.
 * An answer that is partial (an unclassified datum), failed or never came can be justified; a hold
 * keeps the execution open until it is released, so it offers nothing. Sending the execution again
 * is an action of the whole execution, not of one row.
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
      <ng-template genericTableCell="stateName" let-row>
        <generic-badge [tone]="tone(row['status'])">
          <generic-icon [name]="icon(row['status'])" [size]="14" />
          {{ row['statusText'] }}
        </generic-badge>
        @if (row['justified']) {
          <generic-badge tone="neutral" size="sm">
            {{ 'privacy.execution.justified' | t }}
          </generic-badge>
        }
      </ng-template>
      <ng-template genericTableCell="actions" let-row>
        @if (row['canJustify']) {
          <generic-button size="sm" variant="secondary" (click)="justify.emit(row['id'])">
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
  /** The id of the answer to justify (`<executionId>:<service>:<phase>`). */
  readonly justify = output<string>();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      { key: 'stateName', header: this.i18n.t('privacy.execution.state'), priority: 'primary' },
      { key: 'results', header: this.i18n.t('privacy.execution.counts') },
      { key: 'actions', header: this.i18n.t('privacy.execution.actions') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const canAct = this.canAct();
    return (this.responses() ?? []).map(response => {
      const key = `privacy.execution.states.${response.status}`;
      const text = this.i18n.t(key);
      return {
        id: response.id,
        serviceName: this.i18n.t(`privacy.services.${response.service}`),
        status: response.status,
        // A state this version does not know is shown as it is, never as a missing key.
        statusText: text === key ? response.status : text,
        stateName: '',
        justified: response.justified,
        results: this.humanResults(response.results),
        actions: '',
        canJustify: canAct && !response.justified && NEEDS_JUSTIFICATION.includes(response.status),
      };
    });
  });

  /**
   * What a service did, in words: the back end sends its counters as text (`{user_totp=0, ...}`).
   * Zeros are left out, and a service that changed nothing says so.
   */
  private humanResults(results: unknown): string {
    const text = typeof results === 'string' ? results : '';
    const pairs = [...text.matchAll(/([a-z0-9_]+)=(d+)/gi)]
      .map(([, name, count]) => [name, Number(count)] as const)
      .filter(([, count]) => count > 0);
    if (pairs.length === 0) return this.i18n.t('privacy.execution.noChanges');
    return pairs
      .map(([name, count]) => {
        const key = `privacy.counters.${name}`;
        const label = this.i18n.t(key);
        return `${label === key ? humanizeDataKey(name) : label}: ${count}`;
      })
      .join(' · ');
  }

  protected tone(status: unknown): Tone {
    return TONES[String(status)] ?? 'neutral';
  }

  protected icon(status: unknown): GenericIconName {
    return ICONS[String(status)] ?? 'minus';
  }
}
