import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  AttemptFacts,
  AttemptSettlementStep,
  AttemptVerdict,
  motorDateTime,
} from '../../data-access/attempt-settlement.service';
import { AttemptItemsView, durationParts } from '../../data-access/attempt-summary';
import { formatInScale, gradeScaleOf } from '../../data-access/grade-scale';
import { AttemptResult } from '../../data-access/student-attempt.models';
import { AttemptRewardComponent } from '../attempt-reward/attempt-reward.component';
import { ResultSummaryComponent } from '../../../practical-review/ui/result-summary/result-summary.component';

/**
 * How the delivered attempt went (HU62): once it is graded, one card with three areas. On the left
 * is the attempt (verdict, grade, right answers, when it was delivered, how long it took and its
 * number); in the middle what it earned or cost (lives, coins, XP), and on the right the items it
 * consumed, both drawn by `app-attempt-reward`. On a narrow screen they stack in that order. Under
 * the card, "Ver mis respuestas" and whatever the page projects. The detail per question is not
 * here: the student asks for it with "Ver mis respuestas". Presentational: the page gives it the
 * result, the settlement step and the items already loaded.
 */
@Component({
  selector: 'app-attempt-summary',
  imports: [
    AppDateTimePipe,
    AttemptRewardComponent,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericIcon,
    ResultSummaryComponent,
    TPipe,
  ],
  template: `
    @if (result().status === 'GRADED') {
      <generic-card class="summary" padding="md" [fill]="true">
        <div class="summary-content">
          <div class="head">
            <h2 class="title">{{ 'attemptResult.result' | t }}</h2>
            @if (verdict(); as current) {
              <generic-badge
                [tone]="current === 'passed' ? 'success' : 'danger'"
                appearance="soft"
                size="md"
              >
                <generic-icon [name]="current === 'passed' ? 'check' : 'close'" [size]="16" />
                {{ 'attemptResult.verdict.' + current | t }}
              </generic-badge>
            }
          </div>
          <div class="columns">
            <section class="column attempt" [attr.aria-label]="'attemptResult.attempt.title' | t">
              <p class="grade">
                <!-- One text node after the label keeps its space: between two elements it would be dropped. -->
                <strong>
                  <span class="label">{{ 'practicalReview.metrics.original.label' | t }}:</span>
                  {{ gradeLabel().obtained }}
                </strong>
                {{ 'attemptResult.gradeOutOf' | t: { scale: gradeLabel().scale } }}
              </p>
              @if (total() > 0) {
                <p class="line">
                  {{
                    (total() === 1 ? 'attemptResult.correctOne' : 'attemptResult.correctMany')
                      | t: { correct: correctCount(), total: total(), percent: correctPercent() }
                  }}
                </p>
              }
              @if (durationLabel(); as duration) {
                <p class="line time">
                  <strong class="label">{{ 'attemptResult.attempt.duration' | t }}</strong>
                  {{ duration }}
                  @if (limitLabel(); as limit) {
                    {{ 'attemptResult.summary.ofLimit' | t: { limit: limit } }}
                  }
                </p>
              }
              @if (result().manuallyAdjusted) {
                <p>
                  <generic-badge tone="gold" appearance="soft" size="sm">
                    {{ 'attemptResult.manuallyAdjusted' | t }}
                  </generic-badge>
                </p>
              }
              <!-- Apart from the grade: which attempt it was and when it was delivered, the date last. -->
              <ul class="facts">
                @if (attemptNumber(); as position) {
                  <li>{{ 'attemptResult.attempt.number' | t: { number: position } }}</li>
                }
                @if (deliveredAt(); as at) {
                  <li>
                    {{ 'attemptResult.attempt.deliveredAt' | t: { date: (at | appDateTime) } }}
                  </li>
                }
              </ul>
            </section>
            @if (reward()) {
              <app-attempt-reward
                class="column earned"
                [step]="reward()"
                [items]="items()"
                [itemsLoading]="itemsLoading()"
                [showSharedBar]="false"
              />
            }
          </div>
          @if (reward(); as current) {
            @if (
              animationActive() &&
              current.kind === 'settled' &&
              current.experienceBreakdown &&
              canUseSharedBar(current.experienceBreakdown)
            ) {
              <app-result-summary
                [barOnly]="true"
<<<<<<< HEAD
=======
                [criteriaInteractive]="true"
>>>>>>> origin/develop
                [experience]="current.xp ?? null"
                [experienceBreakdown]="current.experienceBreakdown"
                [textAnimationActive]="animationActive()"
                [textAnimationKey]="'theoretical-result'"
<<<<<<< HEAD
=======
                (reviewRequested)="viewAnswers.emit()"
>>>>>>> origin/develop
              />
            }
          }
        </div>
      </generic-card>
    }
    <div class="actions">
      @if (result().items.length > 0) {
        <generic-button variant="primary" (click)="viewAnswers.emit()">
          {{ 'theoretical.attempt.result.viewAnswers' | t }}
        </generic-button>
      }
      <ng-content />
    </div>
  `,
  styles: [
    `
      /* The card is the main content: it takes the height the page leaves it. */
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--space-4);
        min-width: 0;
      }

      .summary {
        flex: 1 1 auto;
      }

      .summary-content {
        display: grid;
        gap: var(--space-5);
        padding: var(--space-5) var(--space-6);
        min-width: 0;
      }

      /* "Resultado" and the verdict badge, on one line. */
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        /* 1.75rem: no token between space-5 and space-6, so they are added. */
        margin: 0;
      }

      .title {
        margin: 0;
        font-size: var(--fs-h2);
      }

      /*
       * The attempt on the left; on the right the rewards, which take twice the room because they
       * hold two columns of their own (resources and consumed items). On a narrow screen the
       * attempt comes first and the rewards below it.
       */
      .columns {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        align-items: start;
        /* 5rem: the scale ends at space-7, so two tokens are added. */
        gap: var(--space-7);
      }

      @media (width <= 40rem) {
        .summary-content {
          padding: var(--space-4);
        }
      }

      @media (width >= 60rem) {
        .columns {
          grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
        }
      }

      .column {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      /* The grade stands out; the right answers, the time and the facts share the body size. */
      .grade {
        margin: 0 0 var(--space-3);
        font-size: var(--fs-body);
      }

      .line {
        margin: 0;
        font-size: var(--fs-body);
      }

      /*
       * "Tu nota:" and "Tiempo:" a little apart from their value: the arcade's display font draws
       * a narrow space, and the label and the value read as one word without it.
       */
      .label {
        margin-inline-end: var(--space-1);
      }

      /* The time a little apart from the right answers, bigger than them and smaller than the grade. */
      .time {
        margin-block-start: var(--space-3);
        font-size: var(--fs-body);
      }

      /* A part of its own: the attempt number and the delivery date, apart from the grade. */
      .facts {
        display: grid;
        gap: var(--space-1);
        /* 3.5rem: the scale ends at space-7, so two tokens are added. */
        margin: var(--space-2) 0 0;
        font-size: var(--fs-body);
        padding: 0;
        list-style: none;
      }

      /*
       * "Ver mis respuestas" under the card, and what the page adds beside it, on the bottom edge
       * when the page leaves the summary more room than it needs.
       */
      .actions {
        margin-block-start: auto;
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: var(--space-3);
      }

      .actions:empty {
        display: none;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptSummaryComponent {
  private readonly i18n = inject(I18nPort);

  protected canUseSharedBar(
    breakdown: NonNullable<
      Extract<AttemptSettlementStep, { kind: 'settled' }>['experienceBreakdown']
    >,
  ): boolean {
    return (
      breakdown.rows.some(row => row.xpAwarded > 0) &&
      breakdown.modifiers.every(
        modifier =>
          modifier.bonusXp === 0 ||
          ['ITEM_XP_BOOST', 'DAILY_STREAK_BOOST', 'CHALLENGE_STREAK_BOOST'].includes(modifier.type),
      )
    );
  }

  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /** What the delivery changed in the account and what Motor said; null shows no rewards area. */
  readonly reward = input<AttemptSettlementStep | null>(null);

  /** The items the attempt consumed; null when their summary could not be read. */
  readonly items = input<AttemptItemsView | null>(null);

  /** The summary of the items is still being read. */
  readonly itemsLoading = input(false);
  readonly animationActive = input(true);

  /** "Ver mis respuestas". */
  readonly viewAnswers = output<void>();

  /** The scale of the content: the grade arrives on 100 (HU71). */
  private readonly scale = computed(() => gradeScaleOf(this.result().gradeScale));

  /** How many questions were graded. */
  readonly total = computed(() => this.result().items.length);

  /**
   * The grade in the scale of the content, with two decimals, and the top of that scale: "7,50" of
   * "10". It is a grade, not points: the points of each question are in "Ver mis respuestas".
   */
  readonly gradeLabel = computed(() => ({
    obtained: formatInScale(this.result().grade ?? 0, this.scale(), this.i18n.locale()),
    scale: this.scale(),
  }));

  /** How many questions got every point. */
  readonly correctCount = computed(
    () =>
      this.result().items.filter(
        item =>
          item.pointsObtained !== null &&
          item.pointsPossible > 0 &&
          item.pointsObtained >= item.pointsPossible,
      ).length,
  );

  /** The share of questions with every point, as a whole percent. */
  readonly correctPercent = computed(() =>
    this.total() > 0 ? Math.round((this.correctCount() / this.total()) * 100) : 0,
  );

  /** What Motor said about the attempt, when the settlement already knows it. */
  private readonly facts = computed<AttemptFacts | null>(() => {
    const step = this.reward();
    return step?.kind === 'settled' || step?.kind === 'nothing' || step?.kind === 'timeout'
      ? (step.facts ?? null)
      : null;
  });

  /**
   * How it ended, from Motor's verdict; null draws no badge. An unknown verdict is told to nobody:
   * it must not read as failed, so the grade speaks alone.
   */
  readonly verdict = computed<Exclude<AttemptVerdict, 'unknown'> | null>(() => {
    const step = this.reward();
    const verdict =
      step?.kind === 'settled' || step?.kind === 'nothing' || step?.kind === 'timeout'
        ? step.verdict
        : undefined;
    return verdict === 'passed' || verdict === 'failed' ? verdict : null;
  });

  /** Position among the student's attempts; null for recovery and LLM attempts. */
  readonly attemptNumber = computed(() => this.facts()?.attemptNumber ?? null);

  /**
   * When the student delivered: the result's time, which carries its zone, or else Motor's, which
   * carries none and is read as Buenos Aires time.
   */
  readonly deliveredAt = computed(
    () => this.result().submittedAt ?? motorDateTime(this.facts()?.submittedAt),
  );

  /** How long it took, written out in the active language; null when Motor did not say. */
  readonly durationLabel = computed(() => this.format(this.facts()?.durationSeconds));

  /**
   * How long the attempt allowed, written the same way, after the time: "de 20 min". Null
   * without a time limit or without a time to put it after, so the time speaks alone.
   */
  readonly limitLabel = computed(() =>
    this.durationLabel() ? this.formatLimit(this.facts()?.limitSeconds) : null,
  );

  /**
   * A stretch of time written out in the active language.
   * @param seconds the stretch, in seconds
   * @returns the text, or null when there is no stretch to write
   */
  private formatLimit(seconds: number | null | undefined): string | null {
    this.i18n.lang();
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
    const totalMinutes = Math.ceil(seconds / 60);
    return this.i18n.t(
      totalMinutes >= 60
        ? 'attemptResult.attempt.durationFormat.hm'
        : 'attemptResult.attempt.durationFormat.m',
      {
        hours: Math.floor(totalMinutes / 60),
        minutes: totalMinutes % 60,
      },
    );
  }

  private format(seconds: number | null | undefined): string | null {
    this.i18n.lang();
    const parts = durationParts(seconds);
    if (!parts) return null;
    const kind = parts.hours > 0 ? 'hms' : parts.minutes > 0 ? 'ms' : 's';
    return this.i18n.t(`attemptResult.attempt.durationFormat.${kind}`, { ...parts });
  }
}
