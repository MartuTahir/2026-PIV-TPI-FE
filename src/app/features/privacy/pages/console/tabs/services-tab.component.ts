import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericInput,
  GenericSelect,
  GenericTable,
  GenericTableCell,
  GenericTitle,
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
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { safeValue } from '../../../data-access/safe-value';

/** The orchestrator itself is always expected: it cannot be disabled. */
const ALWAYS_ON = 'users';
const MIN_HOURS = 1;
const MAX_HOURS = 720;

/**
 * Services the orchestrator waits for before closing a request. A service pending integration is told
 * to the person as "pending"; this is infrastructure, so only the platform edits it. Each service can
 * be enabled or disabled (never `users`) and given a response timeout of 1 to 720 hours.
 */
@Component({
  selector: 'app-privacy-services-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericInput,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (services.error()) {
      <app-error-state
        [description]="'privacy.servicesTab.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="services.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="8"
        [pageSizeOptions]="[]"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.servicesTab.title' | t"
        [emptyMessage]="'privacy.servicesTab.empty' | t"
      >
        <ng-template genericTableCell="stateName" let-row>
          <generic-badge
            [tone]="
              row['status'] === 'ENABLED'
                ? 'success'
                : row['status'] === 'PENDING_INTEGRATION'
                  ? 'gold'
                  : 'neutral'
            "
          >
            {{ row['statusText'] }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          @if (!row['locked']) {
            <generic-button
              size="sm"
              variant="secondary"
              [disabled]="!canWrite()"
              (click)="toggle(row['service'], row['status'])"
            >
              {{
                (row['status'] === 'ENABLED'
                  ? 'privacy.servicesTab.disable'
                  : 'privacy.servicesTab.enable'
                ) | t
              }}
            </generic-button>
          }
        </ng-template>
      </generic-table>

      <generic-title [level]="3">{{ 'privacy.servicesTab.timeoutTitle' | t }}</generic-title>
      <div class="timeout">
        <generic-select
          [label]="'privacy.execution.service' | t"
          [placeholder]="'privacy.choose' | t"
          [options]="serviceOptions()"
          [value]="selected()"
          (valueChange)="selected.set($event)"
        />
        <generic-input
          type="number"
          [label]="'privacy.servicesTab.hours' | t"
          [hint]="'privacy.servicesTab.hoursHint' | t: { min: minHours, max: maxHours }"
          [error]="
            hoursValid() || hours() === ''
              ? ''
              : ('privacy.servicesTab.hoursInvalid' | t: { min: minHours, max: maxHours })
          "
          [value]="hours()"
          (valueChange)="hours.set($event)"
        />
        @if (canWrite() && (!selected() || !hoursValid())) {
          <p class="reason">{{ 'privacy.reasons.service' | t }}</p>
        }
        <generic-button
          variant="primary"
          [disabled]="!canWrite() || !selected() || !hoursValid()"
          (click)="saveTimeout()"
        >
          {{ 'privacy.servicesTab.saveTimeout' | t }}
        </generic-button>
      </div>
    }
    <app-confirm-flow-dialog [flow]="flow" />
  `,
  styleUrl: './services-tab.component.css',
})
export class ServicesTabComponent {
  protected readonly pager = inject(PrivacyPager);
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();
  protected readonly minHours = MIN_HOURS;
  protected readonly maxHours = MAX_HOURS;

  protected readonly services = this.api.servicesResource();
  protected readonly canWrite = computed(() =>
    this.permissions.can('managePlatformPrivacyServices'),
  );

  protected readonly selected = signal('');
  protected readonly hours = signal('');
  protected readonly hoursValid = computed(() => {
    const value = Number(this.hours());
    return Number.isInteger(value) && value >= MIN_HOURS && value <= MAX_HOURS;
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'serviceName', header: this.i18n.t('privacy.execution.service'), priority: 'primary' },
      { key: 'stateName', header: this.i18n.t('privacy.servicesTab.status'), priority: 'primary' },
      { key: 'flows', header: this.i18n.t('privacy.servicesTab.flows') },
      { key: 'timeout', header: this.i18n.t('privacy.servicesTab.timeout') },
      { key: 'act', header: this.i18n.t('privacy.execution.actions') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (safeValue(this.services) ?? []).map(service => {
      const key = `privacy.servicesTab.states.${service.status}`;
      const text = this.i18n.t(key);
      return {
        id: service.service,
        service: service.service,
        serviceName: this.i18n.t(`privacy.services.${service.service}`),
        status: service.status,
        statusText: text === key ? service.status : text,
        stateName: '',
        flows: service.flows.length,
        timeout:
          service.responseTimeoutHours == null
            ? ''
            : this.i18n.t(
                service.responseTimeoutHours === 1
                  ? 'privacy.servicesTab.hourOne'
                  : 'privacy.servicesTab.hoursValue',
                { hours: service.responseTimeoutHours },
              ),
        locked: service.service === ALWAYS_ON,
        act: '',
      };
    });
  });

  protected readonly serviceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return (safeValue(this.services) ?? []).map(service => ({
      value: service.service,
      label: this.i18n.t(`privacy.services.${service.service}`),
    }));
  });

  protected toggle(service: unknown, status: unknown): void {
    const enable = status !== 'ENABLED';
    this.flow.ask({
      title: this.i18n.t(enable ? 'privacy.servicesTab.enable' : 'privacy.servicesTab.disable'),
      message: this.i18n.t('privacy.servicesTab.toggleMessage'),
      successKey: 'privacy.servicesTab.saved',
      run: confirmation =>
        this.api.setService(
          String(service),
          { status: enable ? 'ENABLED' : 'DISABLED' },
          confirmation,
        ),
      done: () => this.services.reload(),
    });
  }

  protected saveTimeout(): void {
    const service = this.selected();
    const current = (safeValue(this.services) ?? []).find(item => item.service === service);
    if (!service || !current) return;
    this.flow.ask({
      title: this.i18n.t('privacy.servicesTab.saveTimeout'),
      message: this.i18n.t('privacy.servicesTab.timeoutMessage'),
      successKey: 'privacy.servicesTab.saved',
      run: confirmation =>
        this.api.setService(
          service,
          { status: current.status, responseTimeoutHours: Number(this.hours()) },
          confirmation,
        ),
      done: () => {
        this.hours.set('');
        this.services.reload();
      },
    });
  }
}
