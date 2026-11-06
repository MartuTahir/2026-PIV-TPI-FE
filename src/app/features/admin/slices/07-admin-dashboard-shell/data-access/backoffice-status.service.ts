import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService, withSkipErrorToast } from '../../../../../core/http';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import { WhitelistRequestPageResponse } from '../../../data-access/admin-users.model';
import { ALERTS_ENDPOINT, Alert, AlertPage } from '../../14-alerts/data-access/alerts.models';
import { SourceIngestionStats } from '../../06-ingestion-monitor/data-access/ingestion-event.model';
import { SOURCES_FRESHNESS_ENDPOINT } from '../../16-teacher-panel/data-access/teacher-panel.models';
import { hasSourceActivity } from './attention';
import { lastLoaded, sessionScope } from './when-allowed';

/** Most open alerts one request carries: the backend caps a page at 100. */
const ACTIVE_ALERTS_PAGE_SIZE = 100;

/**
 * Platform health signals the Backoffice shows twice: as counters in its navigation and as the
 * blocks of the overview. It is provided by the shell, so both read one request instead of two.
 *
 * The overview reads them again every minute, so a failed reload is routine: the last data that
 * loaded fine stays on screen (and in the counters) until a later read succeeds.
 *
 * The alerts counter reads the open alerts of the organization, which Backoffice answers only to
 * the organization-wide view (`editGlobalConfig`): anyone else gets a 403 without a course, so for
 * them there is no counter. Source freshness needs `backoffice.ingestion.read`.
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

  /**
   * Open alerts, newest first (`GET /backoffice/reports/alerts/paged?status=ACTIVE`); idle while
   * the person may not read them. The route is the paged one with the same permission as the flat
   * list it replaces, which the backend deprecated (tpi-backoffice#381).
   *
   * shortcut: one request, at most `ACTIVE_ALERTS_PAGE_SIZE` alerts. The Backoffice keeps one open
   * alert per threshold and course (`ux_alert_active_per_threshold`), so this set is bounded by the
   * thresholds and courses; past that the list shows the newest ones and `activeAlertCount` stays
   * exact because it reads the total. Walk the pages if that ever stops being enough.
   */
  readonly activeAlerts: HttpResourceRef<AlertPage<Alert> | undefined> = this.http.resource<
    AlertPage<Alert>
  >(() => {
    this.session();
    // A background read: the banner keeps the last known state when it fails, so no toast.
    return this.canReadHealth()
      ? withSkipErrorToast(
          `${ALERTS_ENDPOINT}/paged?status=ACTIVE&page=0&size=${ACTIVE_ALERTS_PAGE_SIZE}`,
        )
      : undefined;
  });

  /** Per-source ingestion counters and freshness; idle while the person may not read them. */
  readonly freshness: HttpResourceRef<SourceIngestionStats[] | undefined> = this.http.resource<
    SourceIngestionStats[]
  >(() => {
    this.session();
    return this.canReadFreshness() ? withSkipErrorToast(SOURCES_FRESHNESS_ENDPOINT) : undefined;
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

  /**
   * Open alerts of the last read that worked (the newest ones if there are too many); empty until
   * the first one does.
   */
  readonly alerts = computed<Alert[]>(() => this.lastAlerts()?.content ?? []);

  /** Sources of the last read that worked; empty until the first one does. */
  readonly sources = computed<SourceIngestionStats[]>(() => this.lastSources() ?? []);

  /** Number of open alerts: the total of the page, not how many of them came in it. */
  readonly activeAlertCount = computed(() => this.lastAlerts()?.totalElements ?? 0);

  /** Number of sources with real activity that stopped sending events for longer than their threshold. */
  readonly staleSourceCount = computed(
    () => this.sources().filter(source => source.stale && hasSourceActivity(source)).length,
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
