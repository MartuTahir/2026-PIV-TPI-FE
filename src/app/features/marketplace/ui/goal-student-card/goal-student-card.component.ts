import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericProgress,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { GoalMyContribution, GoalSummary } from '../../data-access/course-goals-student.models';
import { GOAL_STATUS_TONE } from '../../data-access/goal-manage-display';
import { remainingTimeText } from '../../data-access/goal-remaining-time';
import { formatGoalDate } from '../../data-access/goal-student-display';

/**
 * Card of one collective goal in the student list (US-9481, Taiga #9567). It shows the
 * confirmed progress, the contributors count and the time left, never who contributed (D16).
 */
@Component({
  selector: 'app-goal-student-card',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericProgress,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <generic-card class="goal-card" padding="md">
      <article class="card-body" [attr.aria-labelledby]="titleId()">
        <div class="badges">
          <generic-badge [tone]="statusTone()">
            {{ 'marketplace.goals.student.status.' + goal().status | t }}
          </generic-badge>
          <generic-badge appearance="outline" tone="neutral">
            {{ 'marketplace.goals.student.benefitType.' + goal().benefitType | t }}
          </generic-badge>
          <generic-badge appearance="outline" tone="neutral">
            {{ 'marketplace.goals.student.mode.' + goal().contributionMode | t }}
          </generic-badge>
        </div>

        <generic-tooltip class="title-tip" [text]="goal().title" position="top">
          <h3 class="goal-title" [id]="titleId()">{{ goal().title }}</h3>
        </generic-tooltip>

        <div class="progress-block">
          <div class="progress-labels">
            <span class="coins-progress">
              <generic-icon name="coin" [size]="14" />
              {{
                'marketplace.goals.student.progress'
                  | t: { confirmed: goal().confirmedAmount, target: goal().targetAmount }
              }}
            </span>
            <span class="percent">{{ goal().progressPercent }}%</span>
          </div>
          <generic-progress
            [value]="goal().progressPercent"
            [max]="100"
            [label]="'marketplace.goals.student.progressLabel' | t"
            [valueText]="progressValueText()"
          />
        </div>

        <div class="meta-row">
          <span class="meta">
            <generic-icon name="users" [size]="14" />
            {{ 'marketplace.goals.student.contributors' | t: { count: goal().contributorsCount } }}
          </span>
          <span class="meta">
            <generic-icon name="clock" [size]="14" />
            {{ deadlineLabel() }}
          </span>
        </div>

        @if (contributionLabel(); as label) {
          <p class="my-contribution">
            <generic-icon name="coin" [size]="14" />
            {{ label }}
          </p>
        }

        <div class="card-actions">
          <a
            class="detail-link"
            genericButton
            variant="secondary"
            size="sm"
            [routerLink]="['/marketplace/course', courseId(), 'goals', goal().goalId]"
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
  private readonly i18n = inject(I18nPort);

  readonly courseId = input.required<string>();
  readonly goal = input.required<GoalSummary>();
  /**
   * The student's own contribution. tpi-market's list (`GoalSummaryDto`) does not send it
   * yet, so the line stays hidden instead of claiming the student never contributed.
   */
  readonly myContribution = input<GoalMyContribution | null>(null);

  readonly titleId = computed(() => `goal-student-card-${this.goal().goalId}`);
  readonly statusTone = computed(() => GOAL_STATUS_TONE[this.goal().status] ?? 'neutral');

  readonly progressValueText = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    return this.i18n.t('marketplace.goals.student.progressValue', {
      confirmed: g.confirmedAmount,
      target: g.targetAmount,
      percent: g.progressPercent,
    });
  });

  readonly contributionLabel = computed(() => {
    this.i18n.lang();
    const mine = this.myContribution();
    if (!mine || (mine.confirmedAmount === 0 && mine.pendingAmount === 0)) return null;
    return mine.pendingAmount > 0
      ? this.i18n.t('marketplace.goals.student.card.myContributionPending', {
          amount: mine.confirmedAmount,
          pending: mine.pendingAmount,
        })
      : this.i18n.t('marketplace.goals.student.card.myContribution', {
          amount: mine.confirmedAmount,
        });
  });

  readonly deadlineLabel = computed(() => {
    this.i18n.lang();
    const g = this.goal();
    const date = formatGoalDate(g.closesAt, this.i18n.locale());
    if (g.status !== 'OPEN') {
      return this.i18n.t('marketplace.goals.student.closedAt', { date });
    }
    const label = this.i18n.t('marketplace.goals.student.closesAt', { date });
    const remaining = remainingTimeText(g.remainingSeconds);
    return remaining ? `${label} · ${this.i18n.t(remaining.key, remaining.params)}` : label;
  });
}
