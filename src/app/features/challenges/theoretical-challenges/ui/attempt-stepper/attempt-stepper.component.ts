import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { GenericButton, GenericProgress } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { GradeScale } from '../../data-access/grade-scale';
import { StudentQuestion } from '../../data-access/student-attempt.models';
import { TheoryQuestionAnswerComponent } from '../theory-question-answer/theory-question-answer.component';

/**
 * The classic attempt: ONE question at a time, in the middle of the screen, with its progress
 * ("Pregunta 2 de 5"), "Continuar" and, when the navigation is free, "Volver". The last question
 * offers "Entregar" instead of "Continuar". Presentational: the page owns the answers and the
 * position, and decides what each button does.
 */
@Component({
  selector: 'app-attempt-stepper',
  imports: [GenericButton, GenericProgress, TPipe, TheoryQuestionAnswerComponent],
  template: `
    <section class="stepper">
      <!-- The focus lands here when the question changes; the bar's label says where the student is. -->
      <div #progressBox class="progress" tabindex="-1">
        <generic-progress
          [value]="position()"
          [max]="total()"
          tone="primary"
          size="sm"
          [label]="
            'theoretical.attempt.stepper.progress' | t: { current: position(), total: total() }
          "
        />
      </div>

      @for (current of [question()]; track current.itemVersionId) {
        <app-theory-question-answer
          [itemVersionId]="current.itemVersionId"
          [index]="position()"
          [statement]="current.statement"
          [type]="current.type"
          [payload]="current.payload"
          [points]="current.points"
          [gradeScale]="gradeScale()"
          [disabled]="disabled()"
          [response]="response()"
          (responseChange)="responseChange.emit($event)"
        />
      }

      <div class="actions">
        @if (canGoBack()) {
          <generic-button variant="ghost" (click)="back.emit()">
            {{ 'theoretical.attempt.stepper.back' | t }}
          </generic-button>
        }
        @if (isLast()) {
          <generic-button variant="success" (click)="deliver.emit()">
            {{ 'theoretical.attempt.stepper.submit' | t }}
          </generic-button>
        } @else {
          <generic-button variant="primary" (click)="next.emit()">
            {{ 'theoretical.attempt.stepper.next' | t }}
          </generic-button>
        }
      </div>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }

      /*
       * One question, across the whole column whatever the navigation is (wider since HU101). It fills
       * the height of the panel so the buttons stay at its bottom whatever the question's length.
       */
      .stepper {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
        width: 100%;
        height: 100%;
      }

      .progress {
        display: grid;
        gap: 0.5rem;
      }

      .progress:focus {
        outline: none;
      }

      /*
       * "Continuar" / "Entregar" never move: at the bottom of the panel, and stuck to the bottom of
       * the window when a long question goes past it.
       */
      .actions {
        position: sticky;
        bottom: 0;
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.75rem;
        margin-block-start: auto;
        padding-block: 0.75rem;
        background: var(--tpi-surface);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptStepperComponent {
  /** The question on screen. */
  readonly question = input.required<StudentQuestion>();

  /** Its position, from 1. */
  readonly position = input.required<number>();

  /** How many questions the attempt has. */
  readonly total = input.required<number>();

  /** What the student answered in it. */
  readonly response = input<unknown>();

  /** Whether the answer can no longer change (submitted, past the deadline, or fixed). */
  readonly disabled = input(false);

  /** Whether "Volver" shows: only in the free navigation, after the first question. */
  readonly canGoBack = input(false);

  /** The scale the points show in (HU71). */
  readonly gradeScale = input<GradeScale>(100);

  /** The student changed the answer. */
  readonly responseChange = output<unknown>();

  /** "Volver". */
  readonly back = output<void>();

  /** "Continuar". */
  readonly next = output<void>();

  /** "Entregar", on the last question. */
  readonly deliver = output<void>();

  /** Whether this is the last question: "Entregar" takes the place of "Continuar". */
  readonly isLast = computed(() => this.position() >= this.total());

  private readonly progressBox = viewChild<ElementRef<HTMLElement>>('progressBox');
  private readonly injector = inject(Injector);
  private shown = false;

  constructor() {
    // Moving to another question takes the focus to its heading, so a keyboard or screen reader
    // user lands on the new question instead of on a button that is gone. Not on the first one.
    effect(() => {
      this.position();
      untracked(() => {
        if (!this.shown) {
          this.shown = true;
          return;
        }
        afterNextRender(() => this.progressBox()?.nativeElement.focus({ preventScroll: true }), {
          injector: this.injector,
        });
      });
    });
  }
}
