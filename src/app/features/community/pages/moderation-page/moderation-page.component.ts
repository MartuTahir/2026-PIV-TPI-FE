import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { Observable } from 'rxjs';

import {
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericSubtitle,
  GenericTabs,
  GenericTitle,
  type GenericTabItem,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import type { ReportItem, ReportStatus } from '../../data-access/community.models';
import { describeCommunityFailure } from '../../data-access/community.errors';
import { CommunityService } from '../../data-access/community.service';
import type { ModerationDecision } from '../../data-access/community.view';
import { ModerationQueueStore } from '../../data-access/moderation-queue.store';
import { ModerationDecisionModalComponent } from '../../ui/moderation-decision-modal/moderation-decision-modal.component';
import { ModerationAuditTableComponent } from '../../ui/moderation-audit-table/moderation-audit-table.component';
import {
  ModerationTableComponent,
  type ModerationRowEvent,
} from '../../ui/moderation-table/moderation-table.component';
import { ModerationAuditStore } from '../../data-access/moderation-audit.store';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';

/**
 * Moderation tray of a cohort community: the pending, resolved and dismissed reports of
 * its questions, answers and comments, and the decisions a moderator runs on them.
 *
 * The permission lives in the page rather than in a route guard: a reader without
 * `canManageReports` reaches the screen and is told there, instead of being redirected
 * to a route that never says why.
 *
 * One list convention is deliberately dropped, and the reviewer should know why: the tray
 * has no cards/list toggle (a report is a decision with a state and three actions, not a
 * browsable card). Its search runs from the second character, once the moderator stops
 * typing for a moment (debounce), and travels to the backend as
 * `search`, next to `status`, `page` and `size`; pressing Enter searches with the term as
 * it stands, however short; there is still no reason filter.
 */
@Component({
  selector: 'app-community-moderation-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnnouncePaginationDirective,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    GenericSubtitle,
    GenericTabs,
    GenericTitle,
    ModerationAuditTableComponent,
    ModerationDecisionModalComponent,
    ModerationTableComponent,
    RouterLink,
    TPipe,
  ],
  providers: [ModerationQueueStore, ModerationAuditStore],
  template: `
    <section class="moderation" [attr.aria-label]="'community.moderation.title' | t">
      <header class="moderation-head">
        <div class="moderation-title">
          <generic-title [level]="1">{{ 'community.moderation.title' | t }}</generic-title>
          @if (subtitle()) {
            <generic-subtitle>{{ subtitle() }}</generic-subtitle>
          }
        </div>
        @if (canAssignModerators()) {
          <a genericButton variant="primary" size="sm" [routerLink]="moderatorsLink()">
            {{ 'community.moderators.page.entryLink' | t }}
          </a>
        }
      </header>

      @if (loading()) {
        <div
          class="moderation-loading"
          role="status"
          [attr.aria-label]="'community.moderation.loading' | t"
        >
          <generic-skeleton [lines]="6" />
        </div>
      } @else if (permissionsFailed()) {
        <generic-callout
          tone="danger"
          [title]="'community.moderation.permissionsError.title' | t"
          [live]="true"
        >
          <p class="load-error">{{ 'community.moderation.permissionsError.description' | t }}</p>
          <button genericButton type="button" variant="secondary" (click)="retryPermissions()">
            {{ 'community.moderation.permissionsError.retry' | t }}
          </button>
        </generic-callout>
      } @else if (denied()) {
        <generic-callout
          tone="danger"
          [title]="'community.moderation.denied.title' | t"
          [live]="true"
        >
          {{ 'community.moderation.denied.description' | t }}
        </generic-callout>
      } @else {
        @if (store.isReadOnly()) {
          <generic-callout tone="warning" [title]="'community.errors.readOnly' | t" [live]="true">
            {{ 'community.moderation.readOnlyDescription' | t }}
          </generic-callout>
        }

        @if (loadErrorMessage()) {
          <generic-callout
            tone="danger"
            [title]="'community.moderation.load.title' | t"
            [live]="true"
          >
            <p class="load-error">{{ loadErrorMessage() }}</p>
            <button genericButton type="button" variant="secondary" (click)="reload()">
              {{ 'community.moderation.load.retry' | t }}
            </button>
          </generic-callout>
        }

        <generic-tabs
          #moderationTabs
          idPrefix="community-moderation"
          [tabs]="tabs()"
          [activeId]="activeTab()"
          (tabChange)="selectTab($event)"
        />

        @if (activeTab() === 'AUDIT') {
          <div
            class="moderation-panel"
            role="tabpanel"
            [id]="moderationTabs.panelId('AUDIT')"
            [attr.aria-labelledby]="moderationTabs.tabId('AUDIT')"
          >
            <app-community-moderation-audit-table
              [items]="auditStore.items()"
              [loading]="auditStore.isLoading()"
              [total]="auditStore.total()"
              [page]="auditStore.page()"
              [pageSize]="auditStore.pageSize()"
              [actionFilter]="auditStore.action()"
              [moderatorFilter]="auditStore.moderatorUserId()"
              [cohortId]="cohortId()"
              (pageChange)="auditStore.selectPage($event)"
              (actionFilterChange)="auditStore.filterByAction($event)"
              (moderatorFilterChange)="auditStore.filterByModerator($event)"
              (resetFilters)="auditStore.resetFilters()"
            />
          </div>
        } @else {
          <div class="moderation-toolbar">
            <generic-search-field
              class="moderation-search"
              [value]="searchInput()"
              [label]="'community.moderation.search.label' | t"
              [placeholder]="'community.moderation.search.placeholder' | t"
              [clearLabel]="'community.moderation.search.clear' | t"
              (valueChange)="onSearchChange($event)"
              (keydown.enter)="onSearchSubmit(searchInput())"
            />
            <!-- Only for screen readers: the search state is announced, never shown under the field. -->
            <p class="moderation-search-feedback tpi-sr-only" role="status">
              {{ searchFeedback() }}
            </p>
          </div>

          <div
            class="moderation-panel"
            role="tabpanel"
            [id]="moderationTabs.panelId(store.status())"
            [attr.aria-labelledby]="moderationTabs.tabId(store.status())"
          >
            @if (filteredOut()) {
              <generic-empty-state
                [title]="'community.moderation.search.noResultsTitle' | t"
                [description]="noResultsDescription()"
              >
                <button
                  action
                  genericButton
                  type="button"
                  variant="secondary"
                  (click)="clearSearch()"
                >
                  {{ 'community.moderation.search.clear' | t }}
                </button>
              </generic-empty-state>
            } @else {
              <div class="moderation-list" [attr.aria-busy]="store.isLoading()">
                <app-community-moderation-table
                  [items]="store.reports()"
                  [status]="store.status()"
                  [loading]="store.isLoading()"
                  [canDecide]="canDecide()"
                  (actionSelected)="onRowAction($event)"
                />
              </div>
            }
          </div>

          @if (showPagination()) {
            <!-- Full width on purpose: the approved prototype keeps the pager unwrapped, which
                 takes precedence over the centered wrapper of the list-views skill. -->
            <generic-pagination
              appAnnouncePagination
              [total]="store.total()"
              [noun]="'community.moderation.pagination.noun' | t"
              [showingLabel]="'community.moderation.pagination.showing' | t"
              [ofLabel]="'community.moderation.pagination.of' | t"
              [pageSizeLabel]="'community.moderation.pagination.pageSize' | t"
              [navLabel]="'community.moderation.pagination.nav' | t"
              [previousLabel]="'community.moderation.pagination.previous' | t"
              [nextLabel]="'community.moderation.pagination.next' | t"
              [pageLabel]="'community.moderation.pagination.page' | t"
              [pageSize]="store.pageSize()"
              [page]="store.page()"
              (pageChange)="store.selectPage($event)"
            />
          }
        }
      }
    </section>

    <app-community-moderation-decision-modal
      [open]="decision() !== null"
      [decision]="decision() ?? 'hide'"
      [author]="decisionItem()?.targetAuthorDisplayName ?? null"
      [reporter]="decisionItem()?.reporterDisplayName ?? null"
      [quoted]="decisionItem()?.targetExcerpt ?? null"
      [submitting]="submitting()"
      [errorKey]="decisionError()"
      (openChange)="onDecisionOpenChange($event)"
      (confirmed)="confirmDecision($event)"
    />
  `,
  styleUrl: './moderation-page.component.css',
})
export class ModerationPageComponent {
  private readonly community = inject(CommunityService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly pageTitle = inject(Title);

  /** Store of the tray; the page owns it, so leaving the screen drops the state. */
  protected readonly store = inject(ModerationQueueStore);

  /** Store of the moderation audit logs. */
  protected readonly auditStore = inject(ModerationAuditStore);

  /** Active tab ID. */
  protected readonly activeTab = signal<string>('PENDING');

  /** Cohort the community access guard resolved (`courses/:cohortId/community/moderation`). */
  protected readonly cohortId = this.store.cohortId;

  protected readonly decision = signal<ModerationDecision | null>(null);
  protected readonly decisionItem = signal<ReportItem | null>(null);
  protected readonly submitting = signal(false);
  protected readonly decisionError = signal<string | null>(null);

  /** Toast left behind by a decision, dismissed when the screen goes away. */
  private toastId: string | null = null;

  /** Whether the user has permission to view the audit tab. */
  protected readonly canViewAudit = computed(
    () => this.store.me()?.permissions.canViewAudit === true,
  );

  protected readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    const items: GenericTabItem[] = [
      { id: 'PENDING', label: this.i18n.t('community.moderation.tabs.pending') },
      { id: 'RESOLVED', label: this.i18n.t('community.moderation.tabs.resolved') },
      { id: 'DISMISSED', label: this.i18n.t('community.moderation.tabs.dismissed') },
    ];
    if (this.canViewAudit()) {
      items.push({ id: 'AUDIT', label: this.i18n.t('community.moderation.tabs.audit') });
    }
    return items;
  });

  protected readonly subtitle = computed(() => {
    const name = this.store.cohortCommunity()?.name;
    return name
      ? this.message('community.moderation.subtitleNamed', { cohort: name })
      : this.message('community.moderation.subtitle');
  });

  /** The screen is waiting for the caller's permissions; a failure ends the wait. */
  protected readonly loading = computed(
    () => this.store.permissionsLoading() && !this.store.permissionsError(),
  );

  /**
   * The caller's view of the cohort could not be loaded. It is not a denial: without the
   * permissions the screen cannot tell, so it says so and offers to retry.
   */
  protected readonly permissionsFailed = computed(
    () => !this.loading() && !!this.store.permissionsError(),
  );

  /** The cohort does not grant the caller `canManageReports`. */
  protected readonly denied = computed(
    () => !this.loading() && !this.permissionsFailed() && !this.store.canManageReports(),
  );

  /** Message of the failed list, or an empty string while there is nothing to show. */
  protected readonly loadErrorMessage = computed(() => {
    const error = this.store.pageError();
    if (!error || this.denied()) return '';
    return this.message(describeCommunityFailure(error, 'load'));
  });

  /** Only who may assign moderators is offered the moderators panel. */
  protected readonly canAssignModerators = computed(
    () => this.store.me()?.permissions.canAssignModerators === true,
  );

  protected readonly moderatorsLink = computed(() => [
    '/courses',
    this.cohortId(),
    'community',
    'moderators',
  ]);

  /** An archived community takes no writes, so no decision is offered. */
  protected readonly canDecide = computed(() => !this.store.isReadOnly());

  /**
   * The pager is shown as soon as there is more than one page, and hidden otherwise
   * so a tray with a single page does not carry a useless control.
   */
  protected readonly showPagination = computed(() => this.store.total() > this.store.pageSize());

  /** Search terms shorter than this do not reach the backend. */
  private static readonly SEARCH_MIN_LENGTH = 2;

  /** Pause after the last keystroke before the tray searches, so it does not search per key. */
  static readonly SEARCH_DEBOUNCE_MS = 350;

  /** Search waiting for the moderator to stop typing, or `null` when none is pending. */
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  /** Whether a typed term is waiting for the debounce before it reaches the backend. */
  private readonly searchPending = signal(false);

  /** Raw text of the search field; the applied term lives in the store. */
  protected readonly searchInput = signal('');

  /**
   * Term confirmed with Enter, kept beside the typed one: a one-letter term searches only
   * once the moderator asks for it. Any keystroke drops it, so typing on afterwards (even
   * the same letter again) goes back to the automatic rule.
   */
  private readonly submittedSearch = signal('');

  /** Term asked to the backend: the auto-applied one, or the shorter term confirmed with Enter. */
  private readonly appliedSearch = computed(() => {
    const term = this.searchInput().trim();
    if (this.submittedSearch() === term) return term;
    return term.length >= ModerationPageComponent.SEARCH_MIN_LENGTH ? term : '';
  });

  /** Status of the field while it types: the result count, or the wait for the backend. */
  protected readonly searchFeedback = computed(() => {
    if (this.searchPending() && this.appliedSearch()) {
      return this.message('community.moderation.search.searching');
    }
    if (!this.store.search()) return '';
    if (this.store.isLoading()) return this.message('community.moderation.search.searching');
    return this.message('community.moderation.search.results', {
      count: String(this.store.total()),
    });
  });

  /** Description of the empty state shown when the search matched nothing. */
  protected readonly noResultsDescription = computed(() =>
    this.message('community.moderation.search.noResultsDescription', {
      term: this.store.search(),
    }),
  );

  /**
   * The tray is empty because of the search, not because the tab has no reports: the two
   * states need different copy, and only this one offers to clear the filter.
   */
  protected readonly filteredOut = computed(
    () =>
      this.store.search().length > 0 &&
      !this.searchPending() &&
      !this.store.isLoading() &&
      !this.store.pageError() &&
      this.store.total() === 0,
  );

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.pageTitle.setTitle(
        `${this.i18n.t('community.moderation.title')} · ${this.i18n.t('community.title')}`,
      );
    });
    // Like the thread: the page owns its whole tail, Comunidad then Moderación.
    inject(BreadcrumbService).bindPageCrumbs(() => [
      {
        label: this.i18n.t('community.title'),
        path: `/courses/${this.cohortId()}/community`,
      },
      { label: this.i18n.t('community.moderation.title') },
    ]);
    inject(DestroyRef).onDestroy(() => {
      this.cancelScheduledSearch();
      if (this.toastId) this.toast.dismiss(this.toastId);
    });
  }

  protected selectTab(tab: GenericTabItem): void {
    this.activeTab.set(tab.id);
    if (tab.id !== 'AUDIT') {
      this.store.selectStatus(tab.id as ReportStatus);
    }
  }

  /**
   * Applies the typed term once it reaches the minimum and the moderator stops typing for
   * {@link ModerationPageComponent.SEARCH_DEBOUNCE_MS}, so the tray never searches per key.
   */
  protected onSearchChange(value: string): void {
    this.searchInput.set(value);
    this.submittedSearch.set('');
    this.cancelScheduledSearch();
    this.searchPending.set(true);
    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.searchPending.set(false);
      this.store.setSearch(this.appliedSearch());
    }, ModerationPageComponent.SEARCH_DEBOUNCE_MS);
  }

  /**
   * Searches at once with the term as it stands, even below the automatic minimum: the
   * moderator pressed Enter, so neither the minimum nor the debounce makes sense.
   */
  protected onSearchSubmit(value: string): void {
    this.cancelScheduledSearch();
    this.searchInput.set(value);
    this.submittedSearch.set(value.trim());
    this.store.setSearch(this.appliedSearch());
  }

  /** Drops the search and brings the whole tab back. */
  protected clearSearch(): void {
    this.cancelScheduledSearch();
    this.searchInput.set('');
    this.submittedSearch.set('');
    this.store.setSearch('');
  }

  /** Drops a search still waiting for the debounce. */
  private cancelScheduledSearch(): void {
    if (this.searchTimer !== null) clearTimeout(this.searchTimer);
    this.searchTimer = null;
    this.searchPending.set(false);
  }

  /** Loads the screen again, so the community access guard asks for the permissions anew. */
  protected retryPermissions(): void {
    this.document.location.reload();
  }

  protected reload(): void {
    this.store.reload();
  }

  /** Opens the thread of the report, or asks to confirm a decision first. */
  protected onRowAction(event: ModerationRowEvent): void {
    if (event.action === 'view') {
      void this.router.navigateByUrl(this.threadPath(event.item));
      return;
    }
    this.decisionError.set(null);
    this.decisionItem.set(event.item);
    this.decision.set(event.action);
  }

  protected onDecisionOpenChange(open: boolean): void {
    if (open) return;
    this.closeDecision();
  }

  /** Runs the confirmed decision and re-reads the tray: the report changed status. */
  protected confirmDecision(reason: string): void {
    const decision = this.decision();
    const item = this.decisionItem();
    if (!decision || !item) return;

    this.submitting.set(true);
    this.decisionError.set(null);

    const request: Observable<unknown> =
      decision === 'dismiss'
        ? this.community.resolveReport(item.id, { status: 'DISMISSED', resolutionNotes: reason })
        : this.community.moderate(item.targetType, item.targetId, {
            action: decision === 'hide' ? 'HIDE' : 'RESTORE',
            reason,
            reportId: item.id,
          });

    request.subscribe({
      next: () => {
        this.submitting.set(false);
        this.closeDecision();
        this.toastId = this.toast.success(this.message(this.toastKey(decision)));
        this.store.reload();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.decisionError.set(describeCommunityFailure(error, decision));
      },
    });
  }

  private closeDecision(): void {
    this.decision.set(null);
    this.decisionItem.set(null);
    this.decisionError.set(null);
  }

  private toastKey(decision: ModerationDecision): string {
    if (decision === 'hide') return 'community.toast.hidden';
    if (decision === 'restore') return 'community.toast.restored';
    return 'community.toast.dismissed';
  }

  /**
   * Address of the reported content. A question opens its thread. An answer or a comment opens
   * the thread of its question at the content itself: the fragment is the id the thread gives to
   * that answer or comment, and the thread page scrolls to it. When the question is gone
   * (`targetPostId` is null) there is no thread to open, and the feed of the cohort is the
   * closest place.
   *
   * @param item Report of the moderation tray.
   * @returns Absolute path of the thread behind the report, with the fragment when it has one.
   */
  private threadPath(item: ReportItem): string {
    const cohortId = this.cohortId();
    if (!cohortId) return '/courses';
    const community = `/courses/${cohortId}/community`;
    if (item.targetType === 'POST') {
      return `${community}/posts/${item.targetId}`;
    }
    if (!item.targetPostId) return community;
    const anchor = item.targetType === 'ANSWER' ? 'answer' : 'comment';
    return `${community}/posts/${item.targetPostId}#${anchor}-${item.targetId}`;
  }

  /** Translates with the active language as the reactivity anchor of the caller. */
  private message(key: string, params?: Record<string, string>): string {
    this.i18n.lang();
    return this.i18n.t(key, params);
  }
}
