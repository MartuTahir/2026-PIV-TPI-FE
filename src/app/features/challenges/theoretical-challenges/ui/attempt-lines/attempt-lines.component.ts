import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChildren,
} from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GradeScale } from '../../data-access/grade-scale';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { TheoryQuestionAnswerComponent } from '../theory-question-answer/theory-question-answer.component';

/** An answer the student changed in the list, with its question. */
export interface AttemptLineAnswer {
  readonly itemVersionId: number;
  readonly response: unknown;
}

/**
 * The classic attempt in lines (HU101): every question one under the other, and "Entregar" at the
 * end. It is the same attempt as the one-at-a-time view, only laid out differently. Presentational:
 * the page owns the answers and decides what "Entregar" does.
 */
@Component({
  selector: 'app-attempt-lines',
  imports: [GenericButton, TPipe, TheoryQuestionAnswerComponent],
  template: `
    <section class="lines">
      <ol class="list">
        @for (question of questions(); track question.itemVersionId; let position = $index) {
          <!-- The side grid takes the focus here, so a keyboard user lands on the question. -->
          <li #line class="line" tabindex="-1">
            <app-theory-question-answer
              [itemVersionId]="question.itemVersionId"
              [index]="position + 1"
              [statement]="question.statement"
              [type]="question.type"
              [payload]="question.payload"
              [points]="question.points"
              [gradeScale]="gradeScale()"
              [disabled]="disabled()"
              [response]="answers()[question.itemVersionId]"
              (responseChange)="
                responseChange.emit({ itemVersionId: question.itemVersionId, response: $event })
              "
            />
          </li>
        }
      </ol>
      <div class="actions">
        <generic-button variant="success" (click)="deliver.emit()">
          {{ 'theoretical.attempt.stepper.submit' | t }}
        </generic-button>
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }

      .lines {
        display: grid;
        gap: 1.25rem;
        width: 100%;
        margin-inline: auto;
      }

      .list {
        display: grid;
        gap: 1.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* Each question apart from the next one by a line, as in the old list. */
      .line {
        padding-block-end: 1.5rem;
        border-block-end: 1px solid var(--tpi-border);
        scroll-margin-block-start: 1rem;
      }

      .line:last-child {
        padding-block-end: 0;
        border-block-end: 0;
      }

      .line:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: 0.5rem;
      }

      /* "Entregar" stays in sight, stuck to the bottom of the window while the list scrolls. */
      .actions {
        position: sticky;
        bottom: 0;
        display: flex;
        justify-content: flex-end;
        padding-block: 0.75rem;
        background: var(--tpi-surface);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptLinesComponent {
  /** The questions of the attempt, in the student's order. */
  readonly questions = input.required<readonly StudentQuestion[]>();

  /** What the student answered, by question version. */
  readonly answers = input<Readonly<Record<number, unknown>>>({});

  /** Whether the answers can no longer change (submitted or past the deadline). */
  readonly disabled = input(false);

  /** The scale the points show in (HU71). */
  readonly gradeScale = input<GradeScale>(100);

  /** The student changed an answer. */
  readonly responseChange = output<AttemptLineAnswer>();

  /** "Entregar". */
  readonly deliver = output<void>();

  private readonly lines = viewChildren<ElementRef<HTMLElement>>('line');

  /**
   * Takes the student to a question of the list: scrolls to it and moves the focus there.
   * @param index the question, from 0
   */
  reveal(index: number): void {
    const line = this.lines()[index]?.nativeElement;
    line?.scrollIntoView({ block: 'start' });
    line?.focus({ preventScroll: true });
  }
}
