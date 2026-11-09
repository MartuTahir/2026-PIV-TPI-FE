import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSelect,
  GenericTable,
  GenericTableCell,
  type GenericSelectOption,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { createConfirmFlow } from '../../../data-access/confirm-flow';
import { PrivacyConsoleApi } from '../../../data-access/privacy-console.api';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

/**
 * Backup restores: after a restore the erasures already done are applied again, so nobody comes back
 * from a backup. Starting one is irreversible class: the service name must be typed.
 * TODO(PR 3): mocked.
 */
@Component({
  selector: 'app-privacy-restores-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-callout tone="warning">{{ 'privacy.restores.lead' | t }}</generic-callout>
    <div class="bar">
      <generic-select
        [label]="'privacy.execution.service' | t"
        [options]="serviceOptions()"
        [value]="service()"
        (valueChange)="service.set($event)"
      />
      <generic-button variant="danger" [disabled]="!canWrite() || !service()" (click)="start()">
        {{ 'privacy.restores.start' | t }}
      </generic-button>
    </div>
    @if (restores.error()) {
      <app-error-state
        [description]="'privacy.restores.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="restores.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="8"
        [caption]="'privacy.restores.title' | t"
        [emptyMessage]="'privacy.restores.empty' | t"
      >
        <ng-template genericTableCell="stateName" let-row>
          <generic-badge
            [tone]="
              row['status'] === 'FAILED'
                ? 'danger'
                : row['status'] === 'COMPLETED'
                  ? 'success'
                  : 'primary'
            "
          >
            {{ 'privacy.restores.states.' + row['status'] | t }}
          </generic-badge>
        </ng-template>
      </generic-table>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3, 0.75rem);
      align-items: end;
      margin-block: var(--space-4, 1rem);
    }
  `,
})
export class RestoresTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  protected readonly restores = this.api.restoresResource();
  private readonly services = this.api.servicesResource();
  protected readonly service = signal('');
  protected readonly canWrite = computed(() =>
    this.permissions.can('executePlatformPrivacyRestores'),
  );

  protected readonly serviceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (this.services.value() ?? [])
      .filter(service => service.integrated)
      .map(service => ({
        value: service.service,
        label: this.i18n.t(`privacy.services.${service.service}`),
      }));
  });
  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      { key: 'stateName', header: this.i18n.t('privacy.requests.status'), priority: 'primary' },
      { key: 'when', header: this.i18n.t('privacy.restores.started') },
    ];
  });
  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.restores.value() ?? []).map(run => ({
      id: run.id,
      serviceName: this.i18n.t(`privacy.services.${run.service}`),
      status: run.status,
      stateName: '',
      when: new Date(run.startedAt).toLocaleString(this.i18n.locale()),
    }));
  });

  protected start(): void {
    const service = this.service();
    this.flow.ask({
      title: this.i18n.t('privacy.restores.start'),
      message: this.i18n.t('privacy.restores.confirmMessage'),
      scopeToType: service,
      destructive: true,
      successKey: 'privacy.restores.started_ok',
      run: confirmation => this.api.startRestore(service, confirmation),
      done: () => this.restores.reload(),
    });
  }
}
