import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Renderer2,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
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
import { RegionalFormatService } from '../../../../core/format';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { GoalMyContribution, GoalSummary } from '../../data-access/course-goals-student.models';
import { GOAL_STATUS_TONE } from '../../data-access/goal-manage-display';
import { goalRemainingMs } from '../../data-access/goal-deadline';
import { remainingTimeText } from '../../data-access/goal-remaining-time';
import { formatGoalDate } from '../../data-access/goal-student-display';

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
        <!-- One line of tags: the ones that do not fit go into "…", shown on hover or focus. -->
        <div #badgeRow class="badges">
          @for (badge of shownBadges(); track badge.key) {
            <generic-badge [tone]="badge.tone" [appearance]="badge.appearance">
              {{ badge.label }}
            </generic-badge>
          }
          @if (hiddenBadges().length) {
            <span
              class="more-tags"
              (mouseenter)="moreOpen.set(true)"
              (mouseleave)="moreOpen.set(false)"
              (focusin)="moreOpen.set(true)"
              (focusout)="moreOpen.set(false)"
            >
              <!-- TODO(ui-kit): GenericTooltip takes only text; replace this trigger and panel once it takes projected content. -->
              <button
                type="button"
                genericButton
                variant="quiet"
                size="sm"
                class="more-trigger"
                [attr.aria-describedby]="moreId()"
              >
                <generic-badge appearance="outline" tone="neutral">
                  <span aria-hidden="true">…</span>
                  <span class="tpi-sr-only">
                    {{ 'marketplace.goals.student.card.moreTags' | t }}
                  </span>
                </generic-badge>
              </button>
              <span class="more-panel" role="tooltip" [id]="moreId()" [hidden]="!moreOpen()">
                <span class="more-box">
                  @for (badge of hiddenBadges(); track badge.key) {
                    <generic-badge [tone]="badge.tone" [appearance]="badge.appearance">
                      {{ badge.label }}
                    </generic-badge>
                  }
                </span>
              </span>
            </span>
          }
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
                  | t
                    : {
                        confirmed: coins(goal().confirmedAmount),
                        target: coins(goal().targetAmount),
                      }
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
  private readonly format = inject(RegionalFormatService);
  private readonly document = inject(DOCUMENT);
  private readonly renderer = inject(Renderer2);

  readonly courseId = input.required<string>();
  readonly goal = input.required<GoalSummary>();
  /**
   * The student's own contribution. tpi-market's list (`GoalSummaryDto`) does not send it
   * yet, so the line stays hidden instead of claiming the student never contributed.
   */
  readonly myContribution = input<GoalMyContribution | null>(null);

  readonly titleId = computed(() => `goal-student-card-${this.goal().goalId}`);
  readonly statusTone = computed(() => GOAL_STATUS_TONE[this.goal().status] ?? 'neutral');

  /** The tags of the goal, in the order they are dropped from the end when the line is short. */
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

  private readonly badgeRow = viewChild.required<ElementRef<HTMLElement>>('badgeRow');
  /** Width of the tags line; a new width starts again from every tag shown. */
  private readonly badgeRowWidth = signal(0);
  /** How many tags fit on the line; the rest go into "…". */
  private readonly shownCount = linkedSignal<unknown, number>({
    source: () => [this.badgeRowWidth(), this.badges()],
    computation: () => this.badges().length,
  });
  readonly shownBadges = computed(() => this.badges().slice(0, this.shownCount()));
  /** The tags left out, shown by "…"; empty when every tag fits. */
  readonly hiddenBadges = computed(() => this.badges().slice(this.shownCount()));
  /** Whether the tags left out are on screen: while "…" is hovered or focused. */
  readonly moreOpen = signal(false);
  readonly moreId = computed(() => `goal-student-card-more-${this.goal().goalId}`);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(([entry]) =>
        this.badgeRowWidth.set(Math.round(entry.contentRect.width)),
      );
      observer.observe(this.badgeRow().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // After each render: while the line runs past the card, one more tag goes into "…".
    afterRenderEffect(() => {
      this.badgeRowWidth();
      const shown = this.shownCount();
      const row = this.badgeRow().nativeElement;
      // Keep the status visible: it is the primary state, even on the narrowest cards.
      if (shown > 1 && row.scrollWidth > row.clientWidth + 1) this.shownCount.set(shown - 1);
    });
    effect(onCleanup => {
      if (!this.moreOpen()) return;
      const unlisten = this.renderer.listen(this.document, 'keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape') this.moreOpen.set(false);
      });
      onCleanup(unlisten);
    });
  }

  /** A coin amount grouped by thousands in the active language ("10.000"). */
  coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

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
    const date = formatGoalDate(g.closesAt, this.format);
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
