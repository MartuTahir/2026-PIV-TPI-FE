import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericConfirmModal,
  GenericModal,
  GenericProgress,
  GenericSkeleton,
  ItemKind,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalProfessorView } from '../../data-access/course-goals-manage.models';
import { CourseGoalsManageService } from '../../data-access/course-goals-manage.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { goalRemainingTimeText } from '../../data-access/goal-remaining-time';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { parseMarketDateTime } from '../../data-access/offer-publication';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { GOAL_STATUS_TONE } from '../../ui/goal-card/goal-card.component';
import { GoalContributorsTableComponent } from '../../ui/goal-contributors-table/goal-contributors-table.component';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

/** How often the time left is refreshed, the same as the goals list. */
const CLOCK_TICK_MS = 30_000;

/**
 * Container page for professor collective goal detail view (US-9480, Taiga #9545).
 */
@Component({
  selector: 'app-goal-detail-manage-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericConfirmModal,
    GenericModal,
    GenericProgress,
    GenericSkeleton,
    OverlayFocusDirective,
    CourseClosedNoticeComponent,
    GoalContributorsTableComponent,
    ManageForbiddenStateComponent,
    TPipe,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="detail-page">
        <div class="head-block">
          <a class="back" [routerLink]="['/marketplace/manage', courseId(), 'goals']">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            {{ 'marketplace.goals.manage.backToGoals' | t }}
          </a>

          <header class="page-head">
            <div class="head-text">
              <h1>{{ goal()?.title ?? ('marketplace.goals.manage.detail.titleFallback' | t) }}</h1>
              <p class="subtitle">{{ courseName() ?? '' }}</p>
            </div>
            <div class="head-tools">
              @if (!readOnly() && goal(); as g) {
                @if (g.status === 'DRAFT') {
                  <generic-button
                    variant="primary"
                    [disabled]="actionInFlight()"
                    (click)="publishModalOpen.set(true)"
                  >
                    {{ 'marketplace.goals.manage.actions.publish' | t }}
                  </generic-button>
                  <generic-button variant="secondary" (click)="goToEdit()">
                    {{ 'marketplace.goals.manage.actions.edit' | t }}
                  </generic-button>
                  <generic-button
                    variant="danger"
                    [disabled]="actionInFlight()"
                    (click)="discardModalOpen.set(true)"
                  >
                    {{ 'marketplace.goals.manage.actions.discard' | t }}
                  </generic-button>
                } @else if (g.status === 'OPEN') {
                  <generic-button variant="secondary" (click)="goToEdit()">
                    {{ 'marketplace.goals.manage.actions.edit' | t }}
                  </generic-button>
                  <generic-button
                    variant="danger"
                    [disabled]="actionInFlight()"
                    (click)="cancelModalOpen.set(true)"
                  >
                    {{ 'marketplace.goals.manage.actions.cancel' | t }}
                  </generic-button>
                }
              }
            </div>
          </header>
        </div>

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        }

        @if (goalResource.isLoading() && !goalResource.hasValue()) {
          <div class="loading" aria-busy="true">
            <generic-skeleton variant="card" />
            <generic-skeleton variant="text" [lines]="6" />
            <p class="tpi-sr-only" role="status">
              {{ 'marketplace.goals.manage.loadingDetail' | t }}
            </p>
          </div>
        } @else if (errorMessage(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.manage.loadCatalogFallback' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="reloadAll()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (!goal()) {
          <generic-empty-state
            [title]="'marketplace.goals.manage.notFoundTitle' | t"
            [description]="'marketplace.goals.manage.notFoundDescription' | t: { id: goalId() }"
          />
        } @else if (goal(); as g) {
          <generic-card class="summary-card">
            <div class="badges-row">
              <generic-badge [tone]="statusTone(g.status)">
                {{ 'marketplace.goals.manage.status.' + g.status | t }}
              </generic-badge>
              <generic-badge appearance="outline" tone="neutral">
                {{ 'marketplace.goals.manage.benefitType.' + g.benefitType | t }}
              </generic-badge>
              <generic-badge appearance="outline" tone="neutral">
                {{
                  'marketplace.goals.manage.goalDetails.mode' +
                    (g.contributionMode === 'FREE' ? 'Free' : 'Fixed') | t
                }}
              </generic-badge>
              <generic-badge appearance="outline" tone="neutral">
                {{ 'marketplace.goals.manage.goalDetails.onFailure.' + g.onFailure | t }}
              </generic-badge>
            </div>

            @if (g.description) {
              <p class="description">{{ g.description }}</p>
            }

            <div class="benefit-box">
              <h3 class="section-title">{{ 'marketplace.goals.manage.benefit' | t }}</h3>
              @if (g.benefitType === 'ITEM' && g.rewardItem) {
                <div class="reward-item-row">
                  <generic-item-icon [kind]="rewardItemKind(g.rewardItem.itemType)" [size]="28" />
                  <div class="reward-info">
                    <span class="reward-name">{{ g.rewardItem.customName }}</span>
                    @if (g.rewardItem.configuration?.charges) {
                      <span class="reward-meta">
                        {{
                          'marketplace.goals.manage.units.chargesCount'
                            | t: { count: g.rewardItem.configuration.charges }
                        }}
                      </span>
                    } @else if (g.rewardItem.configuration?.multiplier) {
                      <span class="reward-meta">
                        {{
                          'marketplace.goals.manage.units.multiplier'
                            | t: { multiplier: g.rewardItem.configuration.multiplier }
                        }}
                      </span>
                    }
                  </div>
                </div>
              } @else if (g.externalBenefit) {
                <p class="external-benefit-text">{{ g.externalBenefit.title }}</p>
                @if (g.externalBenefit.description) {
                  <p class="external-benefit-desc">{{ g.externalBenefit.description }}</p>
                }
              }
            </div>

            @if (g.status === 'FUNDED' && g.benefitType === 'EXTERNAL' && g.externalBenefit) {
              <generic-callout
                tone="info"
                [title]="'marketplace.goals.manage.detail.fundedExternalTitle' | t"
              >
                <p>
                  {{
                    'marketplace.goals.manage.detail.fundedExternalDesc'
                      | t: { title: g.externalBenefit.title }
                  }}
                </p>
              </generic-callout>
            }

            <div class="financials-box">
              <div class="progress-header">
                <div class="amounts">
                  <span class="confirmed">
                    <generic-icon name="coin" [size]="16" />
                    <strong>{{ coins(g.confirmedAmount) }}</strong>
                    <span class="target">/ {{ coins(g.targetAmount) }}</span>
                  </span>
                  @if (g.committedAmount > 0) {
                    <span class="committed">
                      ({{ coins(g.committedAmount) }}
                      {{ 'marketplace.goals.manage.goalDetails.committed' | t }})
                    </span>
                  }
                </div>
                <span class="percent">{{ progressPercent() }}%</span>
              </div>

              <generic-progress
                [value]="progressPercent()"
                [max]="100"
                [label]="'marketplace.goals.progress.label' | t"
                [valueText]="progressPercent() + '%'"
              />

              <div class="financial-meta">
                <span>
                  {{
                    'marketplace.goals.manage.contributorsCount' | t: { count: g.contributorsCount }
                  }}
                </span>
                @if (g.contributionMode === 'FREE') {
                  @if (g.minContribution) {
                    <span>
                      {{
                        'marketplace.goals.manage.goalDetails.minContribution'
                          | t: { amount: coins(g.minContribution) }
                      }}
                    </span>
                  }
                  @if (g.maxPerStudent) {
                    <span>
                      {{
                        'marketplace.goals.manage.goalDetails.maxPerStudent'
                          | t: { amount: coins(g.maxPerStudent) }
                      }}
                    </span>
                  }
                } @else if (g.fixedAmount) {
                  <span>
                    {{
                      'marketplace.goals.manage.goalDetails.fixedAmount'
                        | t: { amount: coins(g.fixedAmount) }
                    }}
                  </span>
                }
              </div>
            </div>

            <div class="deadline-row">
              <span class="closes-at">
                {{ 'marketplace.goals.manage.closesAt' | t: { date: formattedDeadline() } }}
              </span>
              @if (remainingLabel(); as remaining) {
                <span class="remaining-time">{{ remaining }}</span>
              }
            </div>
          </generic-card>

          <!-- Contributors and Non-contributors tabs & table -->
          @if (contributorsResource.isLoading() && !contributorsResource.hasValue()) {
            <div class="contributors-loading" aria-busy="true">
              <generic-skeleton variant="card" />
            </div>
          } @else if (contributorsForbidden()) {
            <generic-callout
              tone="info"
              [title]="'marketplace.goals.manage.detail.contributorsForbiddenTitle' | t"
            >
              <p>{{ 'marketplace.goals.manage.detail.contributorsForbiddenDesc' | t }}</p>
            </generic-callout>
          } @else if (contributorsError(); as cErr) {
            <generic-callout
              tone="danger"
              [title]="'marketplace.goals.manage.detail.contributorsErrorTitle' | t"
            >
              <p>{{ cErr }}</p>
              <generic-button variant="ghost" size="sm" (click)="contributorsResource.reload()">
                {{ 'marketplace.manage.retry' | t }}
              </generic-button>
            </generic-callout>
          } @else {
            <app-goal-contributors-table
              [contributionMode]="g.contributionMode"
              [contributors]="contributors()"
              [nonContributors]="nonContributors()"
              [nonContributorsAvailable]="nonContributorsAvailable()"
            />
          }
        }
      </section>

      <generic-confirm-modal
        [(open)]="publishModalOpen"
        [title]="'marketplace.goals.manage.modals.publishTitle' | t"
        [message]="'marketplace.goals.manage.modals.publishBody' | t"
        [confirmLabel]="'marketplace.goals.manage.modals.publishConfirm' | t"
        [cancelLabel]="'marketplace.goals.manage.modals.publishKeep' | t"
        (confirmed)="onPublishDraft()"
      />

      <!-- Cancel Confirmation Modal -->
      @if (cancelModalOpen()) {
        <generic-modal
          [open]="true"
          [title]="'marketplace.goals.manage.modals.cancelTitle' | t"
          (close)="cancelModalOpen.set(false)"
        >
          <p>{{ 'marketplace.goals.manage.modals.cancelBody' | t }}</p>
          <div slot="footer" class="modal-actions">
            <generic-button variant="ghost" (click)="cancelModalOpen.set(false)">
              {{ 'marketplace.goals.manage.modals.keep' | t }}
            </generic-button>
            <generic-button
              variant="danger"
              [disabled]="actionInFlight()"
              (click)="confirmCancel()"
            >
              {{ 'marketplace.goals.manage.modals.cancelConfirm' | t }}
            </generic-button>
          </div>
        </generic-modal>
      }

      <!-- Discard Confirmation Modal -->
      @if (discardModalOpen()) {
        <generic-modal
          [open]="true"
          [title]="'marketplace.goals.manage.modals.discardTitle' | t"
          (close)="discardModalOpen.set(false)"
        >
          <p>{{ 'marketplace.goals.manage.modals.discardBody' | t }}</p>
          <div slot="footer" class="modal-actions">
            <generic-button variant="ghost" (click)="discardModalOpen.set(false)">
              {{ 'marketplace.goals.manage.modals.keep' | t }}
            </generic-button>
            <generic-button
              variant="danger"
              [disabled]="actionInFlight()"
              (click)="confirmDiscard()"
            >
              {{ 'marketplace.goals.manage.modals.discardConfirm' | t }}
            </generic-button>
          </div>
        </generic-modal>
      }
    }
  `,
  styleUrl: './goal-detail-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalDetailManagePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly goalsService = inject(CourseGoalsManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();
  readonly goalId = input.required<string>();

  readonly numericGoalId = computed(() => Number(this.goalId()));

  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly courseClosed = this.context.courseClosed(() => this.courseId());
  private readonly canMutate = this.context.canMutate(() => this.courseId());
  readonly readOnly = computed(() => !this.canMutate());
  readonly courseName = this.context.courseName(() => this.courseId());

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly goalResource = this.goalsService.get(
    () => (this.canEdit() ? this.courseId() : undefined),
    () => this.numericGoalId(),
  );

  readonly goal = computed<GoalProfessorView | undefined>(() => {
    if (this.goalResource.error()) return undefined;
    return this.goalResource.value();
  });

  readonly contributorsResource = this.goalsService.getContributors(
    () => (this.canEdit() ? this.courseId() : undefined),
    () => this.numericGoalId(),
  );

  /** A resource in error state throws on `value()`, so it is only read without one. */
  private readonly contributorsData = computed(() =>
    this.contributorsResource.error() ? undefined : this.contributorsResource.value(),
  );
  readonly contributors = computed(() => this.contributorsData()?.contributors ?? []);
  readonly nonContributors = computed(() => this.contributorsData()?.nonContributors ?? []);
  readonly nonContributorsAvailable = computed(
    () => this.contributorsData()?.nonContributorsAvailable ?? true,
  );

  /**
   * The goal itself may be readable while its contributor list is not (403 only on
   * the contributors query): that is shown in place of the table, not as a page-wide
   * forbidden state, and retrying would not change the answer.
   */
  readonly contributorsForbidden = computed(() =>
    isMarketForbidden(this.contributorsResource.error()),
  );

  readonly forbidden = computed(
    () => !this.canEdit() || isMarketForbidden(this.goalResource.error()),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalResource.error();
    if (!err || isMarketForbidden(err)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error'));
  });

  readonly contributorsError = computed(() => {
    const err = this.contributorsResource.error();
    if (!err || isMarketForbidden(err)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      err,
      this.i18n.t('marketplace.goals.manage.detail.contributorsErrorDesc'),
    );
  });

  readonly progressPercent = computed(() => {
    const g = this.goal();
    if (!g || g.targetAmount <= 0) return 0;
    return Math.min(100, Math.round((g.confirmedAmount / g.targetAmount) * 100));
  });

  readonly formattedDeadline = computed(() => {
    this.i18n.lang();
    const closesAt = this.goal()?.closesAt;
    if (!closesAt) return '';
    // tpi-market sends a LocalDateTime in UTC: read without offset it would shift by the browser's.
    const date = parseMarketDateTime(closesAt);
    return date
      ? date.toLocaleDateString(this.i18n.locale(), {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : closesAt;
  });

  /**
   * Clock the time left is measured against, like the goal card in the list: the server's
   * `remainingSeconds` is computed once and goes stale on screen.
   */
  readonly now = signal(new Date());

  /** Time left of an OPEN goal, with the same wording as its card in the list. */
  readonly remainingLabel = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    const remaining = g ? goalRemainingTimeText(g, this.now()) : null;
    return remaining ? this.i18n.t(remaining.key, remaining.params) : null;
  });

  readonly publishModalOpen = signal(false);
  readonly cancelModalOpen = signal(false);
  readonly discardModalOpen = signal(false);
  readonly actionInFlight = signal(false);

  constructor() {
    const clock = setInterval(() => this.now.set(new Date()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(clock));
  }

  statusTone(status: string): 'primary' | 'secondary' | 'success' | 'danger' | 'gold' | 'neutral' {
    return GOAL_STATUS_TONE[status as keyof typeof GOAL_STATUS_TONE] ?? 'neutral';
  }

  rewardItemKind(itemType?: string): ItemKind {
    if (itemType === 'SHIELD') return 'shield';
    if (itemType === 'BOOST_XP') return 'xp-boost';
    if (itemType === 'BOOST_COINS') return 'coins-boost';
    return 'trophy';
  }

  goToEdit(): void {
    void this.router.navigate([
      '/marketplace/manage',
      this.courseId(),
      'goals',
      this.goalId(),
      'edit',
    ]);
  }

  reloadAll(): void {
    this.goalResource.reload();
    this.contributorsResource.reload();
  }

  onPublishDraft(): void {
    if (this.readOnly() || this.actionInFlight()) return;
    this.actionInFlight.set(true);
    this.goalsService.publish(this.courseId(), this.numericGoalId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.published'));
        this.reloadAll();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(false);
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  confirmCancel(): void {
    if (this.readOnly() || this.actionInFlight()) return;
    this.actionInFlight.set(true);
    this.goalsService.cancel(this.courseId(), this.numericGoalId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.cancelModalOpen.set(false);
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.cancelled'));
        this.reloadAll();
      },
      error: (err: unknown) => {
        this.actionInFlight.set(false);
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }

  confirmDiscard(): void {
    if (this.readOnly() || this.actionInFlight()) return;
    this.actionInFlight.set(true);
    this.goalsService.discard(this.courseId(), this.numericGoalId()).subscribe({
      next: () => {
        this.actionInFlight.set(false);
        this.discardModalOpen.set(false);
        this.toast.success(this.i18n.t('marketplace.goals.manage.toasts.discarded'));
        void this.router.navigate(['/marketplace/manage', this.courseId(), 'goals']);
      },
      error: (err: unknown) => {
        this.actionInFlight.set(false);
        this.toast.error(
          marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.goals.manage.toasts.error')),
        );
      },
    });
  }
}
