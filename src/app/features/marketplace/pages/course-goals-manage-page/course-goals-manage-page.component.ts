import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { overlayTrigger } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { GoalStatus, GoalSummary } from '../../data-access/course-goals-manage.models';
import { CourseGoalsManageService } from '../../data-access/course-goals-manage.service';
import { goalDeadlineState, goalOverTargetPercent } from '../../data-access/goal-deadline';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { parseMarketDateTime } from '../../data-access/offer-publication';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { GoalCardComponent } from '../../ui/goal-card/goal-card.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

const PAGE_SIZE = 12;
const CLOCK_TICK_MS = 30_000;
const VIEW_STORAGE_KEY = 'tpi.view.marketplace.goals';
const STATUS_TABS: (GoalStatus | 'ALL')[] = [
  'ALL',
  'OPEN',
  'DRAFT',
  'FUNDED',
  'SETTLING',
  'FORFEITING',
  'FAILED',
  'CANCELLED',
];

/**
 * Course collective goals management list page (US-9480, Taiga #9545).
 */
@Component({
  selector: 'app-course-goals-manage-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTabs,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    CourseClosedNoticeComponent,
    GoalCardComponent,
    ManageForbiddenStateComponent,
    TPipe,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="goals-page">
        <div class="head-block">
          <a class="back" [routerLink]="['/marketplace/manage', courseId()]">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            {{ 'marketplace.goals.manage.backToCatalog' | t }}
          </a>

          <header class="page-head">
            <div class="head-text">
              <h1>{{ 'marketplace.goals.manage.title' | t }}</h1>
              <p class="subtitle">{{ 'marketplace.goals.manage.subtitle' | t }}</p>
            </div>
            <div class="head-tools">
              @if (!readOnly()) {
                <generic-button variant="primary" (click)="goToCreate()">
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  {{ 'marketplace.goals.manage.create' | t }}
                </generic-button>
              }
            </div>
          </header>
        </div>

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        }

        <div class="toolbar-row">
          <generic-tabs
            [tabs]="statusTabs()"
            [activeId]="selectedStatus()"
            (activeIdChange)="onStatusChange($event)"
          />
          <generic-view-toggle
            [mode]="viewMode()"
            [groupLabel]="'marketplace.goals.manage.viewToggle.group' | t"
            [cardsLabel]="'marketplace.goals.manage.viewToggle.cards' | t"
            [listLabel]="'marketplace.goals.manage.viewToggle.list' | t"
            [cardsTitle]="'marketplace.goals.manage.viewToggle.cardsTitle' | t"
            [listTitle]="'marketplace.goals.manage.viewToggle.listTitle' | t"
            (modeChange)="onViewModeChange($event)"
          />
        </div>

        <!-- Focus target after a page change: it stays mounted while the next page loads. -->
        <div #results class="results" tabindex="-1">
          @if (loadingFirstTime()) {
            <div aria-busy="true">
              <div class="loading-grid" aria-hidden="true">
                @for (item of loadingPlaceholders; track item) {
                  <generic-skeleton variant="card" />
                }
              </div>
            </div>
            <p class="tpi-sr-only" role="status">{{ 'marketplace.goals.manage.loading' | t }}</p>
          } @else if (errorMessage(); as message) {
            <generic-callout tone="danger" [title]="'marketplace.manage.loadFailedTitle' | t">
              <p>{{ message }}</p>
              <generic-button variant="ghost" size="sm" (click)="goalsResource.reload()">
                {{ 'marketplace.manage.retry' | t }}
              </generic-button>
            </generic-callout>
          } @else if (goals().length === 0) {
            @if (selectedStatus() !== 'ALL') {
              <generic-empty-state
                [title]="'marketplace.goals.manage.filteredEmptyTitle' | t"
                [description]="'marketplace.goals.manage.filteredEmptyDescription' | t"
              >
                <generic-button
                  action
                  variant="secondary"
                  size="sm"
                  (click)="onStatusChange('ALL')"
                >
                  {{ 'marketplace.goals.manage.clearFilters' | t }}
                </generic-button>
              </generic-empty-state>
            } @else {
              <generic-empty-state
                [title]="'marketplace.goals.manage.emptyTitle' | t"
                [description]="'marketplace.goals.manage.emptyDescription' | t"
              >
                @if (!readOnly()) {
                  <generic-button action variant="primary" size="sm" (click)="goToCreate()">
                    {{ 'marketplace.goals.manage.createFirst' | t }}
                  </generic-button>
                }
              </generic-empty-state>
            }
          } @else {
            <div class="results-list">
              @if (viewMode() === 'cards') {
                <ul class="goals-grid" [attr.aria-label]="'marketplace.goals.manage.title' | t">
                  @for (goal of goals(); track goal.goalId) {
                    <li class="goal-item">
                      <app-goal-card
                        [courseId]="courseId()"
                        [goal]="goal"
                        [readOnly]="readOnly()"
                        [now]="now()"
                        [busy]="actionInFlight() !== null"
                        (publish)="openPublishModal($event)"
                        (cancelGoal)="openCancelModal($event)"
                        (discard)="openDiscardModal($event)"
                      />
                    </li>
                  }
                </ul>
              } @else {
                <div
                  class="table-scroll"
                  role="region"
                  tabindex="0"
                  [attr.aria-label]="'marketplace.goals.manage.title' | t"
                >
                  <generic-table
                    [caption]="'marketplace.goals.manage.title' | t"
                    [columns]="tableColumns()"
                    [rows]="tableRows()"
                    [pageSize]="pageSize"
                    [searchable]="false"
                  >
                    <ng-template genericTableCell="title" let-row>
                      <span class="title-cell">{{ row['title'] }}</span>
                    </ng-template>
                    <ng-template genericTableCell="actions" let-row>
                      <div class="row-actions">
                        <generic-button
                          variant="ghost"
                          size="sm"
                          [ariaLabel]="rowActionLabel('viewDetail', row)"
                          (click)="goToDetail(rowGoalId(row))"
                        >
                          {{ 'marketplace.goals.manage.actions.viewDetail' | t }}
                        </generic-button>
                        @if (!readOnly()) {
                          @if (row['rawStatus'] === 'DRAFT') {
                            <generic-button
                              variant="primary"
                              size="sm"
                              [disabled]="actionInFlight() !== null"
                              [ariaLabel]="rowActionLabel('publish', row)"
                              (click)="openPublishModal(rowGoalId(row))"
                            >
                              {{ 'marketplace.goals.manage.actions.publish' | t }}
                            </generic-button>
                          }
                          @if (row['rawStatus'] === 'DRAFT' || row['rawStatus'] === 'OPEN') {
                            <generic-button
                              variant="secondary"
                              size="sm"
                              [ariaLabel]="rowActionLabel('edit', row)"
                              (click)="goToEdit(rowGoalId(row))"
                            >
                              {{ 'marketplace.goals.manage.actions.edit' | t }}
                            </generic-button>
                          }
                          @if (row['rawStatus'] === 'DRAFT') {
                            <generic-button
                              variant="danger"
                              size="sm"
                              [disabled]="actionInFlight() !== null"
                              [ariaLabel]="rowActionLabel('discardDraft', row)"
                              (click)="openDiscardModal(rowGoalId(row))"
                            >
                              {{ 'marketplace.goals.manage.actions.discardDraft' | t }}
                            </generic-button>
                          } @else if (row['rawStatus'] === 'OPEN') {
                            <generic-button
                              variant="danger"
                              size="sm"
                              [disabled]="actionInFlight() !== null"
                              [ariaLabel]="rowActionLabel('cancel', row)"
                              (click)="openCancelModal(rowGoalId(row))"
                            >
                              {{ 'marketplace.goals.manage.actions.cancel' | t }}
                            </generic-button>
                          }
                        }
                      </div>
                    </ng-template>
                  </generic-table>
                </div>
              }
            </div>

            @if (totalElements() > pageSize) {
              <div class="pagination-wrapper">
                <generic-pagination
                  [noun]="'marketplace.goals.manage.pager.noun' | t"
                  [showingLabel]="'marketplace.goals.manage.pager.showing' | t"
                  [ofLabel]="'marketplace.goals.manage.pager.of' | t"
                  [navLabel]="'marketplace.goals.manage.pager.nav' | t"
                  [previousLabel]="'marketplace.goals.manage.pager.previous' | t"
                  [nextLabel]="'marketplace.goals.manage.pager.next' | t"
                  [pageLabel]="'marketplace.goals.manage.pager.page' | t"
                  [pageSizeOptions]="noPageSizeChoices"
                  [total]="totalElements()"
                  [pageSize]="pageSize"
                  [page]="page()"
                  (pageChange)="onPageChange($event)"
                />
              </div>
            }
            <p class="tpi-sr-only" aria-live="polite" role="status">{{ pageAnnouncement() }}</p>
          }
        </div>
      </section>

      <generic-confirm-modal
        [(open)]="publishModalOpen"
        [title]="'marketplace.goals.manage.modals.publishTitle' | t"
        [message]="'marketplace.goals.manage.modals.publishBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.publishConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.publishKeep' | t"
        (confirmed)="confirmPublish()"
        (cancelled)="dismissDialog()"
      />

      <!-- Cancel Confirmation Modal (D11) -->
      <generic-confirm-modal
        destructive
        [(open)]="cancelModalOpen"
        [title]="'marketplace.goals.manage.modals.cancelTitle' | t"
        [message]="'marketplace.goals.manage.modals.cancelBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.cancelConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.keepGoal' | t"
        (confirmed)="confirmCancel()"
        (cancelled)="dismissDialog()"
      />

      <!-- Discard Draft Modal -->
      <generic-confirm-modal
        destructive
        [(open)]="discardModalOpen"
        [title]="'marketplace.goals.manage.modals.discardTitle' | t"
        [message]="'marketplace.goals.manage.modals.discardBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.discardConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.keepDraft' | t"
        (confirmed)="confirmDiscard()"
        (cancelled)="dismissDialog()"
      />
    }
  `,
  styleUrl: './course-goals-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseGoalsManagePageComponent {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  /** The control that opened the current dialog, to return focus to it if the action fails. */
  private opener: HTMLElement | null = null;
  /** The responses of a mutation may arrive after the user left the page: no focus work then. */
  private destroyed = false;
  private readonly i18n = inject(I18nPort);
  private readonly goalsService = inject(CourseGoalsManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();

  readonly courseClosed = this.context.courseClosed(() => this.courseId());
  private readonly canMutate = this.context.canMutate(() => this.courseId());
  readonly readOnly = computed(() => !this.canMutate());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly selectedStatus = signal<string>('ALL');
  /** A reused page instance for another course starts again from its first page. */
  readonly page = linkedSignal<string, number>({
    source: () => this.courseId(),
    computation: () => 0,
  });
  readonly pageSize = PAGE_SIZE;
  /** The page size is fixed by the backend query: the pager offers no size choice. */
  readonly noPageSizeChoices: number[] = [];

  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  readonly loadingPlaceholders = Array.from({ length: 6 }, (_, i) => i);
  readonly viewMode = signal<ViewMode>(this.readInitialView());

  private readInitialView(): ViewMode {
    try {
      const stored = localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === 'cards' || stored === 'list') return stored;
    } catch {
      // Ignore in non-browser or sandbox environments
    }
    return 'cards';
  }

  onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore
    }
  }

  onStatusChange(status: string): void {
    this.selectedStatus.set(status);
    this.page.set(0);
  }

  readonly queryStatus = computed((): GoalStatus | undefined => {
    const s = this.selectedStatus();
    return s === 'ALL' ? undefined : (s as GoalStatus);
  });

  readonly goalsResource = this.goalsService.list(
    () => (this.canEdit() ? this.courseId() : undefined),
    () => this.queryStatus(),
    () => this.page(),
    () => this.pageSize,
  );

  readonly goals = computed((): GoalSummary[] => {
    if (this.goalsResource.error()) return [];
    return this.goalsResource.value()?.content ?? [];
  });

  readonly totalElements = computed(() =>
    this.goalsResource.error() ? 0 : (this.goalsResource.value()?.page.totalElements ?? 0),
  );

  /**
   * Clock the goal closing states are resolved against. It ticks so a goal whose deadline
   * approaches or passes while the page is open is flagged without a reload.
   */
  readonly now = signal(new Date());

  constructor() {
    const clock = setInterval(() => this.now.set(new Date()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(clock);
      this.destroyed = true;
    });

    // Any mutation, filter or course change can leave the requested page past the
    // end (e.g. cancelling the only OPEN goal of the last filtered page). The pager
    // is hidden on an empty page, so the list moves back to the last page that exists.
    effect(() => {
      if (this.goalsResource.isLoading() || this.goalsResource.error()) return;
      const response = this.goalsResource.value();
      if (!response || response.content.length > 0) return;
      const lastPage = Math.max(0, Math.ceil(response.page.totalElements / this.pageSize) - 1);
      if (untracked(() => this.page()) > lastPage) this.page.set(lastPage);
    });
  }

  onPageChange(page: number): void {
    this.page.set(page);
    // Keyboard users land on the new results instead of staying on the pager.
    this.results()?.nativeElement.focus();
  }

  readonly forbidden = computed(
    () => !this.canEdit() || isMarketForbidden(this.goalsResource.error()),
  );

  readonly loadingFirstTime = computed(
    () => this.goalsResource.isLoading() && !this.goalsResource.hasValue(),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalsResource.error();
    if (!err || isMarketForbidden(err)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      err,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
  });

  readonly statusTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return STATUS_TABS.map(status => ({
      id: status,
      label: this.i18n.t(`marketplace.goals.manage.status.${status}`),
    }));
  });

  readonly tableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'title', header: this.i18n.t('marketplace.goals.manage.table.title') },
      { key: 'status', header: this.i18n.t('marketplace.goals.manage.table.status') },
      { key: 'progress', header: this.i18n.t('marketplace.goals.manage.table.progress') },
      { key: 'contributors', header: this.i18n.t('marketplace.goals.manage.table.contributors') },
      { key: 'closesAt', header: this.i18n.t('marketplace.goals.manage.table.closesAt') },
      { key: 'benefit', header: this.i18n.t('marketplace.goals.manage.table.benefit') },
      { key: 'mode', header: this.i18n.t('marketplace.goals.manage.table.mode') },
      { key: 'actions', header: this.i18n.t('marketplace.goals.manage.table.actions') },
    ];
  });

  /** Same data and actions as the cards, so switching views never hides anything. */
  readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const now = this.now();
    return this.goals().map(g => ({
      id: String(g.goalId),
      goalId: g.goalId,
      rawStatus: g.status,
      title: g.title,
      status: this.statusText(g, now),
      progress: `${formatCoinAmount(this.i18n, g.confirmedAmount)} / ${formatCoinAmount(this.i18n, g.targetAmount)} (${goalOverTargetPercent(g) ?? g.progressPercent}%)`,
      contributors: String(g.contributorsCount),
      closesAt:
        parseMarketDateTime(g.closesAt)?.toLocaleString(this.i18n.locale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }) ?? g.closesAt,
      benefit: this.i18n.t(`marketplace.goals.manage.benefitType.${g.benefitType}`),
      mode: this.i18n.t(
        g.contributionMode === 'FREE'
          ? 'marketplace.goals.manage.goalDetails.modeFree'
          : 'marketplace.goals.manage.goalDetails.modeFixed',
      ),
      actions: '',
    }));
  });

  /** The status plus the warnings the card shows as badges (closing, over target). */
  private statusText(goal: GoalSummary, now: Date): string {
    const parts = [this.i18n.t(`marketplace.goals.manage.status.${goal.status}`)];
    const deadline = goalDeadlineState(goal, now);
    if (deadline === 'CLOSING_SOON') {
      parts.push(this.i18n.t('marketplace.goals.manage.deadline.closingSoon'));
    } else if (deadline === 'CLOSING') {
      parts.push(this.i18n.t('marketplace.goals.manage.deadline.closing'));
    }
    if (goalOverTargetPercent(goal) !== null) {
      parts.push(this.i18n.t('marketplace.goals.manage.overTarget.label'));
    }
    return parts.join(' · ');
  }

  rowGoalId(row: GenericTableRow): number {
    return Number(row['goalId']);
  }

  /** Row buttons repeat their label on every row; the goal title tells them apart. */
  rowActionLabel(action: string, row: GenericTableRow): string {
    return this.i18n.t('marketplace.goals.manage.actions.rowLabel', {
      action: this.i18n.t(`marketplace.goals.manage.actions.${action}`),
      title: String(row['title']),
    });
  }

  goToDetail(goalId: number): void {
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'goals', goalId]);
  }

  goToEdit(goalId: number): void {
    if (this.readOnly()) return;
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'goals', goalId, 'edit']);
  }

  /** Announces the loaded range, e.g. "Mostrando 13–24 de 30 metas". */
  readonly pageAnnouncement = computed(() => {
    this.i18n.lang();
    const total = this.totalElements();
    if (total === 0 || this.goals().length === 0) return '';
    const from = this.page() * this.pageSize + 1;
    return this.i18n.t('marketplace.goals.manage.pager.range', {
      from,
      to: from + this.goals().length - 1,
      total,
    });
  });

  // Action modals state
  readonly publishModalOpen = signal(false);
  private readonly publishTargetId = signal<number | null>(null);
  readonly cancelModalOpen = signal(false);
  readonly discardModalOpen = signal(false);
  readonly activeGoalId = signal<number | null>(null);
  readonly actionInFlight = signal<number | null>(null);

  goToCreate(): void {
    if (this.readOnly()) return;
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'goals', 'publish']);
  }

  openPublishModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.publishTargetId.set(goalId);
    this.publishModalOpen.set(true);
  }

  confirmPublish(): void {
    const goalId = this.publishTargetId();
    this.publishTargetId.set(null);
    if (goalId !== null) this.onPublishDraft(goalId);
  }

  onPublishDraft(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.actionInFlight.set(goalId);
    this.focusStableTarget();
    this.goalsService.publish(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.published'));
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  /**
   * The kit removes the focused dialog on confirm and the trigger is disabled while the request
   * runs, so focus would sit on <body> until the response. Focus moves to a stable page target
   * right away and stays there when the request succeeds.
   */
  private focusStableTarget(): void {
    if (this.destroyed) return;
    afterNextRender(
      () => {
        if (!this.destroyed) this.results()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Returns focus to the recorded trigger when it is still there and enabled (the dialog was
   * dismissed or the request failed; it re-enables once the in-flight state clears), otherwise to
   * the stable page target.
   */
  private restoreFocus(): void {
    const opener = this.opener;
    this.opener = null;
    if (this.destroyed) return;
    afterNextRender(
      () => {
        if (this.destroyed) return;
        if (opener?.isConnected && !opener.matches(':disabled')) opener.focus();
        else this.results()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }

  openCancelModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.activeGoalId.set(goalId);
    this.cancelModalOpen.set(true);
  }

  openDiscardModal(goalId: number): void {
    if (this.readOnly() || this.actionInFlight() !== null) return;
    this.opener = overlayTrigger(this.document);
    this.activeGoalId.set(goalId);
    this.discardModalOpen.set(true);
  }

  /** The dialog was dismissed (button or Esc): nothing was sent, focus goes back to the trigger. */
  dismissDialog(): void {
    this.closeModals();
    this.publishTargetId.set(null);
    this.restoreFocus();
  }

  closeModals(): void {
    this.cancelModalOpen.set(false);
    this.discardModalOpen.set(false);
    this.activeGoalId.set(null);
  }

  confirmCancel(): void {
    const goalId = this.activeGoalId();
    if (!goalId || this.readOnly() || this.actionInFlight() !== null) return;

    this.actionInFlight.set(goalId);

    this.focusStableTarget();
    this.goalsService.cancel(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.closeModals();
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.cancelled'));
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  confirmDiscard(): void {
    const goalId = this.activeGoalId();
    if (!goalId || this.readOnly() || this.actionInFlight() !== null) return;

    this.actionInFlight.set(goalId);

    this.focusStableTarget();
    this.goalsService.discard(this.courseId(), goalId).subscribe({
      next: () => {
        this.actionInFlight.set(null);
        this.closeModals();
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.discarded'));
        if (this.goals().length === 1 && this.page() > 0) {
          this.page.update(p => p - 1);
        }
        this.goalsResource.reload();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(null);
        this.restoreFocus();
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }
}
