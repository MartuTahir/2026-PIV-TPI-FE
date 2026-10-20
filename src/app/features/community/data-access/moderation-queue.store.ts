import { Injectable, computed, inject, signal } from '@angular/core';

import { CommunityService } from './community.service';
import { CommunityStore } from './community.store';
import {
  MODERATION_PAGE_SIZE,
  type ReportItem,
  type ReportPageQuery,
  type ReportStatus,
} from './community.models';

/**
 * State of the moderation tray: the status tab, the page and the reports query. The
 * cohort, the caller's permissions and the community name come from the
 * {@link CommunityStore} that the community access guard already filled. The page
 * provides this store, so leaving the screen drops the state with it.
 */
@Injectable()
export class ModerationQueueStore {
  private readonly community = inject(CommunityService);
  private readonly communityStore = inject(CommunityStore);

  /** Cohort the community access guard resolved, or `null` while there is none. */
  readonly cohortId = this.communityStore.currentCohortId;

  /** Status tab the tray is showing. */
  readonly status = signal<ReportStatus>('PENDING');

  /** Zero-based page of the tray. */
  readonly page = signal(0);

  /** Reports per page; the tray keeps the backend default range. */
  readonly pageSize = signal(MODERATION_PAGE_SIZE);

  /** Free-text term the tray searches for; empty when the moderator is not searching. */
  readonly search = signal('');

  private readonly pageQuery = this.community.reportPage(() => this.trayQuery());

  /** Display data of the cohort community: its name and whether it is archived. */
  readonly cohortCommunity = this.communityStore.community;

  /** Caller view of the cohort: role, read-only flag and permission matrix. */
  readonly me = this.communityStore.me;

  /** Whether the caller may list and resolve reports of this cohort. */
  readonly canManageReports = computed(() => this.me()?.permissions.canManageReports === true);

  /** Whether the community is archived and accepts no writes. */
  readonly isReadOnly = this.communityStore.isReadOnly;

  /** Whether the guard is still resolving the caller's view of the cohort. */
  readonly permissionsLoading = this.communityStore.isLoading;

  /** Translation key of the failed cohort load, or `null` while it is fine. */
  readonly permissionsError = this.communityStore.error;

  /** Reports of the current page, newest first. */
  readonly reports = computed<readonly ReportItem[]>(() => this.pageQuery.value()?.items ?? []);

  /** Reports of the cohort in the current status. */
  readonly total = computed(() => this.pageQuery.value()?.total ?? 0);

  /** Whether the current page is still loading. */
  readonly isLoading = this.pageQuery.isLoading;

  /** Failure of the page query, or `undefined` while it is fine. */
  readonly pageError = this.pageQuery.error;

  /**
   * Switches the tab and returns to the first page: the tray never keeps an offset that
   * a different status may not have.
   *
   * @param status Status the tray should list.
   */
  selectStatus(status: ReportStatus): void {
    if (this.status() === status) return;
    this.status.set(status);
    this.page.set(0);
  }

  /**
   * Searches the tray and returns to the first page: an offset of the previous results
   * would point at a different report.
   *
   * @param term Term to search for. The page sends it empty until it reaches three
   *     characters, or the term confirmed with Enter whatever its length.
   */
  setSearch(term: string): void {
    const next = term.trim();
    if (this.search() === next) return;
    this.search.set(next);
    this.page.set(0);
  }

  /**
   * Moves to another page of the current status.
   *
   * @param page Zero-based page index.
   */
  selectPage(page: number): void {
    this.page.set(Math.max(0, page));
  }

  /**
   * Changes how many reports the tray asks for and goes back to the first page: an
   * offset of the old page size would point at a different report.
   *
   * @param pageSize Reports per page.
   */
  selectPageSize(pageSize: number): void {
    this.pageSize.set(pageSize);
    this.page.set(0);
  }

  /** Re-reads the tray: the moderator list and the reports. */
  reload(): void {
    this.pageQuery.reload();
  }

  /** Query of the tray, or `undefined` while the caller may not read it. */
  private trayQuery(): ReportPageQuery | undefined {
    const cohortId = this.cohortId();
    if (!cohortId || !this.canManageReports()) return undefined;
    const search = this.search();
    return {
      cohortId,
      status: this.status(),
      page: this.page(),
      size: this.pageSize(),
      ...(search ? { search } : {}),
    };
  }
}
