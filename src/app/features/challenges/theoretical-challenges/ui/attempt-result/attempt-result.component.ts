import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericCard,
  GenericIcon,
  GenericStatusTone,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { gradeScaleOf, formatInScale } from '../../data-access/grade-scale';
import { AttemptFacts, AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { durationParts } from '../../data-access/attempt-summary';
import {
  AttemptResult,
  AttemptResultStatus,
  StudentContent,
  engineClosesAtTimeUp,
} from '../../data-access/student-attempt.models';
import { AttemptRewardComponent } from '../attempt-reward/attempt-reward.component';

/** Tone of the notice of each state without a grade (CA3). `OPEN` and `GRADED` show none. */
const NOTICE_TONES: Readonly<Partial<Record<AttemptResultStatus, GenericStatusTone>>> = {
  DEADLINE_PASSED: 'warning',
  UNDER_REVIEW: 'info',
  NO_ANSWERS: 'info',
  CORRECTION_EXPIRED: 'warning',
  CLOSED_BY_ENGINE: 'warning',
  LATE_REJECTED: 'danger',
};

/**
 * The summary of the student's attempt (HU62): a notice for each state without a grade, or, once
 * it is graded, a card with two columns. On the left is the attempt (verdict, grade, number, when
 * it was delivered and how long it took); on the right is what it earned or cost (the rewards).
 * The detail per question is not here: the student asks for it with "Ver mis respuestas".
 * Presentational: it receives the result and the settlement step already loaded.
 */
@Component({
  selector: 'app-attempt-result',
  imports: [
    AppDateTimePipe,
    AttemptRewardComponent,
    GenericBadge,
    GenericCallout,
    GenericCard,
    GenericIcon,
    TPipe,
  ],
  template: `
    @if (notice(); as current) {
      <generic-callout [tone]="current.tone" [title]="current.title">
        <p>{{ current.message }}</p>
      </generic-callout>
    }
    @if (result().status === 'GRADED') {
      <generic-card class="summary" padding="md" [fill]="true">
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
              {{ 'attemptResult.yourGrade' | t }}
              <strong>{{ gradeLabel().obtained }}</strong>
              {{ 'attemptResult.gradeOutOf' | t: { scale: gradeLabel().scale } }}
            </p>
            @if (total() > 0) {
              <p class="correct">
                {{
                  (total() === 1 ? 'attemptResult.correctOne' : 'attemptResult.correctMany')
                    | t: { correct: correctCount(), total: total() }
                }}
              </p>
            }
            @if (manuallyAdjusted()) {
              <p>
                <generic-badge tone="gold" appearance="soft" size="sm">
                  {{ 'attemptResult.manuallyAdjusted' | t }}
                </generic-badge>
              </p>
            }
            <ul class="facts">
              @if (deliveredAt(); as at) {
                <li>{{ 'attemptResult.attempt.deliveredAt' | t: { date: (at | appDateTime) } }}</li>
              }
              @if (durationLabel(); as duration) {
                <li>{{ 'attemptResult.attempt.duration' | t: { duration: duration } }}</li>
              }
              @if (attemptNumber(); as position) {
                <li>{{ 'attemptResult.attempt.number' | t: { number: position } }}</li>
              }
            </ul>
          </section>
          @if (reward()) {
            <app-attempt-reward class="column earned" [step]="reward()" />
          }
        </div>
      </generic-card>
    }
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

      /* "Resultado" and the verdict badge, on one line. */
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-3);
        /* 1.75rem: no token between space-5 and space-6, so they are added. */
        margin: 0 0 calc(var(--space-5) + var(--space-1));
      }

      .title {
        margin: 0;
        font-size: var(--fs-h2);
      }

      /* More room on the left of everything in the card. */
      .head,
      .columns {
        padding-inline-start: var(--space-5);
      }

      /* And the same room above "Resultado" as below the last row. */
      .head {
        padding-block-start: var(--space-5);
      }

      .columns {
        padding-block-end: var(--space-5);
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
        gap: var(--space-5) calc(var(--space-7) + var(--space-6));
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

      /* The grade stands out; the count of right answers and the facts share the body size. */
      .grade {
        margin: 0 0 var(--space-1);
        font-size: var(--fs-h2);
      }

      .correct {
        margin: 0;
        font-size: var(--fs-body);
      }

      /* A part of its own: the facts of the delivery, apart from the grade and the count. */
      .facts {
        display: grid;
        gap: var(--space-1);
        margin: var(--space-7) 0 0;
        font-size: var(--fs-body);
        padding: 0;
        list-style: none;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptResultComponent {
  private readonly i18n = inject(I18nPort);

  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /** What the delivery changed in the account and what Motor said; null shows no rewards column. */
  readonly reward = input<AttemptSettlementStep | null>(null);

  /**
   * HU102: what the engine does when the time is up. With SUBMIT or CLOSE a passed deadline does
   * not wait for the student: the notice says the engine hands in or closes the attempt.
   */
  readonly onTimeLimit = input<StudentContent['onTimeLimit']>(null);

  /** The notice of a state without a grade, or null when there is none to show. */
  readonly notice = computed(() => {
    this.i18n.lang();
    const status = this.result().status;
    const tone = NOTICE_TONES[status];
    const action = this.onTimeLimit();
    const key =
      status === 'DEADLINE_PASSED' && engineClosesAtTimeUp(action) ? `${status}_${action}` : status;
    return tone
      ? {
          tone,
          title: this.i18n.t(`attemptResult.notice.${key}.title`),
          message: this.i18n.t(`attemptResult.notice.${key}.message`),
        }
      : null;
  });

  /** The professor set the grade by hand. */
  readonly manuallyAdjusted = computed(() => this.result().manuallyAdjusted);

  /** The scale of the content: the grade arrives on 100 (HU71). */
  readonly scale = computed(() => gradeScaleOf(this.result().gradeScale));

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

  /** What Motor said about the attempt, when the settlement already knows it. */
  private readonly facts = computed<AttemptFacts | null>(() => {
    const step = this.reward();
    return step?.kind === 'settled' || step?.kind === 'nothing' || step?.kind === 'timeout'
      ? (step.facts ?? null)
      : null;
  });

  /** How it ended; null draws no badge (no verdict yet, or Motor did not answer). */
  readonly verdict = computed(() => this.facts()?.verdict ?? null);

  /** Position among the student's attempts; null for recovery and LLM attempts. */
  readonly attemptNumber = computed(() => this.facts()?.attemptNumber ?? null);

  /** When the student delivered: Motor's time, or the one the result carries. */
  readonly deliveredAt = computed(() => this.facts()?.submittedAt ?? this.result().submittedAt);

  /** How long it took, written out in the active language; null when Motor did not say. */
  readonly durationLabel = computed(() => {
    this.i18n.lang();
    const parts = durationParts(this.facts()?.durationSeconds);
    if (!parts) return null;
    const kind = parts.hours > 0 ? 'hms' : parts.minutes > 0 ? 'ms' : 's';
    return this.i18n.t(`attemptResult.attempt.durationFormat.${kind}`, { ...parts });
  });
}
