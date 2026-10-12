import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';

import { PermissionsService } from '../../../../../core/services/permissions.service';

import { Alert, AlertStatus } from '../../14-alerts/data-access/alerts.models';
import { AlertsService } from '../../14-alerts/data-access/alerts.service';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../06-ingestion-monitor/data-access/ingestion-monitor.service';

/**
 * Platform health signals the Backoffice shows twice: as counters in its navigation and as the
 * blocks of the overview. It is provided by the shell, so both read one request instead of two.
 *
 * The signals come from ADMIN-only endpoints; for any other role no request is created.
 */
@Injectable()
export class BackofficeStatusService {
  private readonly canReadHealth = inject(PermissionsService).can('editGlobalConfig');

  /** Alerts that are still open (`GET /backoffice/alerts?status=ACTIVE`). */
  readonly activeAlerts: HttpResourceRef<Alert[] | undefined> | undefined = this.canReadHealth
    ? inject(AlertsService).alertsResource(signal<AlertStatus | null>('ACTIVE'))
    : undefined;

  /** Per-source ingestion counters and freshness. */
  readonly freshness: HttpResourceRef<SourceIngestionStats[] | undefined> | undefined = this
    .canReadHealth
    ? inject(IngestionMonitorService).freshnessResource()
    : undefined;

  /** Open alerts, empty while loading or when the request failed. */
  readonly alerts = computed<Alert[]>(() =>
    this.activeAlerts?.hasValue() ? (this.activeAlerts.value() ?? []) : [],
  );

  /** Sources, empty while loading or when the request failed. */
  readonly sources = computed<SourceIngestionStats[]>(() =>
    this.freshness?.hasValue() ? (this.freshness.value() ?? []) : [],
  );

  /** Number of open alerts. */
  readonly activeAlertCount = computed(() => this.alerts().length);

  /** Number of sources that stopped sending events for longer than their threshold. */
  readonly staleSourceCount = computed(() => this.sources().filter(source => source.stale).length);

  /** Whether any of the requests is in flight. */
  readonly loading = computed(
    () => (this.activeAlerts?.isLoading() ?? false) || (this.freshness?.isLoading() ?? false),
  );

  /** Whether any of the requests failed. */
  readonly failed = computed(
    () => Boolean(this.activeAlerts?.error()) || Boolean(this.freshness?.error()),
  );

  /** Reloads every signal. */
  reload(): void {
    this.activeAlerts?.reload();
    this.freshness?.reload();
  }
}
