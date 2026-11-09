import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import type { PrivacyScope } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

/**
 * Retention holds and the hold requests of other services (TODO(PR 3): mocked). A hold is active
 * only when every expected service acknowledged it: while some are missing it shows "placing" and
 * no erasure goes out. Releasing and answering a request ask the double confirmation.
 */
@Component({
  selector: 'app-privacy-retention-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h3>{{ 'privacy.retention.holds' | t }}</h3>
    <p class="lead">{{ 'privacy.retention.holdsLead' | t }}</p>
    @if (holds.error()) {
      <app-error-state
        [description]="'privacy.retention.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="holds.reload()"
      />
    } @else {
      <generic-table
        [columns]="holdColumns()"
        [rows]="holdRows()"
        [pageSize]="8"
        [caption]="'privacy.retention.holds' | t"
        [emptyMessage]="'privacy.retention.noHolds' | t"
      >
        <ng-template genericTableCell="stateName" let-row>
          <generic-badge
            [tone]="
              row['state'] === 'ACTIVE'
                ? 'gold'
                : row['state'] === 'PLACING'
                  ? 'primary'
                  : 'neutral'
            "
          >
            {{ 'privacy.retention.states.' + row['state'] | t }} {{ row['ack'] }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          @if (row['state'] !== 'RELEASED') {
            <generic-button
              size="sm"
              variant="secondary"
              [disabled]="!canWrite()"
              (click)="release(row['id'])"
            >
              {{ 'privacy.retention.release' | t }}
            </generic-button>
          }
        </ng-template>
      </generic-table>
    }

    <h3>{{ 'privacy.retention.requests' | t }}</h3>
    <p class="lead">{{ 'privacy.retention.requestsLead' | t }}</p>
    @if (requests.error()) {
      <app-error-state
        [description]="'privacy.retention.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="requests.reload()"
      />
    } @else {
      <generic-table
        [columns]="requestColumns()"
        [rows]="requestRows()"
        [pageSize]="8"
        [caption]="'privacy.retention.requests' | t"
        [emptyMessage]="'privacy.retention.noRequests' | t"
      >
        <ng-template genericTableCell="act" let-row>
          @if (row['status'] === 'PENDING') {
            <generic-button
              size="sm"
              variant="primary"
              [disabled]="!canWrite()"
              (click)="decide(row['id'], true)"
            >
              {{ 'privacy.retention.accept' | t }}
            </generic-button>
            <generic-button
              size="sm"
              variant="danger"
              [disabled]="!canWrite()"
              (click)="decide(row['id'], false)"
            >
              {{ 'privacy.retention.reject' | t }}
            </generic-button>
          } @else {
            {{ 'privacy.retention.requestStates.' + row['status'] | t }}
          }
        </ng-template>
      </generic-table>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    h3 {
      margin: var(--space-4, 1rem) 0 var(--space-2, 0.5rem);
    }
    .lead {
      margin: 0 0 var(--space-3, 0.75rem);
      color: var(--tpi-text-secondary);
    }
  `,
})
export class RetentionTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();
  protected readonly holds = this.api.holdsResource(this.scope);
  protected readonly requests = this.api.holdRequestsResource(this.scope);
  protected readonly canWrite = computed(() => this.permissions.can('manageRetentionHolds'));

  protected readonly holdColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'ref', header: this.i18n.t('privacy.retention.person'), priority: 'primary' },
      { key: 'reasonName', header: this.i18n.t('privacy.retention.reason'), priority: 'primary' },
      { key: 'stateName', header: this.i18n.t('privacy.retention.state'), priority: 'primary' },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });
  protected readonly holdRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.holds.value() ?? []).map(hold => ({
      id: hold.id,
      // A person is only ever a pseudonym here.
      ref: `#${hold.userRef.slice(-6)}`,
      reasonName: this.i18n.t(`privacy.retention.reasons.${hold.reasonCode}`),
      state: hold.state,
      stateName: '',
      ack: hold.state === 'PLACING' ? `${hold.acknowledged}/${hold.expected}` : '',
      act: '',
    }));
  });
  protected readonly requestColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      { key: 'reasonName', header: this.i18n.t('privacy.retention.reason'), priority: 'primary' },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });
  protected readonly requestRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.requests.value() ?? []).map(request => ({
      id: request.id,
      serviceName: this.i18n.t(`privacy.services.${request.service}`),
      reasonName: this.i18n.t(`privacy.retention.reasons.${request.reasonCode}`),
      status: request.status,
      act: '',
    }));
  });

  protected release(id: unknown): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t('privacy.retention.release'),
      message: this.i18n.t('privacy.retention.releaseMessage'),
      successKey: 'privacy.retention.released',
      run: confirmation => this.api.releaseHold(scope, String(id), confirmation),
      done: () => this.holds.reload(),
    });
  }

  protected decide(id: unknown, accept: boolean): void {
    const scope = this.scope();
    this.flow.ask({
      title: this.i18n.t(accept ? 'privacy.retention.accept' : 'privacy.retention.reject'),
      message: this.i18n.t('privacy.retention.decideMessage'),
      destructive: !accept,
      successKey: 'privacy.retention.decided',
      run: confirmation => this.api.decideHoldRequest(scope, String(id), accept, confirmation),
      done: () => this.requests.reload(),
    });
  }
}
