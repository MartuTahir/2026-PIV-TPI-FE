import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericTooltip } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { QuizEditAvailability } from '../../utils/quiz-edit-availability.util';

/** Dictionary key of the reason each closed state shows in the tooltip. */
const REASON_KEYS: Readonly<Record<Exclude<QuizEditAvailability, 'available'>, string>> = {
  checking: 'teacherCatalog.quizEdit.checking',
  published: 'teacherCatalog.quizEdit.published',
  archived: 'teacherCatalog.quizEdit.archived',
  attempts: 'teacherCatalog.quizEdit.attempts',
};

/**
 * The "Editar preguntas" action of a theoretical challenge.
 * Presentational: it receives the state computed by the page and tells it when the professor asks to
 * edit. When the action is closed the button stays visible but disabled, and a tooltip explains why:
 * a disabled button takes no hover or focus, so the tooltip wraps a focusable anchor around it.
 */
@Component({
  selector: 'app-quiz-edit-action',
  imports: [GenericButton, GenericTooltip, TPipe],
  templateUrl: './quiz-edit-action.component.html',
  styleUrl: './quiz-edit-action.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizEditActionComponent {
  /** Whether the questions can be edited, and the reason when they cannot. */
  readonly availability = input.required<QuizEditAvailability>();
  /** The professor asked to edit the questions; only emitted while the action is available. */
  readonly edit = output<void>();

  protected readonly available = computed(() => this.availability() === 'available');

  /** Dictionary key of the reason for a closed action; empty when the action is available. */
  protected readonly reasonKey = computed(() => {
    const state = this.availability();
    return state === 'available' ? '' : REASON_KEYS[state];
  });
}
