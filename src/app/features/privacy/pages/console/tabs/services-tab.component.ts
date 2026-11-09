import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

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
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';

/**
 * Services the orchestrator waits for before closing a request. A service that is not integrated yet
 * is told to the person as "pending integration"; this is infrastructure, so only the platform edits it.
 */
@Component({
  selector: 'app-privacy-services-tab',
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
    <p class="lead">{{ 'privacy.services.lead' | t }}</p>
    @if (services.error()) {
      <app-error-state
        [description]="'privacy.services.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="services.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="8"
        [caption]="'privacy.services.title' | t"
        [emptyMessage]="'privacy.services.empty' | t"
      >
        <ng-template genericTableCell="integratedName" let-row>
          <generic-badge [tone]="row['integrated'] ? 'success' : 'neutral'">
            {{
              (row['integrated'] ? 'privacy.services.integrated' : 'privacy.services.pending') | t
            }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          <generic-button
            size="sm"
            variant="secondary"
            [disabled]="!canWrite() || !row['integrated']"
            (click)="toggle(row['service'], !row['enabled'])"
          >
            {{ (row['enabled'] ? 'privacy.services.disable' : 'privacy.services.enable') | t }}
          </generic-button>
        </ng-template>
      </generic-table>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styles: `
    .lead {
      margin: 0 0 var(--space-4, 1rem);
      color: var(--tpi-text-secondary);
    }
  `,
})
export class ServicesTabComponent {
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  protected readonly services = this.api.servicesResource();
  protected readonly canWrite = computed(() =>
    this.permissions.can('managePlatformPrivacyServices'),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      {
        key: 'integratedName',
        header: this.i18n.t('privacy.services.integration'),
        priority: 'primary',
      },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });
  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.services.value() ?? []).map(service => ({
      id: service.service,
      service: service.service,
      serviceName: this.i18n.t(`privacy.services.${service.service}`),
      integrated: service.integrated,
      enabled: service.enabled,
      integratedName: '',
      act: '',
    }));
  });

  protected toggle(service: unknown, enabled: boolean): void {
    this.flow.ask({
      title: this.i18n.t(enabled ? 'privacy.services.enable' : 'privacy.services.disable'),
      message: this.i18n.t('privacy.services.toggleMessage'),
      successKey: 'privacy.services.saved',
      run: confirmation => this.api.setService(String(service), enabled, confirmation),
      done: () => this.services.reload(),
    });
  }
}
