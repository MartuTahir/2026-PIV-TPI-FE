import { injectStudentMarketLink } from '../../data-access/student-market-link';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericIcon,
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericItemIcon,
  GenericProgress,
  ItemKind,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { itemIconOf } from '../../data-access/item-icon';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalMyContribution, GoalSummary } from '../../data-access/course-goals-student.models';
import { GOAL_STATUS_TONE } from '../../data-access/goal-manage-display';
import { goalRemainingMs } from '../../data-access/goal-deadline';
import { remainingTimeText } from '../../data-access/goal-remaining-time';

/** One tag of the card. */
interface CardBadge {
  key: string;
  label: string;
  tone: (typeof GOAL_STATUS_TONE)[keyof typeof GOAL_STATUS_TONE];
  appearance: 'soft' | 'outline';
}

/**
 * Card of one collective goal in the student list (US-9481, Taiga #9567). It shows the
 * confirmed progress and the time left, never who contributed (D16).
 */
@Component({
  selector: 'app-goal-student-card',
  imports: [
    GenericIcon,
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericItemIcon,
    GenericProgress,
    TPipe,
  ],
  template: `
    <generic-card class="goal-card" padding="none">
      <article class="card-body" [attr.aria-labelledby]="titleId()">
        <header class="card-heading">
          @for (badge of badges().slice(0, 1); track badge.key) {
            <generic-badge class="status" [tone]="badge.tone" [appearance]="badge.appearance">
              {{ badge.label }}
            </generic-badge>
          }
          <h3 class="goal-title" [id]="titleId()">{{ goal().title }}</h3>
          <div class="badges">
            @for (badge of badges().slice(1); track badge.key) {
              <generic-badge [tone]="badge.tone" [appearance]="badge.appearance">
                {{ badge.label }}
              </generic-badge>
            }
          </div>
        </header>
        <div class="reward-preview">
          <div class="reward-art">
            <generic-item-icon
              [kind]="rewardKind()"
              [tier]="rewardIcon().shape"
              [variant]="rewardIcon().variant"
              [size]="48"
              [label]="rewardName()"
            />
          </div>
          <div class="reward-copy">
            <p class="reward-label">{{ 'marketplace.goals.student.card.rewardLabel' | t }}</p>
            <p class="reward-name">{{ rewardName() }}</p>
            @if (rewardDescription(); as description) {
              <p class="reward-description">{{ description }}</p>
            }
          </div>
        </div>
        <div class="progress-block">
          <div class="progress-labels">
            <span class="coins-progress">
              <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
              {{
                'marketplace.goals.student.card.compactProgress'
                  | t
                    : {
                        confirmed: coins(goal().confirmedAmount),
                        target: coins(goal().targetAmount),
                      }
              }}
            </span>
            <span class="percent">{{ goal().progressPercent }} %</span>
          </div>
          <generic-progress
            tone="gold"
            size="sm"
            [value]="goal().progressPercent"
            [max]="100"
            [label]="'marketplace.goals.student.progressLabel' | t"
            [valueText]="progressValueText()"
          />
          <p class="remaining-coins">
            <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
            {{ remainingCoinsLabel() }}
          </p>
        </div>

        <div class="meta-row">
          <span class="meta">
            <generic-icon name="clock" [size]="14" />
            {{ deadlineLabel() }}
          </span>
        </div>

        @if (contributionLabel(); as label) {
          <p class="my-contribution">
            <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
            {{ label }}
          </p>
        }

        <div class="card-actions">
          <a
            class="detail-link"
            genericButton
            variant="secondary"
            size="md"
            [routerLink]="marketLink(courseId(), 'goals', goal().goalId)"
            [attr.aria-label]="
              'marketplace.goals.student.card.viewDetailFor' | t: { title: goal().title }
            "
          >
            {{ 'marketplace.goals.student.card.viewDetail' | t }}
          </a>
        </div>
      </article>
    </generic-card>
  `,
  styleUrl: './goal-student-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalStudentCardComponent {
  readonly marketLink = injectStudentMarketLink();
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  readonly goal = input.required<GoalSummary>();
  readonly offers = input<readonly MarketplaceOffer[]>([]);
  /**
   * The student's own contribution. tpi-market's list (`GoalSummaryDto`) does not send it
   * yet, so the line stays hidden instead of claiming the student never contributed.
   */
  readonly myContribution = input<GoalMyContribution | null>(null);

  readonly titleId = computed(() => `goal-student-card-${this.goal().goalId}`);
  readonly statusTone = computed(() => GOAL_STATUS_TONE[this.goal().status] ?? 'neutral');

  /** Status first, followed by the secondary benefit and contribution tags. */
  readonly badges = computed<CardBadge[]>(() => {
    this.i18n.lang();
    const g = this.goal();
    const t = (key: string): string => this.i18n.t(`marketplace.goals.student.${key}`);
    return [
      {
        key: 'status',
        label: t(`status.${g.status}`),
        tone: this.statusTone(),
        appearance: 'soft',
      },
      {
        key: 'benefit',
        label: t(`benefitType.${g.benefitType}`),
        tone: 'neutral',
        appearance: 'outline',
      },
      {
        key: 'mode',
        label: t(`mode.${g.contributionMode}`),
        tone: 'neutral',
        appearance: 'outline',
      },
    ];
  });

  // Older list responses omit the reward; the student detail exposes its source offer.
  private readonly detail = inject(CourseGoalsStudentService).get(
    () => this.courseId(),
    () => {
      const goal = this.goal();
      return goal.benefitType === 'ITEM' &&
        (!goal.rewardItem?.itemType || !goal.rewardItem?.customName)
        ? goal.goalId
        : undefined;
    },
  );
  private readonly rewardItem = computed(() => {
    const detail = this.detail.hasValue() ? this.detail.value() : undefined;
    const snapshot = detail?.goalId === this.goal().goalId ? detail.rewardItem : undefined;
    const summary = this.goal().rewardItem;
    return snapshot || summary ? { ...snapshot, ...summary } : undefined;
  });
  private readonly sourceOffer = computed(() => {
    const item = this.rewardItem();
    return this.goal().benefitType === 'ITEM' && item?.sourceOfferId != null
      ? this.offers().find(offer => offer.id === item.sourceOfferId)
      : undefined;
  });
  readonly rewardIcon = computed(() => {
    const source = this.sourceOffer() ?? this.rewardItem();
    return itemIconOf(source?.itemType, source, source?.configuration);
  });
  readonly rewardName = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    const name = (
      g.benefitType === 'ITEM'
        ? (this.sourceOffer()?.name ?? this.rewardItem()?.customName)
        : g.externalBenefit?.title
    )?.trim();
    if (name?.length) return name;
    return this.i18n.t('marketplace.goals.student.card.rewardFallback');
  });
  readonly rewardKind = computed<ItemKind>(() => {
    const g = this.goal();
    const type =
      g.benefitType === 'ITEM' ? (this.sourceOffer() ?? this.rewardItem())?.itemType : undefined;
    if (type === 'LIFE') return 'heart';
    if (type === 'SHIELD') return 'shield';
    if (type === 'BOOST_XP') return 'xp-boost';
    if (type === 'BOOST_COINS') return 'coins-boost';
    return 'chest';
  });
  readonly rewardDescription = computed(() => {
    const g = this.goal();
    return (
      g.benefitType === 'ITEM'
        ? (this.sourceOffer()?.description ?? this.rewardItem()?.customDescription)
        : g.externalBenefit?.description
    )?.trim();
  });

  /** A coin amount grouped by thousands in the active language ("10.000"). */
  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly remainingCoinsLabel = computed(() => {
    this.i18n.lang();
    const goal = this.goal();
    return this.i18n.t('marketplace.goals.student.card.remainingCoins', {
      amount: this.coins(Math.max(0, goal.targetAmount - goal.confirmedAmount)),
    });
  });

  readonly progressValueText = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    return this.i18n.t('marketplace.goals.student.progressValue', {
      confirmed: this.coins(g.confirmedAmount),
      target: this.coins(g.targetAmount),
      percent: g.progressPercent,
    });
  });

  readonly contributionLabel = computed(() => {
    this.i18n.lang();
    const mine = this.myContribution();
    if (!mine || (mine.confirmedAmount === 0 && mine.pendingAmount === 0)) return null;
    return mine.pendingAmount > 0
      ? this.i18n.t('marketplace.goals.student.card.myContributionPending', {
          amount: this.coins(mine.confirmedAmount),
          pending: this.coins(mine.pendingAmount),
        })
      : this.i18n.t('marketplace.goals.student.card.myContribution', {
          amount: this.coins(mine.confirmedAmount),
        });
  });

  readonly deadlineLabel = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    const closingDate = new Date(g.closesAt);
    const date = Number.isNaN(closingDate.getTime())
      ? g.closesAt
      : closingDate.toLocaleDateString(this.i18n.locale(), { dateStyle: 'medium' });
    if (g.status !== 'OPEN') {
      // A goal cancelled or funded before its date never closed on that day.
      const left = goalRemainingMs(g);
      if (left !== undefined && left > 0) {
        return this.i18n.t(
          g.status === 'CANCELLED'
            ? 'marketplace.goals.student.cancelledEarly'
            : 'marketplace.goals.student.endedEarly',
        );
      }
      return this.i18n.t('marketplace.goals.student.closedAt', { date });
    }
    const label = this.i18n.t('marketplace.goals.student.closesAt', { date });
    const remaining = remainingTimeText(g.remainingSeconds);
    return remaining ? `${label} · ${this.i18n.t(remaining.key, remaining.params)}` : label;
  });
}
