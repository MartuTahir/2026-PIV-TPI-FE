import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { formatInScale, gradeScaleOf } from '../../data-access/grade-scale';
import { AttemptResult, AttemptResultStatus } from '../../data-access/student-attempt.models';
import { outcomeOf } from '../attempt-result/attempt-result.component';

/** What the dialog tells: the grade, or why there is none yet. */
export type ResultKind = 'graded' | 'pending' | 'noAnswers' | 'expired' | 'closed' | 'rejected';

/**
 * Which story a result tells. Only a graded attempt has a grade: one with questions a professor
 * corrects by hand (`UNDER_REVIEW`) has none yet, and the dialog says so instead of a number.
 * @param status where the attempt stands
 * @returns the kind of message to show
 */
export const resultKindOf = (status: AttemptResultStatus): ResultKind => {
  switch (status) {
    case 'GRADED':
      return 'graded';
    case 'NO_ANSWERS':
      return 'noAnswers';
    case 'CORRECTION_EXPIRED':
      return 'expired';
    case 'CLOSED_BY_ENGINE':
      return 'closed';
    case 'LATE_REJECTED':
      return 'rejected';
    default:
      return 'pending';
  }
};

/**
 * The result of a delivery, in a small square dialog with the design system's own look (the
 * arcade's pixel sign is the arcade's, this one is for every mode). It shows the grade once there
 * is one; when a professor still has to correct, it says there is no grade yet. "Ver mis
 * respuestas" takes the student to the detail of what went right and wrong.
 */
@Component({
  selector: 'app-attempt-result-dialog',
  imports: [GenericButton, GenericModal, OverlayFocusDirective, TPipe],
  template: `
    <generic-modal
      size="sm"
      [(open)]="open"
      [title]="'theoretical.attempt.result.title' | t"
      [closeLabel]="'theoretical.attempt.result.close' | t"
      (closed)="closed.emit()"
    >
      <div class="summary" [attr.data-kind]="kind()">
        @switch (kind()) {
          @case ('graded') {
            <p class="grade-label">{{ 'theoretical.attempt.result.gradeLabel' | t }}</p>
            <p class="grade">
              <strong>{{ gradeText() }}</strong>
              <span class="scale">
                {{ 'theoretical.attempt.result.outOf' | t: { scale: scale() } }}
              </span>
            </p>
            @if (total() > 0) {
              <p class="correct">
                {{
                  'theoretical.attempt.result.correctCount'
                    | t: { correct: correct(), total: total() }
                }}
              </p>
            }
          }
          @case ('pending') {
            <p class="headline">{{ 'theoretical.attempt.result.pendingTitle' | t }}</p>
            <p>{{ 'theoretical.attempt.result.pendingText' | t }}</p>
          }
          @case ('noAnswers') {
            <p class="headline">{{ 'theoretical.attempt.result.noAnswersTitle' | t }}</p>
            <p>{{ 'theoretical.attempt.result.noAnswersText' | t }}</p>
          }
          @case ('expired') {
            <p class="headline">{{ 'theoretical.attempt.result.expiredTitle' | t }}</p>
            <p>{{ 'theoretical.attempt.result.expiredText' | t }}</p>
          }
          @case ('closed') {
            <p class="headline">{{ 'theoretical.attempt.result.closedTitle' | t }}</p>
            <p>{{ 'theoretical.attempt.result.closedText' | t }}</p>
          }
          @case ('rejected') {
            <p class="headline">{{ 'theoretical.attempt.result.rejectedTitle' | t }}</p>
            <p>{{ 'theoretical.attempt.result.rejectedText' | t }}</p>
          }
        }
      </div>
      <div footer class="actions">
        <generic-button variant="ghost" (click)="close()">
          {{ 'theoretical.attempt.result.close' | t }}
        </generic-button>
        @if (hasDetail()) {
          <generic-button variant="ghost" (click)="viewDetail.emit()">
            {{ 'theoretical.attempt.result.showDetail' | t }}
          </generic-button>
          <generic-button variant="primary" (click)="viewAnswers.emit()">
            {{ 'theoretical.attempt.result.viewAnswers' | t }}
          </generic-button>
        }
      </div>
    </generic-modal>
  `,
  styles: [
    `
      .summary {
        display: grid;
        justify-items: center;
        align-content: center;
        gap: 0.5rem;
        min-height: 12rem;
        text-align: center;
      }

      .summary p {
        margin: 0;
      }

      .grade-label {
        color: var(--tpi-text-secondary);
      }

      .grade {
        display: flex;
        align-items: baseline;
        gap: 0.5rem;
        font-size: 3rem;
        line-height: 1;
      }

      .scale {
        font-size: 1rem;
        color: var(--tpi-text-secondary);
      }

      .headline {
        font-size: 1.25rem;
        font-weight: 700;
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 0.75rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptResultDialogComponent {
  /** Whether the dialog is open (two-way). */
  readonly open = model(false);

  /** The result the delivery got. */
  readonly result = input.required<AttemptResult>();

  /** The student wants the detail of what they answered right and wrong. */
  readonly viewAnswers = output<void>();

  /** The student wants to expand the inline detail without leaving the attempt. */
  readonly viewDetail = output<void>();

  /** The dialog was closed. */
  readonly closed = output<void>();

  /** What the dialog tells. */
  readonly kind = computed(() => resultKindOf(this.result().status));

  /** The scale of the content (HU71). */
  readonly scale = computed(() => gradeScaleOf(this.result().gradeScale));

  /** The grade in the scale, with two decimals. Only read when graded. */
  readonly gradeText = computed(() => formatInScale(this.result().grade ?? 0, this.scale()));

  /** How many questions the attempt had graded. */
  readonly total = computed(() => this.result().items.length);

  /** How many got every point. */
  readonly correct = computed(
    () => this.result().items.filter(item => outcomeOf(item) === 'correct').length,
  );

  /** Whether there is a detail to look at: any graded question, or the partial ones under review. */
  readonly hasDetail = computed(() => this.result().items.length > 0);

  /** Closes the dialog. */
  close(): void {
    this.open.set(false);
    this.closed.emit();
  }
}
