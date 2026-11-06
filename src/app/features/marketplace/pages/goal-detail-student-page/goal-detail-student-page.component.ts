import {
  ChangeDetectionStrategy,
  Component,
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

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericProgress,
  GenericSkeleton,
  GenericStat,
  ItemKind,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { ItemIcon, itemIconOf } from '../../data-access/item-icon';
import { GoalStudentView } from '../../data-access/course-goals-student.models';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import {
  ContributionTarget,
  GoalContributionSubmissionService,
} from '../../data-access/goal-contribution-submission.service';
import { GOAL_STATUS_TONE } from '../../data-access/goal-manage-display';
import { goalRemainingMs } from '../../data-access/goal-deadline';
import { remainingTimeText } from '../../data-access/goal-remaining-time';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { formatGoalDate, goalOutcomeText } from '../../data-access/goal-student-display';
import {
  GOAL_ERROR_SLUGS,
  extractMarketSlug,
  marketErrorMessage,
} from '../../data-access/market-api-error';
import { GoalContributionConfirmComponent } from '../../ui/goal-contribution-confirm/goal-contribution-confirm.component';
import { GoalContributionFormComponent } from '../../ui/goal-contribution-form/goal-contribution-form.component';
import { GoalContributionStatusComponent } from '../../ui/goal-contribution-status/goal-contribution-status.component';
import { FitToWindowDirective } from '../../ui/fit-to-window/fit-to-window.directive';
import { MarketHeaderComponent } from '../market-header/market-header.component';

const STUDENT = 'marketplace.goals.student';
/** Characters from which the goal title drops to the section heading size. */
const LONG_TITLE_LENGTH = 60;

/**
 * One collective goal as an enrolled student sees it (US-9481, Taiga #9567): benefit, confirmed
 * progress, contribution rules and the student's own contribution. It never asks for the
 * contributors roster (D16).
 */
@Component({
  selector: 'app-goal-detail-student-page',
  host: { 'data-market-viewport': '' },
  providers: [GoalContributionSubmissionService],
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    GenericSkeleton,
    GenericStat,
    GoalContributionConfirmComponent,
    GoalContributionFormComponent,
    GoalContributionStatusComponent,
    FitToWindowDirective,
    MarketHeaderComponent,
    TPipe,
  ],
  template: `
    <app-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
    />

    <section class="detail-page" [appFitToWindow]="fitContent()">
      <div class="head-block">
        @if (!goal()) {
          <h2 class="page-title">{{ 'marketplace.goals.student.title' | t }}</h2>
        }
      </div>

      @if (goalResource.isLoading() && !goalResource.hasValue()) {
        <div aria-busy="true">
          <div class="loading" aria-hidden="true">
            <generic-skeleton variant="card" />
            <generic-skeleton variant="text" [lines]="6" />
          </div>
        </div>
        <p class="tpi-sr-only" role="status">
          {{ 'marketplace.goals.student.loadingDetail' | t }}
        </p>
      } @else if (notFound()) {
        <generic-empty-state
          [title]="'marketplace.goals.student.notFoundTitle' | t"
          [description]="'marketplace.goals.student.notFoundDescription' | t"
        />
      } @else if (errorMessage(); as message) {
        <generic-callout
          tone="danger"
          [title]="'marketplace.goals.student.loadFailedDetailTitle' | t"
        >
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="goalResource.reload()">
            {{ 'marketplace.goals.student.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (goal(); as g) {
        @if (reloadFailed()) {
          <generic-callout
            tone="warning"
            density="compact"
            [title]="'marketplace.goals.student.reloadFailedTitle' | t"
          >
            <p>{{ 'marketplace.goals.student.reloadFailedDescription' | t }}</p>
            <generic-button variant="ghost" size="sm" (click)="goalResource.reload()">
              {{ 'marketplace.goals.student.retry' | t }}
            </generic-button>
          </generic-callout>
        }
        @if (outcome(); as o) {
          <generic-callout [tone]="o.tone" [title]="o.titleKey | t">
            <p>{{ o.descriptionKey | t: o.params }}</p>
          </generic-callout>
        }

        <div class="detail-columns">
          <generic-card class="summary-card" padding="md">
            <div class="badges">
              <generic-badge [tone]="statusTone()">
                {{ 'marketplace.goals.student.status.' + g.status | t }}
              </generic-badge>
              <generic-badge appearance="outline" tone="neutral">
                {{ 'marketplace.goals.student.benefitType.' + g.benefitType | t }}
              </generic-badge>
              <generic-badge appearance="outline" tone="neutral">
                {{ 'marketplace.goals.student.mode.' + g.contributionMode | t }}
              </generic-badge>
            </div>

            <h2 class="page-title card-title" [class.is-long]="longTitle()">{{ g.title }}</h2>

            @if (g.description) {
              <p class="description">{{ g.description }}</p>
            }

            <section class="block" aria-labelledby="goal-benefit-title">
              <h3 id="goal-benefit-title" class="section-title">
                {{ 'marketplace.goals.student.detail.benefitTitle' | t }}
              </h3>
              @if (g.benefitType === 'ITEM' && g.rewardItem; as item) {
                <div class="reward-item">
                  <generic-item-icon
                    [kind]="rewardItemKind()"
                    [tier]="rewardItemIcon().shape"
                    [variant]="rewardItemIcon().variant"
                    [size]="28"
                  />
                  <div class="reward-info">
                    <span class="reward-name">{{ item.customName }}</span>
                    @if (item.configuration?.charges; as charges) {
                      <span class="reward-meta">
                        {{
                          (charges === 1
                            ? 'marketplace.goals.manage.units.chargesCountOne'
                            : 'marketplace.goals.manage.units.chargesCount'
                          ) | t: { count: charges }
                        }}
                      </span>
                    } @else if (item.configuration?.multiplier; as multiplier) {
                      <span class="reward-meta">
                        {{ 'marketplace.goals.manage.units.multiplier' | t: { multiplier } }}
                      </span>
                    }
                    @if (item.customDescription) {
                      <p class="reward-description">{{ item.customDescription }}</p>
                    }
                  </div>
                </div>
                <p class="note">{{ 'marketplace.goals.student.detail.benefitItemNote' | t }}</p>
              } @else if (g.externalBenefit; as benefit) {
                <p class="benefit-title">{{ benefit.title }}</p>
                @if (benefit.description) {
                  <p class="reward-description">{{ benefit.description }}</p>
                }
                <p class="note">{{ 'marketplace.goals.student.detail.benefitExternalNote' | t }}</p>
              }
            </section>

            <section class="block" aria-labelledby="goal-rules-title">
              <h3 id="goal-rules-title" class="section-title">
                {{ 'marketplace.goals.student.detail.rulesTitle' | t }}
              </h3>
              <ul class="rules">
                @for (rule of rules(); track rule) {
                  <li>{{ rule }}</li>
                }
              </ul>
            </section>
          </generic-card>

          <generic-card class="side-card" padding="md">
            <section class="block" aria-labelledby="goal-progress-title">
              <h3 id="goal-progress-title" class="section-title">
                {{ 'marketplace.goals.student.detail.progressTitle' | t }}
              </h3>
              <div class="progress-head">
                <span class="amounts">
                  <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                  {{
                    'marketplace.goals.student.progress'
                      | t: { confirmed: coins(g.confirmedAmount), target: coins(g.targetAmount) }
                  }}
                </span>
                <span class="percent">{{ g.progressPercent }}%</span>
              </div>
              <generic-progress
                [value]="g.progressPercent"
                [max]="100"
                [label]="'marketplace.goals.student.progressLabel' | t"
                [valueText]="progressValueText()"
              />
              <div class="progress-meta">
                <span class="meta">
                  <generic-icon name="users" [size]="14" />
                  {{
                    (g.contributorsCount === 1
                      ? 'marketplace.goals.student.contributorsOne'
                      : 'marketplace.goals.student.contributors'
                    ) | t: { count: g.contributorsCount }
                  }}
                </span>
                <span class="meta">
                  <generic-icon name="clock" [size]="14" />
                  {{ deadlineLabel() }}
                </span>
              </div>
            </section>

            <section class="block" aria-labelledby="goal-mine-title">
              <h3 id="goal-mine-title" class="section-title">
                {{ 'marketplace.goals.student.detail.mineTitle' | t }}
              </h3>
              <div class="mine-stats">
                <!-- Coins in flight take the confirmed ones' place: the card never grows a row. -->
                @if (g.myContribution.pendingAmount > 0) {
                  <generic-stat
                    icon="clock"
                    tone="gold"
                    [label]="'marketplace.goals.student.detail.mine.pending' | t"
                    [value]="
                      'marketplace.goals.student.detail.mine.coins'
                        | t: { amount: coins(g.myContribution.pendingAmount) }
                    "
                  />
                } @else {
                  <generic-stat
                    icon="coin"
                    [label]="'marketplace.goals.student.detail.mine.confirmed' | t"
                    [value]="
                      'marketplace.goals.student.detail.mine.coins'
                        | t: { amount: coins(g.myContribution.confirmedAmount) }
                    "
                  />
                }
                @if (g.status === 'OPEN' && g.myContribution.remainingAllowance > 0) {
                  <generic-stat
                    icon="coin"
                    tone="primary"
                    [label]="'marketplace.goals.student.detail.mine.allowance' | t"
                    [value]="
                      'marketplace.goals.student.detail.mine.coins'
                        | t: { amount: coins(g.myContribution.remainingAllowance) }
                    "
                  />
                }
              </div>
              <!-- Keep the form mounted while hidden so a dismissed error restores its draft. -->
              @if (contributionState(); as state) {
                <app-goal-contribution-status
                  [state]="state"
                  (retry)="retryContribution()"
                  (refresh)="goalResource.reload()"
                  (dismiss)="dismissContribution()"
                />
              }
              @if (g.status === 'OPEN') {
                <app-goal-contribution-form
                  [goal]="g"
                  [busy]="submission.busy()"
                  [available]="available()"
                  [hidden]="!!contributionState()"
                  (contributeRequested)="askConfirmation($event)"
                />
              }
            </section>
          </generic-card>
        </div>
      }
    </section>

    @if (goal(); as g) {
      @if (pendingAmount(); as amount) {
        <app-goal-contribution-confirm
          [(open)]="confirmOpen"
          [goal]="g"
          [amount]="amount"
          (confirmed)="onContributionConfirmed($event)"
        />
      }
    }
  `,
  styleUrl: './goal-detail-student-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalDetailStudentPageComponent {
  private readonly goalsService = inject(CourseGoalsStudentService);
  private readonly context = inject(CourseMarketContextService);
  private readonly header = inject(MarketHeaderDataService);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  readonly submission = inject(GoalContributionSubmissionService);
  private readonly injector = inject(Injector);

  readonly courseId = input.required<string>();
  readonly goalId = input.required<string>();

  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;

  readonly goalResource = this.goalsService.get(
    () => this.courseId(),
    () => this.goalId(),
  );

  /** Coins the header shows as available; `undefined` while loading or when the account failed. */
  readonly available = computed(() => this.header.walletOf(this.courseId())?.available);

  /** A title this long would fill the screen at the page heading size, so it is drawn smaller. */
  readonly longTitle = computed(() => (this.goal()?.title.length ?? 0) > LONG_TITLE_LENGTH);

  /**
   * The last goal that loaded without error. While a contribution is followed the goal reloads
   * every few seconds: a failed reload keeps showing this one instead of replacing the page by
   * an error, which would hide the state of the contribution in flight. Another goal starts clean.
   */
  private readonly lastGoal = linkedSignal<readonly unknown[], GoalStudentView | undefined>({
    source: () => [this.courseId(), this.goalId()],
    computation: () => undefined,
  });

  readonly goal = computed<GoalStudentView | undefined>(() =>
    this.goalResource.error() ? this.lastGoal() : this.goalResource.value(),
  );

  readonly notFound = computed(() => {
    const err = this.goalResource.error();
    if (err) return extractMarketSlug(err) === GOAL_ERROR_SLUGS.NOT_FOUND;
    return !this.goalResource.isLoading() && this.goalResource.hasValue() && !this.goal();
  });

  /** A reload failed while a goal is on screen: the figures shown may be out of date. */
  readonly reloadFailed = computed(
    () => !!this.goalResource.error() && !!this.goal() && !this.notFound(),
  );

  readonly errorMessage = computed(() => {
    const err = this.goalResource.error();
    // With a goal on screen a failed reload is not worth replacing the page for.
    if (!err || this.goal()) return undefined;
    this.i18n.lang();
    return marketErrorMessage(this.i18n, err, this.i18n.t(`${STUDENT}.loadFailed`));
  });

  readonly statusTone = computed(() => {
    const status = this.goal()?.status;
    return status ? GOAL_STATUS_TONE[status] : 'neutral';
  });

  readonly outcome = computed(() => {
    const g = this.goal();
    return g ? goalOutcomeText(g) : null;
  });

  /** Amount the student asked to contribute, kept while the confirmation is shown. */
  readonly pendingAmount = signal<number | null>(null);
  readonly confirmOpen = signal(false);

  /** Status of the last contribution, only for the goal on screen. */
  readonly contributionState = computed(() => {
    const state = this.submission.state();
    return state && state.goalId === this.goal()?.goalId ? state : null;
  });

  private readonly contributionForm = viewChild(GoalContributionFormComponent);
  private readonly contributionStatus = viewChild(GoalContributionStatusComponent, {
    read: ElementRef,
  });

  /**
   * What changes the height of the page, for its fit to the window: another goal or status, the
   * status of the contribution, the language. A goal reloaded with the same data changes nothing.
   */
  readonly fitContent = computed(() => {
    const g = this.goal();
    return [g?.goalId, g?.status, this.contributionState()?.phase, this.i18n.lang()]
      .map(String)
      .join('|');
  });

  private readonly contributionTarget: ContributionTarget = {
    reload: () => this.goalResource.reload(),
    isLoading: () => this.goalResource.isLoading(),
  };

  constructor() {
    effect(() => {
      if (this.goalResource.error() || !this.goalResource.hasValue()) return;
      const loaded = this.goalResource.value();
      if (loaded) this.lastGoal.set(loaded);
    });
    // Every freshly loaded goal tells whether Accounting confirmed or rejected the hold.
    effect(() => this.submission.observe(this.goal()));
    // Another goal in the same page instance starts without the previous result.
    effect(() => {
      this.goalId();
      untracked(() => this.submission.reset());
    });
  }

  /** Every contribution goes through the mandatory confirmation first (D7, CA1). */
  askConfirmation(amount: number): void {
    if (this.submission.busy()) return;
    this.pendingAmount.set(amount);
    this.confirmOpen.set(true);
  }

  /** The student accepted the confirmation: send it with a new idempotency key (CA2). */
  onContributionConfirmed(amount: number): void {
    const goal = this.goal();
    if (!goal) return;
    this.submission.submit(this.courseId(), goal, amount, this.contributionTarget);
    // The form that had the focus is gone: the status that replaced it takes it.
    afterNextRender(
      () => (this.contributionStatus()?.nativeElement as HTMLElement | undefined)?.focus(),
      { injector: this.injector },
    );
  }

  /** Closes the status: the form comes back in its place and its amount field takes the focus. */
  dismissContribution(): void {
    const phase = this.submission.state()?.phase;
    this.submission.reset();
    if (phase !== 'failed' && phase !== 'rejected') this.contributionForm()?.clearAmount();
    afterNextRender(() => this.contributionForm()?.focusAmount(), { injector: this.injector });
  }

  /** Sends the failed attempt again with its idempotency key: it is never charged twice. */
  retryContribution(): void {
    const goal = this.goal();
    if (goal) this.submission.retry(goal, this.contributionTarget);
  }

  readonly rewardItemKind = computed<ItemKind>(() => {
    const type = this.goal()?.rewardItem?.itemType;
    if (type === 'SHIELD') return 'shield';
    if (type === 'BOOST_XP') return 'xp-boost';
    if (type === 'BOOST_COINS') return 'coins-boost';
    return 'trophy';
  });

  /** The icon copied from the source offer when the goal was created. */
  readonly rewardItemIcon = computed<ItemIcon>(() => {
    const item = this.goal()?.rewardItem;
    return itemIconOf(item?.itemType, item, item?.configuration);
  });

  /** A coin amount grouped by thousands in the active language ("10.000"). */
  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly progressValueText = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    if (!g) return '';
    return this.i18n.t(`${STUDENT}.progressValue`, {
      confirmed: this.coins(g.confirmedAmount),
      target: this.coins(g.targetAmount),
      percent: g.progressPercent,
    });
  });

  readonly deadlineLabel = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    if (!g) return '';
    const date = formatGoalDate(g.closesAt, this.format);
    if (g.status !== 'OPEN') {
      // A goal cancelled or funded before its date never closed on that day. A cancelled goal
      // never says "closed on": the API sends no cancellation date, and a settling goal can be
      // cancelled after its scheduled date.
      const left = goalRemainingMs(g);
      const early = left !== undefined && left > 0;
      if (g.status === 'CANCELLED') {
        return this.i18n.t(early ? `${STUDENT}.cancelledEarly` : `${STUDENT}.cancelled`);
      }
      if (early) {
        return this.i18n.t(`${STUDENT}.endedEarly`);
      }
      return this.i18n.t(`${STUDENT}.closedAt`, { date });
    }
    const label = this.i18n.t(`${STUDENT}.closesAt`, { date });
    const remaining = remainingTimeText(g.remainingSeconds);
    return remaining ? `${label} · ${this.i18n.t(remaining.key, remaining.params)}` : label;
  });

  /** Contribution rules in plain language, in the order a student needs them. */
  readonly rules = computed<string[]>(() => {
    this.i18n.lang();
    const g = this.goal();
    if (!g) return [];
    const key = `${STUDENT}.detail.rules`;
    const rules: string[] = [];
    if (g.contributionMode === 'FIXED') {
      rules.push(this.i18n.t(`${key}.modeFixed`, { amount: this.coins(g.fixedAmount ?? 0) }));
    } else {
      rules.push(this.i18n.t(`${key}.modeFree`));
      // The minimum and the cap share one line: both say how much a student can put in.
      const limits: string[] = [];
      if (g.minContribution) {
        limits.push(
          this.i18n.t(`${key}.minContribution`, { amount: this.coins(g.minContribution) }),
        );
      }
      if (g.maxPerStudent) {
        limits.push(this.i18n.t(`${key}.maxPerStudent`, { amount: this.coins(g.maxPerStudent) }));
      }
      if (limits.length) rules.push(limits.join(' '));
    }
    rules.push(this.i18n.t(`${key}.lastPaysRemainder`));
    rules.push(this.i18n.t(`${key}.noWithdraw`));
    const date = formatGoalDate(g.closesAt, this.format);
    rules.push(
      this.i18n.t(
        g.onFailure === 'FORFEIT' ? `${key}.onFailureForfeit` : `${key}.onFailureRefund`,
        {
          date,
        },
      ),
    );
    return rules;
  });
}
