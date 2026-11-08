import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericItemIcon,
  GenericProgress,
  ItemKind,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalSummary } from '../../data-access/course-goals-manage.models';
import { goalDeadlineState, goalOverTargetPercent } from '../../data-access/goal-deadline';
import {
  GOAL_STATUS_TONE,
  goalActionsFor,
  goalClosingDate,
} from '../../data-access/goal-manage-display';
import { goalRemainingTimeText } from '../../data-access/goal-remaining-time';
import { itemIconOf } from '../../data-access/item-icon';

import { injectManageMarketLink } from '../../data-access/manage-market-link';

/**
 * Presentational card representing a single collective goal in the course listing (US-9480).
 */
@Component({
  selector: 'app-goal-card',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    TPipe,
  ],
  template: `
    <generic-card [attr.data-status]="goal().status">
      <div class="goal-card">
        <div class="card-header">
          <div class="badges">
            <generic-badge size="sm" [tone]="statusTone()">
              {{ 'marketplace.goals.manage.status.' + goal().status | t }}
            </generic-badge>
            @switch (deadlineState()) {
              @case ('CLOSING_SOON') {
                <generic-badge size="sm" tone="gold">
                  {{ 'marketplace.goals.manage.deadline.closingSoon' | t }}
                </generic-badge>
              }
              @case ('CLOSING') {
                <generic-badge
                  size="sm"
                  tone="gold"
                  [explanation]="'marketplace.goals.manage.deadline.closingHint' | t"
                >
                  {{ 'marketplace.goals.manage.deadline.closing' | t }}
                </generic-badge>
              }
            }
            @if (overTargetPercent() !== null) {
              <generic-badge
                size="sm"
                tone="success"
                [explanation]="'marketplace.goals.manage.overTarget.hint' | t"
              >
                {{ 'marketplace.goals.manage.overTarget.label' | t }}
              </generic-badge>
            }
          </div>

          <a class="goal-title-link" [routerLink]="link(courseId(), 'goals', goal().goalId)">
            @if (rewardKind(); as kind) {
              <generic-item-icon
                class="goal-icon"
                [kind]="kind"
                [tier]="rewardIcon().shape"
                [variant]="rewardIcon().variant"
                [size]="40"
              />
            } @else {
              <generic-icon class="goal-icon" name="bag" [size]="40" />
            }
            <!-- ui-review: a long title is cut to two lines; the hover shows it whole and the heading keeps it for screen readers -->
            <h2 class="goal-title" [attr.title]="goal().title">{{ goal().title }}</h2>
          </a>
          <!-- Benefit and mode are secondary in the preview: one muted line instead of two more chips. -->
          <p class="goal-kind">
            {{ 'marketplace.goals.manage.benefitType.' + goal().benefitType | t }} ·
            {{
              'marketplace.goals.manage.goalDetails.mode' +
                (goal().contributionMode === 'FREE' ? 'Free' : 'Fixed') | t
            }}
          </p>
        </div>

        <div class="progress-block">
          <div class="progress-labels">
            <span class="coins-progress">
              <generic-item-icon kind="coin" [size]="14" aria-hidden="true" />
              <strong>{{ coins(goal().confirmedAmount) }}</strong>
              / {{ coins(goal().targetAmount) }}
            </span>
            <span class="percent">{{ displayPercent() }}%</span>
          </div>
          <generic-progress
            [value]="displayPercent()"
            [max]="100"
            [tone]="overTargetPercent() === null ? 'gold' : 'success'"
            [label]="'marketplace.goals.progress.label' | t"
            [valueText]="displayPercent() + '%'"
          />
        </div>

        <div class="meta-row">
          <span class="contributors">
            <generic-icon name="users" [size]="14" />
            {{ 'marketplace.goals.manage.facts.contributors' | t }}:
            <strong>{{ goal().contributorsCount }}</strong>
          </span>

          <span class="deadline">
            <generic-icon name="clock" [size]="14" />
            {{ deadlineDate() }}
            @if (remainingLabel(); as remaining) {
              <span class="deadline-remaining">({{ remaining }})</span>
            }
          </span>
        </div>

        <div class="card-actions">
          @for (action of actions(); track action) {
            @switch (action) {
              @case ('viewDetail') {
                <a
                  class="detail-link"
                  genericButton
                  variant="secondary"
                  size="sm"
                  [routerLink]="link(courseId(), 'goals', goal().goalId)"
                >
                  {{ 'marketplace.goals.manage.actions.viewDetail' | t }}
                </a>
              }
              @case ('publish') {
                <generic-button
                  variant="primary"
                  size="sm"
                  [disabled]="busy()"
                  (click)="request('publish', goal().goalId)"
                >
                  {{
                    (running() === 'publish'
                      ? 'marketplace.goals.manage.actions.publishing'
                      : 'marketplace.goals.manage.actions.publish'
                    ) | t
                  }}
                </generic-button>
              }
              @case ('edit') {
                <a
                  genericButton
                  variant="ghost"
                  size="sm"
                  [routerLink]="link(courseId(), 'goals', goal().goalId, 'edit')"
                >
                  {{ 'marketplace.goals.manage.actions.edit' | t }}
                </a>
              }
              @case ('discardDraft') {
                <generic-button
                  variant="danger"
                  size="sm"
                  [disabled]="busy()"
                  (click)="request('discard', goal().goalId)"
                >
                  {{
                    (running() === 'discard'
                      ? 'marketplace.goals.manage.actions.discarding'
                      : 'marketplace.goals.manage.actions.discardDraft'
                    ) | t
                  }}
                </generic-button>
              }
              @case ('cancel') {
                <!-- ui-review: cancelling a goal cannot be undone and opens a confirmation first -->
                <generic-button
                  variant="danger"
                  size="sm"
                  [disabled]="busy()"
                  (click)="request('cancel', goal().goalId)"
                >
                  {{
                    (running() === 'cancel'
                      ? 'marketplace.goals.manage.actions.cancelling'
                      : 'marketplace.goals.manage.actions.cancel'
                    ) | t
                  }}
                </generic-button>
              }
            }
          }
        </div>
      </div>
    </generic-card>
  `,
  styleUrl: './goal-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();
  readonly goal = input.required<GoalSummary>();
  readonly readOnly = input(false);
  readonly busy = input(false);
  /** Clock the closing state is resolved against; the page ticks it so the card updates on its own. */
  readonly now = input(new Date());

  readonly publish = output<number>();
  readonly cancelGoal = output<number>();
  readonly discard = output<number>();

  /** Last action asked from this card: while the card is busy, its button shows the busy text. */
  private readonly requested = signal<'publish' | 'discard' | 'cancel' | null>(null);
  protected readonly running = computed(() => (this.busy() ? this.requested() : null));

  /** @param action the button pressed @param goalId the goal of this card */
  protected request(action: 'publish' | 'discard' | 'cancel', goalId: number): void {
    this.requested.set(action);
    if (action === 'publish') this.publish.emit(goalId);
    else if (action === 'discard') this.discard.emit(goalId);
    else this.cancelGoal.emit(goalId);
  }

  readonly statusTone = computed(() => GOAL_STATUS_TONE[this.goal().status] ?? 'neutral');

  // Older list responses omit the reward snapshot: the card then shows the generic icon instead
  // of asking for each goal's detail (one request per card).
  private readonly rewardItem = computed(() =>
    this.goal().rewardItem?.itemType ? this.goal().rewardItem : undefined,
  );

  readonly rewardKind = computed<ItemKind | null>(() => {
    // Same art as the list view (GOAL_BENEFIT_ART): an external benefit is a trophy, not a chest.
    if (this.goal().benefitType !== 'ITEM') return 'trophy';
    const type = this.rewardItem()?.itemType;
    switch (type) {
      case 'SHIELD':
        return 'shield';
      case 'LIFE':
        return 'heart';
      case 'BOOST_XP':
        return 'xp-boost';
      case 'BOOST_COINS':
        return 'coins-boost';
      default:
        return null;
    }
  });

  readonly rewardIcon = computed(() => {
    const g = this.goal();
    const item = g.benefitType === 'ITEM' ? this.rewardItem() : undefined;
    return itemIconOf(item?.itemType, item, item?.configuration);
  });

  readonly deadlineState = computed(() => goalDeadlineState(this.goal(), this.now()));

  readonly overTargetPercent = computed(() => goalOverTargetPercent(this.goal()));

  /** The real percentage once the target is passed; tpi-market caps `progressPercent` at 100. */
  readonly displayPercent = computed(() => this.overTargetPercent() ?? this.goal().progressPercent);

  readonly actions = computed(() => goalActionsFor(this.goal().status, this.readOnly()));

  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly deadlineDate = computed(() => {
    this.i18n.lang();
    return goalClosingDate(this.i18n, this.format, this.goal().closesAt);
  });

  /** Time left of an OPEN goal on the page clock, with the same wording as the detail page. */
  readonly remainingLabel = computed(() => {
    this.i18n.lang();
    const remaining = goalRemainingTimeText(this.goal(), this.now());
    return remaining ? this.i18n.t(remaining.key, remaining.params) : null;
  });
}
