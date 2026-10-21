import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericProgress,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalStatus, GoalSummary } from '../../data-access/course-goals-manage.models';
import { goalDeadlineState, goalOverTargetPercent } from '../../data-access/goal-deadline';
import { goalRemainingTimeText } from '../../data-access/goal-remaining-time';
import { parseMarketDateTime } from '../../data-access/offer-publication';

/** Tone mapping for goal lifecycle status badges. */
export const GOAL_STATUS_TONE: Record<
  GoalStatus,
  'primary' | 'secondary' | 'success' | 'danger' | 'gold' | 'neutral'
> = {
  DRAFT: 'neutral',
  OPEN: 'primary',
  SETTLING: 'gold',
  FUNDED: 'success',
  FORFEITING: 'gold',
  FAILED: 'danger',
  CANCELLED: 'neutral',
};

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
    GenericProgress,
    TPipe,
  ],
  template: `
    <generic-card [attr.data-status]="goal().status">
      <div class="goal-card">
        <div class="card-header">
          <div class="badges">
            <generic-badge [tone]="statusTone()">
              {{ 'marketplace.goals.manage.status.' + goal().status | t }}
            </generic-badge>
            @switch (deadlineState()) {
              @case ('CLOSING_SOON') {
                <generic-badge tone="gold">
                  {{ 'marketplace.goals.manage.deadline.closingSoon' | t }}
                </generic-badge>
              }
              @case ('CLOSING') {
                <generic-badge
                  tone="gold"
                  [explanation]="'marketplace.goals.manage.deadline.closingHint' | t"
                >
                  {{ 'marketplace.goals.manage.deadline.closing' | t }}
                </generic-badge>
              }
            }
            @if (overTargetPercent() !== null) {
              <generic-badge
                tone="success"
                [explanation]="'marketplace.goals.manage.overTarget.hint' | t"
              >
                {{ 'marketplace.goals.manage.overTarget.label' | t }}
              </generic-badge>
            }
            <generic-badge appearance="outline" tone="neutral">
              {{ 'marketplace.goals.manage.benefitType.' + goal().benefitType | t }}
            </generic-badge>
            <generic-badge appearance="outline" tone="neutral">
              {{
                'marketplace.goals.manage.goalDetails.mode' +
                  (goal().contributionMode === 'FREE' ? 'Free' : 'Fixed') | t
              }}
            </generic-badge>
          </div>

          <a
            class="goal-title-link"
            [routerLink]="['/marketplace/manage', courseId(), 'goals', goal().goalId]"
          >
            <h2 class="goal-title">{{ goal().title }}</h2>
          </a>
        </div>

        <div class="progress-block">
          <div class="progress-labels">
            <span class="coins-progress">
              <generic-icon name="coin" [size]="14" />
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
            {{ 'marketplace.goals.manage.table.contributors' | t }}:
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
          <a
            class="detail-link"
            genericButton
            variant="secondary"
            size="sm"
            [routerLink]="['/marketplace/manage', courseId(), 'goals', goal().goalId]"
          >
            {{ 'marketplace.goals.manage.actions.viewDetail' | t }}
          </a>

          @if (!readOnly()) {
            @if (goal().status === 'DRAFT') {
              <generic-button
                variant="primary"
                size="sm"
                [disabled]="busy()"
                (click)="publish.emit(goal().goalId)"
              >
                {{ 'marketplace.goals.manage.actions.publish' | t }}
              </generic-button>

              <a
                genericButton
                variant="ghost"
                size="sm"
                [routerLink]="['/marketplace/manage', courseId(), 'goals', goal().goalId, 'edit']"
              >
                {{ 'marketplace.goals.manage.actions.edit' | t }}
              </a>

              <generic-button
                variant="danger"
                size="sm"
                [disabled]="busy()"
                (click)="discard.emit(goal().goalId)"
              >
                {{ 'marketplace.goals.manage.actions.discardDraft' | t }}
              </generic-button>
            } @else if (goal().status === 'OPEN') {
              <a
                genericButton
                variant="ghost"
                size="sm"
                [routerLink]="['/marketplace/manage', courseId(), 'goals', goal().goalId, 'edit']"
              >
                {{ 'marketplace.goals.manage.actions.edit' | t }}
              </a>

              <!-- ui-review: cancelling a goal cannot be undone and opens a confirmation first -->
              <generic-button
                variant="danger"
                size="sm"
                [disabled]="busy()"
                (click)="cancelGoal.emit(goal().goalId)"
              >
                {{ 'marketplace.goals.manage.actions.cancel' | t }}
              </generic-button>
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

  readonly courseId = input.required<string>();
  readonly goal = input.required<GoalSummary>();
  readonly readOnly = input(false);
  readonly busy = input(false);
  /** Clock the closing state is resolved against; the page ticks it so the card updates on its own. */
  readonly now = input(new Date());

  readonly publish = output<number>();
  readonly cancelGoal = output<number>();
  readonly discard = output<number>();

  readonly statusTone = computed(() => GOAL_STATUS_TONE[this.goal().status] ?? 'neutral');

  readonly deadlineState = computed(() => goalDeadlineState(this.goal(), this.now()));

  readonly overTargetPercent = computed(() => goalOverTargetPercent(this.goal()));

  /** The real percentage once the target is passed; tpi-market caps `progressPercent` at 100. */
  readonly displayPercent = computed(() => this.overTargetPercent() ?? this.goal().progressPercent);

  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  readonly deadlineDate = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    const date = parseMarketDateTime(g.closesAt);
    return date
      ? date.toLocaleDateString(this.i18n.locale(), {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : g.closesAt;
  });

  /** Time left of an OPEN goal on the page clock, with the same wording as the detail page. */
  readonly remainingLabel = computed(() => {
    this.i18n.lang();
    const remaining = goalRemainingTimeText(this.goal(), this.now());
    return remaining ? this.i18n.t(remaining.key, remaining.params) : null;
  });
}
