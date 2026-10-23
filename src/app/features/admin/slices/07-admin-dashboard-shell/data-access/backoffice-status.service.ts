import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';

import { PermissionsService } from '../../../../../core/services/permissions.service';

import { Alert, AlertStatus } from '../../14-alerts/data-access/alerts.models';
import { AlertsService } from '../../14-alerts/data-access/alerts.service';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';
import { IngestionMonitorService } from '../../06-ingestion-monitor/data-access/ingestion-monitor.service';

/**
 * Platform health signals the Backoffice shows twice: as counters in its navigation and as the
 * blocks of the overview. It is provided by the shell, so both read one request instead of two.
 *
 * The overview reads them again every minute, so a failed reload is routine: the last data that
 * loaded fine stays on screen (and in the counters) until a later read succeeds.
 *
 * The alerts counter reads every alert of the organization, which Backoffice answers only to the
 * organization-wide view (`editGlobalConfig`): anyone else gets a 403 without a course, so for them
 * there is no counter. Source freshness is available only without organization context. Requests
 * that the current context cannot use are not created.
 */
@Injectable()
export class BackofficeStatusService {
  private readonly permissions = inject(PermissionsService);
  private readonly canReadHealth =
    this.permissions.can('viewAlerts') && this.permissions.can('editGlobalConfig');
  private readonly canReadFreshness = this.permissions.can('followSourcesFreshness');

  /** Alerts that are still open (`GET /backoffice/alerts?status=ACTIVE`). */
  readonly activeAlerts: HttpResourceRef<Alert[] | undefined> | undefined = this.canReadHealth
    ? inject(AlertsService).alertsResource(signal<AlertStatus | null>('ACTIVE'))
    : undefined;

  /** Per-source ingestion counters and freshness. */
  readonly freshness: HttpResourceRef<SourceIngestionStats[] | undefined> | undefined = this
    .canReadFreshness
    ? inject(IngestionMonitorService).freshnessResource()
    : undefined;

  // Resource.value() throws while the resource is in error: read it only through hasValue().
  private readonly lastAlerts = linkedSignal<Alert[] | undefined, Alert[] | undefined>({
    source: () => (this.activeAlerts?.hasValue() ? this.activeAlerts.value() : undefined),
    computation: (current, previous) => current ?? previous?.value,
  });

  private readonly lastSources = linkedSignal<
    SourceIngestionStats[] | undefined,
    SourceIngestionStats[] | undefined
  >({
    source: () => (this.freshness?.hasValue() ? this.freshness.value() : undefined),
    computation: (current, previous) => current ?? previous?.value,
  });

  /** Whether the alerts loaded at least once (a later failed reload keeps them). */
  readonly hasAlerts = computed(() => this.lastAlerts() !== undefined);

  /** Whether the sources loaded at least once (a later failed reload keeps them). */
  readonly hasSources = computed(() => this.lastSources() !== undefined);

  /** Open alerts of the last read that worked; empty until the first one does. */
  readonly alerts = computed<Alert[]>(() => this.lastAlerts() ?? []);

  /** Sources of the last read that worked; empty until the first one does. */
  readonly sources = computed<SourceIngestionStats[]>(() => this.lastSources() ?? []);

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

  /** Whether a reload failed while older data stays on screen. */
  readonly refreshFailed = computed(
    () =>
      (this.hasAlerts() && Boolean(this.activeAlerts?.error())) ||
      (this.canReadFreshness && this.hasSources() && Boolean(this.freshness?.error())),
  );

  /** Reloads only the alerts used by the attention queue. */
  reloadAlerts(): void {
    this.activeAlerts?.reload();
  }

  /** Reloads every signal; a request still in flight ignores it, so reads never pile up. */
  reload(): void {
    this.reloadAlerts();
    this.freshness?.reload();
  }
}
