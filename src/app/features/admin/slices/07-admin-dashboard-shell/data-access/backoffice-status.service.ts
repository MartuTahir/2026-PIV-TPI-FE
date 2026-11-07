import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService, withSkipErrorToast } from '../../../../../core/http';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import { WhitelistRequestPageResponse } from '../../../data-access/admin-users.model';
import { ALERTS_ENDPOINT, Alert } from '../../14-alerts/data-access/alerts.models';
import { sourceNeedsAttention } from '../../06-ingestion-monitor/data-access/ingestion-guidance';
import {
  ALL_HISTORY_FROM,
  IngestionOverview,
  IngestionSourceOverview,
} from '../../06-ingestion-monitor/data-access/ingestion-monitor.model';
import { buildOverviewRequest } from '../../06-ingestion-monitor/data-access/ingestion-monitor.service';
import { lastLoaded, sessionScope } from './when-allowed';

/**
 * Platform health signals the Backoffice shows twice: as counters in its navigation and as the
 * blocks of the overview. It is provided by the shell, so both read one request instead of two.
 *
 * The overview reads them again every minute, so a failed reload is routine: the last data that
 * loaded fine stays on screen (and in the counters) until a later read succeeds.
 *
 * The alerts counter reads every alert of the organization, which Backoffice answers only to the
 * organization-wide view (`editGlobalConfig`): anyone else gets a 403 without a course, so for them
 * there is no counter. The sources need `backoffice.ingestion.read`: they are the ingestion overview
 * the data monitor opens on (the whole history), so the overview, the navigation counter and the
 * monitor show the same states and flag the same sources.
 *
 * Both permissions follow the capability snapshot, which arrives after the shell is built and can
 * change while it is open. So the requests exist from the start and stay idle while their
 * permission does not hold: a grant that arrives later starts them, a revoked one stops them and
 * drops what they had loaded, and a new account or organization starts over.
 */
@Injectable()
export class BackofficeStatusService {
  private readonly http = inject(HttpGenericService);
  private readonly permissions = inject(PermissionsService);
  private readonly session = sessionScope(inject(TokenStoreService));

  private readonly canReadHealth = computed(
    () => this.permissions.can('viewAlerts') && this.permissions.can('editGlobalConfig'),
  );
  private readonly canReadFreshness = computed(() =>
    this.permissions.can('followSourcesFreshness'),
  );

  /** Open alerts (`GET /backoffice/alerts?status=ACTIVE`); idle while the person may not read them. */
  readonly activeAlerts: HttpResourceRef<Alert[] | undefined> = this.http.resource<Alert[]>(() => {
    this.session();
    // A background read: the banner keeps the last known state when it fails, so no toast.
    return this.canReadHealth()
      ? withSkipErrorToast(`${ALERTS_ENDPOINT}?status=ACTIVE`)
      : undefined;
  });

  /**
   * The ingestion overview of the whole history (`GET /ingestion/overview?all=true`), the period the
   * data monitor opens on; idle while the person may not read it.
   */
  readonly freshness: HttpResourceRef<IngestionOverview | undefined> =
    this.http.resource<IngestionOverview>(() => {
      this.session();
      return this.canReadFreshness()
        ? withSkipErrorToast(buildOverviewRequest(ALL_HISTORY_FROM))
        : undefined;
    });

  private readonly canReadWhitelist = computed(() => this.permissions.can('manageWhitelist'));

  /** First page of the pending access requests, only to read their total; idle without permission. */
  readonly pendingWhitelist: HttpResourceRef<WhitelistRequestPageResponse | undefined> =
    this.http.resource<WhitelistRequestPageResponse>(() => {
      this.session();
      return this.canReadWhitelist()
        ? withSkipErrorToast(`${API.whitelistRequestsPaged}?status=PENDING&page=0&size=1`)
        : undefined;
    });

  private readonly lastPendingWhitelist = lastLoaded(
    () => this.pendingWhitelist,
    () => (this.canReadWhitelist() ? this.session() : null),
  );

  private readonly lastAlerts = lastLoaded(
    () => this.activeAlerts,
    () => (this.canReadHealth() ? this.session() : null),
  );

  private readonly lastSources = lastLoaded(
    () => this.freshness,
    () => (this.canReadFreshness() ? this.session() : null),
  );

  /** Whether the alerts loaded at least once (a later failed reload keeps them). */
  readonly hasAlerts = computed(() => this.lastAlerts() !== undefined);

  /** Whether the sources loaded at least once (a later failed reload keeps them). */
  readonly hasSources = computed(() => this.lastSources() !== undefined);

  /** Open alerts of the last read that worked; empty until the first one does. */
  readonly alerts = computed<Alert[]>(() => this.lastAlerts() ?? []);

  /** Sources of the last read that worked, as the monitor lists them; empty until one does. */
  readonly sources = computed<IngestionSourceOverview[]>(() => this.lastSources()?.sources ?? []);

  /** Sources the Backoffice ingests: a disabled one is off on purpose and is not counted. */
  readonly watchedSourceCount = computed(
    () => this.sources().filter(source => source.status !== 'DISABLED').length,
  );

  /** Number of open alerts. */
  readonly activeAlertCount = computed(() => this.alerts().length);

  /** Sources the data monitor flags: failing or disconnected (`sourceNeedsAttention`). */
  readonly sourcesNeedingAttention = computed(
    () => this.sources().filter(sourceNeedsAttention).length,
  );

  /** Number of access requests waiting for review, from the last read that worked. */
  readonly pendingWhitelistCount = computed(() => this.lastPendingWhitelist()?.totalElements ?? 0);

  /** Whether any of the requests is in flight. */
  readonly loading = computed(() => this.activeAlerts.isLoading() || this.freshness.isLoading());

  /** Whether any of the requests failed. */
  readonly failed = computed(
    () => Boolean(this.activeAlerts.error()) || Boolean(this.freshness.error()),
  );

  /** Whether a reload failed while older data stays on screen. */
  readonly refreshFailed = computed(
    () =>
      (this.hasAlerts() && Boolean(this.activeAlerts.error())) ||
      (this.canReadFreshness() && this.hasSources() && Boolean(this.freshness.error())),
  );

  /** Reloads only the alerts used by the attention queue. */
  reloadAlerts(): void {
    this.activeAlerts.reload();
  }

  /** Reloads the pending access requests counter, e.g. after one is approved or rejected. */
  reloadPendingWhitelist(): void {
    this.pendingWhitelist.reload();
  }

  /** Reloads every signal; a request still in flight ignores it, so reads never pile up. */
  reload(): void {
    this.reloadAlerts();
    this.freshness.reload();
    this.reloadPendingWhitelist();
  }
}
