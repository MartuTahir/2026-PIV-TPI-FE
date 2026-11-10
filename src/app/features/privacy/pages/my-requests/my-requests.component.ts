import { tap } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDataList,
  GenericDrawer,
  GenericTable,
  GenericTableCell,
  GenericTitle,
  type GenericDataItem,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { ExportService } from '../../../../core/services/export.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { createConfirmFlow } from '../../data-access/confirm-flow';
import { MyPrivacyStore } from '../../data-access/my-privacy.store';
import { statusTone } from '../../data-access/status-tone';
import { PrivacyApi } from '../../data-access/privacy.api';
import type { DataRequest } from '../../data-access/privacy.models';
import { ConfirmFlowDialogComponent } from '../../ui/confirm-flow-dialog/confirm-flow-dialog.component';
import { DeadlineSemaphoreComponent } from '../../ui/deadline-semaphore/deadline-semaphore.component';
import { RequestTimelineComponent } from '../../ui/request-timeline/request-timeline.component';
import { PrivacyPager } from '../../data-access/privacy-pager';

/** Statuses from which the person may still withdraw: after the execution starts there is no way back. */
const WITHDRAWABLE = ['RECEIVED', 'IDENTITY_VERIFIED', 'IN_REVIEW', 'APPROVED'];

/**
 * "My requests": about eight rows, a drawer with the timeline, withdrawing (only the person can) and
 * downloading the answer of an access request. Failures of the list are told here, quietly.
 */
@Component({
  selector: 'app-my-requests',
  standalone: true,
  imports: [
    ConfirmFlowDialogComponent,
    DeadlineSemaphoreComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDrawer,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    OverlayFocusDirective,
    RequestTimelineComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-requests.component.html',
  styleUrl: './my-requests.component.css',
})
export class MyRequestsComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly statusTone = statusTone;
  protected readonly store = inject(MyPrivacyStore);
  private readonly api = inject(PrivacyApi);
  private readonly i18n = inject(I18nPort);
  private readonly exporter = inject(ExportService);
  protected readonly flow = createConfirmFlow();

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'number', header: this.i18n.t('privacy.requests.number'), priority: 'primary' },
      { key: 'typeName', header: this.i18n.t('privacy.requests.type'), priority: 'primary' },
      { key: 'status', header: this.i18n.t('privacy.requests.status'), priority: 'primary' },
      { key: 'deadline', header: this.i18n.t('privacy.requests.deadline') },
    ];
  });

  protected readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'details', label: this.i18n.t('privacy.requests.details'), icon: 'eye' }];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.store.rows().map(request => ({
      id: request.id,
      number: request.number,
      typeName: this.i18n.t(`privacy.types.${request.type}.title`),
      status: request.status,
      dueAt: request.dueAt ?? null,
      warningAt: request.warningAt ?? null,
      overdue: request.overdue ?? false,
      deadline: '',
    }));
  });

  protected readonly selected = this.store.selected;
  protected readonly drawerOpen = computed(() => this.selected() !== undefined);
  protected readonly canWithdraw = computed(() => {
    const request = this.selected();
    return request !== undefined && WITHDRAWABLE.includes(request.status);
  });
  protected readonly canDownload = computed(() => {
    const request = this.selected();
    return (
      request?.type === 'ACCESS' &&
      request.responseChannel !== 'OFFICIAL_CHANNEL' &&
      ['CONFIRMED_BY_ALL', 'INFORMED'].includes(request.status)
    );
  });

  protected readonly details = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const request = this.selected();
    if (!request) return [];
    return [
      { label: this.i18n.t('privacy.requests.number'), value: request.number },
      {
        label: this.i18n.t('privacy.requests.type'),
        value: this.i18n.t(`privacy.types.${request.type}.title`),
      },
      {
        label: this.i18n.t('privacy.requests.status'),
        value: this.i18n.t(`privacy.status.${request.status}`),
      },
      {
        label: this.i18n.t('privacy.requests.channel'),
        value: request.responseChannel
          ? this.i18n.t(`privacy.channels.${request.responseChannel}`)
          : null,
      },
      {
        label: this.i18n.t('privacy.requests.answer'),
        value:
          request.decisionNorm ??
          (request.decision ? this.i18n.t(`privacy.decisions.${request.decision}`) : null),
        wide: true,
      },
    ];
  });

  protected readonly listError = computed(() => this.store.requests.error() !== undefined);

  protected open(event: { row: GenericTableRow; action: GenericTableAction }): void {
    this.store.select(String(event.row['id']));
  }

  protected close(): void {
    this.store.select(null);
  }

  protected withdraw(request: DataRequest): void {
    this.flow.ask({
      title: this.i18n.t('privacy.requests.withdrawTitle'),
      message: this.i18n.t('privacy.requests.withdrawMessage', { number: request.number }),
      destructive: true,
      confirmLabelKey: 'privacy.requests.withdraw',
      successKey: 'privacy.requests.withdrawn',
      run: confirmation => this.api.cancel(request.id, confirmation),
      done: () => {
        this.store.refreshRequests();
        this.store.select(null);
      },
    });
  }

  protected download(request: DataRequest): void {
    this.flow.ask({
      title: this.i18n.t('privacy.requests.downloadTitle'),
      message: this.i18n.t('privacy.requests.downloadMessage'),
      confirmLabelKey: 'privacy.requests.download',
      // The file lives 7 days and only for its owner: after that, or for anyone else, it is a 404.
      errorText: error =>
        httpStatusOf(error) === 404 ? this.i18n.t('privacy.requests.downloadExpired') : null,
      run: confirmation =>
        this.api
          .exportAccess(request.id, confirmation)
          .pipe(tap(blob => this.exporter.saveBlob(blob, `${request.number}.zip`))),
    });
  }
}
