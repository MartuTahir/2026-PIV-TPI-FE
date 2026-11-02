import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { formatInScale, gradeScaleOf } from '../../data-access/grade-scale';
import { AttemptResult, StudentQuestion } from '../../data-access/student-attempt.models';
import { toResultRows } from '../attempt-result/attempt-result.component';

/** Where "Volver" takes the student: the unit it was opened from, or the course. */
export type AttemptSummaryBack = 'roadmap' | 'course';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const PAD_WIDTH = 2;
const PERCENT = 100;

/**
 * Formats a duration as `m:ss`, or `h:mm:ss` from one hour on.
 * @param ms the duration in milliseconds
 * @returns the text, e.g. `4:07`
 */
export const formatDuration = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const seconds = total % SECONDS_PER_MINUTE;
  const minutes = Math.floor(total / SECONDS_PER_MINUTE) % MINUTES_PER_HOUR;
  const hours = Math.floor(total / (SECONDS_PER_MINUTE * MINUTES_PER_HOUR));
  const pad = (value: number): string => String(value).padStart(PAD_WIDTH, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
};

/**
 * How the delivered attempt went, at the top of the classic view: the score (or "En corrección"),
 * the questions answered, the time it took and what it changed in the account, with the ways to
 * see the answers and to leave. Presentational: the page gives it everything already loaded.
 */
@Component({
  selector: 'app-attempt-summary',
  imports: [GenericBadge, GenericButton, GenericCard, GenericIcon, TPipe],
  template: `
    <generic-card padding="md">
      <section class="summary" [attr.aria-label]="'attemptResult.summary.title' | t">
        <h2 class="title">{{ 'attemptResult.summary.title' | t }}</h2>
        @if (verdict(); as current) {
          <div class="verdict" [class.is-passed]="current.passed" role="status">
            <strong>{{ current.title }}</strong>
            <span>{{ current.message }}</span>
          </div>
        }
        <dl class="stats">
          <div class="stat stat-score" [class.is-pending]="score().pending">
            <dt>{{ 'attemptResult.summary.score' | t }}</dt>
            <dd>
              <strong>{{ score().label }}</strong>
              @if (score().scale; as scale) {
                <span class="of">/ {{ scale }}</span>
              }
              @if (result().manuallyAdjusted) {
                <generic-badge tone="gold" appearance="soft" size="sm">
                  {{ 'attemptResult.manuallyAdjusted' | t }}
                </generic-badge>
              }
            </dd>
          </div>
          <div class="stat">
            <dt>{{ 'attemptResult.summary.answered' | t }}</dt>
            <dd>
              <strong>{{ 'attemptResult.summary.answeredValue' | t: answeredParams() }}</strong>
            </dd>
          </div>
          @if (correct(); as value) {
            <div class="stat">
              <dt>{{ 'attemptResult.summary.correct' | t }}</dt>
              <dd>
                <strong>{{ 'attemptResult.summary.answeredValue' | t: value }}</strong>
                <span class="of">({{ value.percent }} %)</span>
              </dd>
            </div>
          }
          @if (elapsedMs() !== null) {
            <!-- One time card: what it took and, with a limit, how much of it that was. -->
            <div class="stat">
              <dt>{{ 'attemptResult.summary.time' | t }}</dt>
              <dd>
                <strong>{{ time() }}</strong>
                @if (limitText(); as limit) {
                  <span class="of">
                    {{ 'attemptResult.summary.ofLimit' | t: { limit: limit } }}
                  </span>
                }
              </dd>
              @if (usedPercent(); as used) {
                <div
                  class="meter"
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  [attr.aria-valuenow]="used"
                  [attr.aria-label]="'attemptResult.summary.time' | t"
                >
                  <span [style.width.%]="used"></span>
                </div>
              }
            </div>
          }
          <div class="stat stat-coins">
            <dt>{{ 'attemptResult.summary.coins' | t }}</dt>
            <dd>
              <generic-icon name="coin" [size]="20" />
              <strong>{{ coins() }}</strong>
            </dd>
          </div>
          @if (xp() !== null) {
            <div class="stat">
              <dt>{{ 'attemptResult.summary.xp' | t }}</dt>
              <dd>
                <strong>{{ xp() }}</strong>
              </dd>
            </div>
          }
          @if (lives() !== null) {
            <div class="stat">
              <dt>{{ 'attemptResult.summary.lives' | t }}</dt>
              <dd>
                <generic-icon name="heart" [size]="20" />
                <strong>{{ lives() }}</strong>
              </dd>
            </div>
          }
        </dl>
        @if (map().length > 0) {
          <div class="map">
            <h3 class="map-title">{{ 'attemptResult.summary.map' | t }}</h3>
            <ol class="map-list">
              @for (row of map(); track row.position) {
                <li
                  class="map-cell"
                  [class]="'outcome-' + row.outcome"
                  [attr.title]="row.position + '. ' + row.outcomeLabel"
                >
                  <span class="map-number">{{ row.position }}</span>
                  <span class="map-icon" aria-hidden="true">{{ row.icon }}</span>
                  <span class="visually-hidden">{{ row.outcomeLabel }}</span>
                </li>
              }
            </ol>
          </div>
        }
        <div class="actions">
          @if (result().items.length > 0) {
            <generic-button variant="primary" (click)="viewAnswers.emit()">
              {{ 'theoretical.attempt.result.viewAnswers' | t }}
            </generic-button>
          }
          <generic-button variant="secondary" (click)="back.emit()">
            {{
              (backTo() === 'roadmap'
                ? 'attemptResult.summary.backToRoadmap'
                : 'attemptResult.summary.backToCourse'
              ) | t
            }}
          </generic-button>
          <ng-content />
        </div>
      </section>
    </generic-card>
  `,
  styles: [
    `
      .summary {
        display: grid;
        gap: 1rem;
      }

      .title {
        margin: 0;
      }

      .stats {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
        gap: 0.75rem;
        margin: 0;
      }

      .stat {
        display: grid;
        align-content: start;
        gap: 0.25rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.5rem;
      }

      .verdict {
        display: grid;
        gap: 0.125rem;
        padding: 0.75rem 1rem;
        border: 1px solid var(--tpi-danger);
        border-radius: 0.5rem;
      }

      .verdict.is-passed {
        border-color: var(--tpi-success);
      }

      .meter {
        height: 0.5rem;
        overflow: hidden;
        border-radius: 999px;
        background: var(--tpi-border);
      }

      .meter span {
        display: block;
        height: 100%;
        background: var(--tpi-primary);
      }

      .map {
        display: grid;
        gap: 0.5rem;
      }

      .map-title {
        margin: 0;
        font-size: var(--fs-ui);
      }

      .map-list {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .map-cell {
        display: grid;
        place-items: center;
        gap: 0.125rem;
        min-width: 2.75rem;
        padding: 0.375rem 0.5rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.5rem;
        font-variant-numeric: tabular-nums;
      }

      .map-icon {
        font-weight: 700;
      }

      .outcome-correct {
        border-color: var(--tpi-success);
      }

      .outcome-correct .map-icon {
        color: var(--tpi-success);
      }

      .outcome-partial {
        border-color: var(--tpi-warning);
      }

      .outcome-partial .map-icon {
        color: var(--tpi-warning);
      }

      .outcome-incorrect,
      .outcome-penalized {
        border-color: var(--tpi-danger);
      }

      .outcome-incorrect .map-icon,
      .outcome-penalized .map-icon {
        color: var(--tpi-danger);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .stat dt {
        font-size: var(--fs-small);
        color: var(--tpi-text-muted, inherit);
      }

      .stat dd {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.375rem;
        margin: 0;
        font-size: 1.25rem;
        font-variant-numeric: tabular-nums;
      }

      .of {
        font-size: var(--fs-ui);
      }

      .stat-score.is-pending {
        border-color: var(--tpi-primary);
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptSummaryComponent {
  private readonly i18n = inject(I18nPort);

  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /** How many questions the attempt has. */
  readonly total = input.required<number>();

  /** How many of them have a whole answer. */
  readonly answered = input.required<number>();

  /** How long the student took, when this page saw the attempt from its opening; null when unknown. */
  readonly elapsedMs = input<number | null>(null);

  /** The questions of the attempt, to number the map in the order the student saw them. */
  readonly questions = input<readonly StudentQuestion[]>([]);

  /** How long the attempt allowed when this page opened it; null when it has no limit. */
  readonly limitMs = input<number | null>(null);

  /** What the delivery changed in the account; null shows nothing yet. */
  readonly reward = input<AttemptSettlementStep | null>(null);

  /** Where "Volver" goes: the unit it was opened from, or the course. */
  readonly backTo = input<AttemptSummaryBack>('course');

  /** "Ver mis respuestas". */
  readonly viewAnswers = output<void>();

  /** "Volver al roadmap" / "Volver al curso". */
  readonly back = output<void>();

  /** The score, or the reason there is none yet ("En corrección", "Sin respuestas"). */
  protected readonly score = computed(() => {
    this.i18n.lang();
    const result = this.result();
    if (result.status === 'GRADED') {
      const scale = gradeScaleOf(result.gradeScale);
      return {
        label: formatInScale(result.grade ?? 0, scale, this.i18n.locale()),
        scale,
        pending: false,
      };
    }
    const key =
      result.status === 'NO_ANSWERS'
        ? 'noAnswers'
        : result.status === 'UNDER_REVIEW'
          ? 'inReview'
          : 'noGrade';
    return { label: this.i18n.t(`attemptResult.summary.${key}`), scale: null, pending: true };
  });

  protected readonly answeredParams = computed(() => ({
    answered: this.answered(),
    total: this.total(),
  }));

  protected readonly time = computed(() => formatDuration(this.elapsedMs() ?? 0));

  /** The coins of the attempt: the signed amount once settled, or why there is none yet. */
  protected readonly coins = computed(() => {
    this.i18n.lang();
    const step = this.reward();
    if (step?.kind === 'settled') {
      return step.coins > 0 ? `+${step.coins}` : String(step.coins);
    }
    if (step === null || step.kind === 'correcting' || step.kind === 'settling') {
      return this.i18n.t('attemptResult.summary.calculating');
    }
    if (step.kind === 'pending-manual') return this.i18n.t('attemptResult.summary.pending');
    // A timeout is an unknown amount, not zero: only a definitive "nothing" shows 0.
    return step.kind === 'timeout' ? this.i18n.t('attemptResult.summary.noData') : '0';
  });

  /** The lives lost or won, shown only when the delivery changed them. */
  protected readonly lives = computed(() => {
    const step = this.reward();
    if (step?.kind !== 'settled' || step.lives === 0) return null;
    return step.lives > 0 ? `+${step.lives}` : String(step.lives);
  });

  /**
   * Passed or failed, from Motor's verdict once graded: it does not wait for the ledger. Null
   * while Motor has not answered or its verdict is not one of the two.
   */
  protected readonly verdict = computed(() => {
    this.i18n.lang();
    const step = this.reward();
    if (this.result().status !== 'GRADED') return null;
    const key =
      step?.kind === 'settled' || step?.kind === 'nothing' || step?.kind === 'timeout'
        ? (step.verdict ?? null)
        : null;
    // Unknown is told to nobody: a missing verdict must not read as failed, so the grade speaks alone.
    if (key === null || key === 'unknown') return null;
    return {
      passed: key === 'passed',
      title: this.i18n.t(`attemptResult.summary.verdict.${key}.title`),
      message: this.i18n.t(`attemptResult.summary.verdict.${key}.message`),
    };
  });

  /** One cell per question with how it went, for the map. */
  protected readonly map = computed(() => {
    this.i18n.lang();
    const result = this.result();
    return toResultRows(this.i18n, result.items, this.questions(), gradeScaleOf(result.gradeScale));
  });

  /** How many questions got every point, with their share; null until there is a grade. */
  protected readonly correct = computed(() => {
    const rows = this.map();
    if (this.result().status !== 'GRADED' || rows.length === 0) return null;
    const correct = rows.filter(row => row.outcome === 'correct').length;
    return {
      answered: correct,
      total: rows.length,
      percent: Math.round((correct / rows.length) * PERCENT),
    };
  });

  /** The limit as text, e.g. `15:00`. */
  protected readonly limitText = computed(() => {
    const limit = this.limitMs();
    return limit === null ? null : formatDuration(limit);
  });

  /** How much of the limit the student used, from 0 to 100; null without a limit. */
  protected readonly usedPercent = computed(() => {
    const limit = this.limitMs();
    const elapsed = this.elapsedMs();
    if (limit === null || limit <= 0 || elapsed === null) return null;
    return Math.min(PERCENT, Math.round((elapsed / limit) * PERCENT));
  });

  /** The experience Motor awarded, with its sign; null when there is none to show. */
  protected readonly xp = computed(() => {
    const step = this.reward();
    if (step?.kind !== 'settled' || !step.xp) return null;
    return step.xp > 0 ? `+${step.xp}` : String(step.xp);
  });
}
