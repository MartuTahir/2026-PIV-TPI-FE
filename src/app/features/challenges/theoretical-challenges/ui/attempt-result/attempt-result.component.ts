import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericCallout, GenericCalloutTone, GenericCard } from '@2026-p4-fe/ui';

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
  StudentQuestion,
} from '../../data-access/student-attempt.models';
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

/** What the student reads for a state that has no grade yet. */
interface StatusNotice {
  tone: GenericCalloutTone;
  title: string;
  message: string;
}

/** Text of each outcome. */
const OUTCOME_LABELS: Readonly<Record<QuestionOutcome, string>> = {
  pending: 'Pendiente de corrección',
  correct: 'Correcta',
  partial: 'Parcialmente correcta',
  incorrect: 'Incorrecta',
  penalized: 'Incorrecta, con penalización',
};

/** Icon of each outcome, shown next to its text. */
const OUTCOME_ICONS: Readonly<Record<QuestionOutcome, string>> = {
  pending: '◷',
  correct: '✓',
  partial: '◐',
  incorrect: '✗',
  penalized: '✗',
};

/** Notice of each state without a grade (CA3). `OPEN` and `GRADED` show none. */
const STATUS_NOTICES: Readonly<Partial<Record<AttemptResultStatus, StatusNotice>>> = {
  DEADLINE_PASSED: {
    tone: 'gold',
    title: 'Pendiente de corrección',
    message:
      'Venció el plazo. Si todavía no entregaste, entregá ahora: se toman las respuestas ' +
      'que guardaste antes del plazo.',
  },
  UNDER_REVIEW: {
    tone: 'cyan',
    title: 'En corrección por el profesor',
    message:
      'Este desafío tiene preguntas que corrige un profesor. Vas a ver tu nota cuando lo haga.',
  },
  NO_ANSWERS: {
    tone: 'neutral',
    title: 'Entregado sin respuestas',
    message:
      'El intento se cerró sin ninguna respuesta guardada, así que no hay nada para corregir.',
  },
  CORRECTION_EXPIRED: {
    tone: 'gold',
    title: 'Venció el plazo de corrección',
    message: 'El profesor no corrigió este desafío a tiempo, así que el intento se cerró sin nota.',
  },
};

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
 * @param items     the graded questions, with their points on 100
 * @param questions the questions of the student view
 * @param scale     the scale the points show in (HU71)
 * @returns one row per graded question
 */
export const toResultRows = (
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
      .map(item => ({ item, statement: 'Pregunta' })),
  ];
  return ordered.map(({ item, statement }, index) => {
    const outcome = outcomeOf(item);
    return {
      position: index + 1,
      statement,
      outcome,
      outcomeLabel: OUTCOME_LABELS[outcome],
      icon: OUTCOME_ICONS[outcome],
      pointsLabel: `${item.pointsObtained === null ? '—' : formatInScale(item.pointsObtained, scale)} / ${formatInScale(item.pointsPossible, scale)}`,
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
  imports: [StatementViewComponent, GenericCallout, GenericCard],
  template: `
    @if (notice(); as current) {
      <generic-callout [tone]="current.tone" [title]="current.title">
        <p>{{ current.message }}</p>
      </generic-callout>
    }
    @if (
      result().status === 'GRADED' ||
      (detail() && result().status === 'UNDER_REVIEW' && rows().length > 0)
    ) {
      <generic-card padding="md">
        <h3>{{ result().status === 'GRADED' ? 'Resultado' : 'Corrección parcial' }}</h3>
        @if (result().status === 'GRADED') {
          <p class="grade">
            Tu nota:
            <strong>{{ gradeLabel() }}</strong>
            / {{ scale() }}
          </p>
        }
        @if (detail() && rows().length > 0) {
          @if (result().status === 'GRADED') {
            <p class="summary">
              {{ correctCount() }} de {{ rows().length }}
              {{ rows().length === 1 ? 'pregunta correcta' : 'preguntas correctas' }}
            </p>
          }
          <ol class="result-list" aria-label="Detalle por pregunta">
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
                <span class="points">{{ row.pointsLabel }} pts</span>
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

      .grade {
        margin: 0 0 0.25rem;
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
  /** The result of the attempt, as the backend resolved it. */
  readonly result = input.required<AttemptResult>();

  /** The questions of the student view, to show each statement in its order. */
  readonly questions = input<readonly StudentQuestion[]>([]);

  /**
   * Whether the detail per question shows. Without it only the grade does: the student asks for
   * the rest with "Ver mis respuestas".
   */
  readonly detail = input(true);

  /** The notice of a state without a grade, or null when there is none to show. */
  readonly notice = computed(() => STATUS_NOTICES[this.result().status] ?? null);

  /** The scale of the content: the grade and the points arrive on 100 (HU71). */
  readonly scale = computed(() => gradeScaleOf(this.result().gradeScale));

  /** The grade in the scale, with two decimals, e.g. "75,00" or "7,50". */
  readonly gradeLabel = computed(() => formatInScale(this.result().grade ?? 0, this.scale()));

  /** The detail per question, in the order the student saw them. */
  readonly rows = computed(() => toResultRows(this.result().items, this.questions(), this.scale()));

  /** How many questions got every point. */
  readonly correctCount = computed(
    () => this.rows().filter(row => row.outcome === 'correct').length,
  );
}
