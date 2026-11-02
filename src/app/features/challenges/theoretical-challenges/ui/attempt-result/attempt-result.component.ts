import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericCallout, GenericCard, GenericStatusTone } from '@2026-p4-fe/ui';

import {
  DEFAULT_GRADE_SCALE,
  GradeScale,
  formatInScale,
  gradeScaleOf,
} from '../../data-access/grade-scale';
import {
  AttemptResult,
  AttemptResultItem,
  AttemptResultStatus,
  StudentContent,
  StudentQuestion,
  engineClosesAtTimeUp,
} from '../../data-access/student-attempt.models';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { AttemptRewardComponent } from '../attempt-reward/attempt-reward.component';
import { StatementViewComponent } from '../statement-view/statement-view.component';

/** How a graded question went, told with text and an icon, never by color alone. */
export type QuestionOutcome = 'correct' | 'partial' | 'incorrect' | 'penalized' | 'pending';

/** One row of the detail per question. */
export interface ResultRow {
  position: number;
  statement: string;
  outcome: QuestionOutcome;
  outcomeLabel: string;
  icon: string;
  pointsLabel: string;
}

/** Icon of each outcome, shown next to its text. */
const OUTCOME_ICONS: Readonly<Record<QuestionOutcome, string>> = {
  pending: '◷',
  correct: '✓',
  partial: '◐',
  incorrect: '✗',
  penalized: '✗',
};

/** Tone of the notice of each state without a grade (CA3). `OPEN` and `GRADED` show none. */
const NOTICE_TONES: Readonly<Partial<Record<AttemptResultStatus, GenericStatusTone>>> = {
  DEADLINE_PASSED: 'warning',
  UNDER_REVIEW: 'info',
  NO_ANSWERS: 'info',
  CORRECTION_EXPIRED: 'warning',
  CLOSED_BY_ENGINE: 'warning',
  LATE_REJECTED: 'danger',
};

/** States the summary of the classic view already tells, so the compact result shows no notice. */
const SUMMARIZED_STATES: ReadonlySet<AttemptResultStatus> = new Set<AttemptResultStatus>([
  'UNDER_REVIEW',
  'NO_ANSWERS',
]);

/**
 * Classifies what the student got in a question.
 * @param item the points obtained and possible
 * @returns the outcome
 */
export const outcomeOf = (item: AttemptResultItem): QuestionOutcome => {
  if (item.pointsObtained === null) {
    return 'pending';
  }
  if (item.pointsObtained < 0) {
    return 'penalized';
  }
  if (item.pointsObtained === 0) {
    return 'incorrect';
  }
  return item.pointsObtained >= item.pointsPossible ? 'correct' : 'partial';
};

/**
 * Builds the detail per question in the order the student saw the questions.
 * A graded question missing from the view is still listed, after the others.
 * @param i18n      translation port, read in the active language
 * @param items     the graded questions, with their points on 100
 * @param questions the questions of the student view
 * @param scale     the scale the points show in (HU71)
 * @returns one row per graded question
 */
export const toResultRows = (
  i18n: I18nPort,
  items: readonly AttemptResultItem[],
  questions: readonly StudentQuestion[],
  scale: GradeScale = DEFAULT_GRADE_SCALE,
): ResultRow[] => {
  const byVersion = new Map(items.map(item => [item.itemVersionId, item]));
  const ordered = [
    ...questions.flatMap(question => {
      const item = byVersion.get(question.itemVersionId);
      return item ? [{ item, statement: question.statement }] : [];
    }),
    ...items
      .filter(item => !questions.some(question => question.itemVersionId === item.itemVersionId))
      .map(item => ({ item, statement: i18n.t('attemptResult.question') })),
  ];
  return ordered.map(({ item, statement }, index) => {
    const outcome = outcomeOf(item);
    return {
      position: index + 1,
      statement,
      outcome,
      outcomeLabel: i18n.t(`attemptResult.outcome.${outcome}`),
      icon: OUTCOME_ICONS[outcome],
      pointsLabel: `${item.pointsObtained === null ? '—' : formatInScale(item.pointsObtained, scale, i18n.locale())} / ${formatInScale(item.pointsPossible, scale, i18n.locale())}`,
    };
  });
};

/**
 * The result of the student's attempt (HU62): a notice for each state without a
 * grade, or the grade with the detail per question once it is graded.
 * Presentational: it receives the result and the questions already loaded.
 */
@Component({
  selector: 'app-attempt-result',
  imports: [
    AttemptRewardComponent,
    StatementViewComponent,
    GenericBadge,
    GenericCallout,
    GenericCard,
    TPipe,
  ],
  template: `
    @if (notice(); as current) {
      <generic-callout [tone]="current.tone" [title]="current.title">
        <p>{{ current.message }}</p>
      </generic-callout>
    }
    @if (
      (!compact() && result().status === 'GRADED') ||
      (detail() && rows().length > 0 && (result().status === 'UNDER_REVIEW' || compact()))
    ) {
      <generic-card padding="md">
        <h3>
          {{
            (compact()
              ? 'attemptResult.detail'
              : result().status === 'GRADED'
                ? 'attemptResult.result'
                : 'attemptResult.partialCorrection'
            ) | t
          }}
        </h3>
        @if (result().status === 'GRADED' && !compact()) {
          <div class="grade-row">
            <p class="grade">
              {{ 'attemptResult.yourGrade' | t }}
              <strong>{{ gradeLabel() }}</strong>
              / {{ scale() }}
            </p>
            <app-attempt-reward [step]="reward()" [inline]="true" />
          </div>
          @if (manuallyAdjusted()) {
            <p>
              <generic-badge tone="gold" appearance="soft" size="sm">
                {{ 'attemptResult.manuallyAdjusted' | t }}
              </generic-badge>
            </p>
          }
        }
        @if (detail() && rows().length > 0) {
          @if (result().status === 'GRADED') {
            <p class="summary">
              {{
                (rows().length === 1 ? 'attemptResult.correctOne' : 'attemptResult.correctMany')
                  | t: { correct: correctCount(), total: rows().length }
              }}
            </p>
          }
          <ol class="result-list" [attr.aria-label]="'attemptResult.detail' | t">
            @for (row of rows(); track row.position) {
              <li class="result-row" [class]="'outcome-' + row.outcome">
                <span class="outcome-icon" aria-hidden="true">{{ row.icon }}</span>
                <div class="result-body">
                  <app-statement-view
                    class="statement"
                    [prefix]="row.position + '. '"
                    [statement]="row.statement"
                  />
                  <p class="outcome-label">{{ row.outcomeLabel }}</p>
                </div>
                <span class="points">
                  {{ 'attemptResult.points' | t: { points: row.pointsLabel } }}
                </span>
              </li>
            }
          </ol>
        }
      </generic-card>
    }
  `,
  styles: [
    `
      h3 {
        margin: 0 0 0.5rem;
      }

      .grade-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem 1.5rem;
        margin: 0 0 0.25rem;
      }

      .grade {
        margin: 0;
        font-size: 1.25rem;
      }

      .summary {
        margin: 0 0 0.75rem;
      }

      .result-list {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .result-row {
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: 0.75rem;
        padding: 0.5rem 0;
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
      }

      .outcome-icon {
        font-size: 1.25rem;
        font-weight: 700;
      }

      .outcome-correct .outcome-icon {
        color: var(--tpi-success);
      }

      .outcome-partial .outcome-icon {
        color: var(--tpi-warning);
      }

      .outcome-incorrect .outcome-icon,
      .outcome-penalized .outcome-icon {
        color: var(--tpi-danger);
      }

      .statement,
      .outcome-label {
        margin: 0;
      }

      .outcome-label {
        font-size: 0.875rem;
      }

      .points {
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptResultComponent {
  private readonly i18n = inject(I18nPort);

  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /** The questions of the student view, to show each statement in its order. */
  readonly questions = input<readonly StudentQuestion[]>([]);

  /**
   * Whether the detail per question shows. Without it only the grade does: the student asks for
   * the rest with "Ver mis respuestas".
   */
  readonly detail = input(true);

  /**
   * The summary above already tells the grade, the reward and "En corrección": only the detail
   * per question and the notices of the other states stay here.
   */
  readonly compact = input(false);

  /** What the delivery changed in the account, shown next to the grade; null shows nothing. */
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
    const tone = this.compact() && SUMMARIZED_STATES.has(status) ? undefined : NOTICE_TONES[status];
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

  /** The professor set the grade by hand; the detail per question still shows. */
  readonly manuallyAdjusted = computed(() => this.result().manuallyAdjusted);

  /** The scale of the content: the grade and the points arrive on 100 (HU71). */
  readonly scale = computed(() => gradeScaleOf(this.result().gradeScale));

  /** The grade in the scale, with two decimals, e.g. "75,00" or "7,50". */
  readonly gradeLabel = computed(() =>
    formatInScale(this.result().grade ?? 0, this.scale(), this.i18n.locale()),
  );

  /** The detail per question, in the order the student saw them. */
  readonly rows = computed(() => {
    this.i18n.lang();
    return toResultRows(this.i18n, this.result().items, this.questions(), this.scale());
  });

  /** How many questions got every point. */
  readonly correctCount = computed(
    () => this.rows().filter(row => row.outcome === 'correct').length,
  );
}
