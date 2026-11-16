import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericSelect,
  GenericTable,
  GenericTableCell,
  GenericTextarea,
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
import type { PrivacyScope } from '../../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import { PRIVACY_HELP_TOPICS } from '../../../help-topics';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { PersonPickerComponent } from '../../../ui/person-picker/person-picker.component';
import { safeValue } from '../../../data-access/safe-value';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REASONS = ['GRADE_REVIEW', 'DISCIPLINARY', 'CLAIM', 'COURT_ORDER'] as const;

/**
 * Retention holds and the hold requests of other services. A hold is ACTIVE only when every
 * expected service acknowledged it: until then it shows "being placed" with how many answered, and
 * no erasure goes out. Placing, releasing and answering a request ask the double confirmation.
 */
@Component({
  selector: 'app-privacy-retention-tab',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
    GenericTitle,
    HelpHintComponent,
    PersonPickerComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="title-row">
      <generic-title [level]="3">{{ 'privacy.retention.newTitle' | t }}</generic-title>
      <app-help-hint [topic]="help.retention" />
    </div>
    <p class="lead">{{ 'privacy.retention.newLead' | t }}</p>

    <div class="place">
      <app-person-picker
        [scope]="scope()"
        [label]="'privacy.retention.personId' | t"
        [hint]="'privacy.retention.personIdHint' | t"
        [error]="showErrors() && !personValid() ? ('privacy.retention.personInvalid' | t) : ''"
        [(value)]="userId"
      />
      <generic-select
        [label]="'privacy.retention.reason' | t"
        [placeholder]="'privacy.choose' | t"
        [options]="reasonOptions()"
        [value]="reasonCode()"
        [error]="showErrors() && !reasonCode() ? ('privacy.retention.reasonRequired' | t) : ''"
        (valueChange)="reasonCode.set($event)"
      />
      <generic-textarea
        [label]="'privacy.retention.justification' | t"
        [rows]="2"
        [maxLength]="2000"
        [hint]="'privacy.retention.justificationHint' | t"
        [value]="justification()"
        (valueChange)="justification.set($event)"
      />
      <generic-button variant="primary" [disabled]="!canWrite()" (click)="place()">
        {{ 'privacy.retention.place' | t }}
      </generic-button>
    </div>

    <generic-title [level]="3">{{ 'privacy.retention.holds' | t }}</generic-title>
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
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.retention.holds' | t"
        [emptyMessage]="'privacy.retention.noHolds' | t"
      >
        <ng-template genericTableCell="stateName" let-row>
          <generic-badge
            [tone]="
              row['status'] === 'ACTIVE'
                ? 'gold'
                : row['status'] === 'PLACING'
                  ? 'primary'
                  : 'neutral'
            "
          >
            {{ 'privacy.retention.states.' + row['status'] | t }}
            {{ row['answers'] }}
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="act" let-row>
          @if (row['status'] !== 'RELEASED') {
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

    <generic-title [level]="3">{{ 'privacy.retention.requests' | t }}</generic-title>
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
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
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
  styleUrl: './retention-tab.component.css',
})
export class RetentionTabComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly help = PRIVACY_HELP_TOPICS;
  private readonly api = inject(PrivacyConsoleApi);
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  protected readonly flow = createConfirmFlow();

  readonly scope = input.required<PrivacyScope>();
  protected readonly holds = this.api.holdsResource(this.scope);
  protected readonly requests = this.api.holdRequestsResource(this.scope);
  protected readonly canWrite = computed(() =>
    this.permissions.can(
      this.scope() === 'platform' ? 'writePlatformRetention' : 'manageRetentionHolds',
    ),
  );

  protected readonly userId = signal('');
  protected readonly reasonCode = signal('');
  protected readonly justification = signal('');
  protected readonly showErrors = signal(false);
  protected readonly personValid = computed(() => UUID.test(this.userId()));

  protected readonly reasonOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return REASONS.map(value => ({
      value,
      label: this.i18n.t(`privacy.retention.reasons.${value}`),
    }));
  });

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
    return (safeValue(this.holds) ?? []).map(hold => ({
      id: hold.id,
      // A person is only ever a pseudonym here.
      ref: `#${hold.userId.slice(-6)}`,
      reasonName: this.reasonName(hold.reasonCode),
      status: hold.status,
      stateName: '',
      // While some services have not answered, say how many did.
      answers:
        hold.status === 'PLACING'
          ? `${hold.acknowledged.length}/${hold.expectedServices.length}`
          : '',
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
    return (safeValue(this.requests) ?? []).map(request => ({
      id: request.id,
      serviceName: this.i18n.t(`privacy.services.${request.service}`),
      reasonName: this.reasonName(request.reasonCode),
      status: request.status,
      act: '',
    }));
  });

  /** A reason code the dictionary does not know is shown as it is, never as a missing key. */
  private reasonName(code: string): string {
    const key = `privacy.retention.reasons.${code}`;
    const text = this.i18n.t(key);
    return text === key ? code : text;
  }

  protected place(): void {
    this.showErrors.set(true);
    if (!this.personValid() || !this.reasonCode()) return;
    const scope = this.scope();
    const body = {
      userId: this.userId(),
      reasonCode: this.reasonCode(),
      justification: this.justification().trim() || undefined,
    };
    this.flow.ask({
      title: this.i18n.t('privacy.retention.place'),
      message: this.i18n.t('privacy.retention.placeMessage'),
      successKey: 'privacy.retention.placed',
      run: confirmation => this.api.placeHold(scope, body, confirmation),
      done: () => {
        this.userId.set('');
        this.reasonCode.set('');
        this.justification.set('');
        this.showErrors.set(false);
        this.holds.reload();
      },
    });
  }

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
