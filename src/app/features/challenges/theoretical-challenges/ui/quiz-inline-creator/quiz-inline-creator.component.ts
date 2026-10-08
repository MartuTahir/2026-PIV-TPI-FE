import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericInput, GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/**
 * Inline form to add blank questions of a chosen type to the quiz being composed.
 * Presentational: the container owns the values and creates the drafts.
 */
@Component({
  selector: 'section[app-quiz-inline-creator]',
  imports: [GenericButton, GenericInput, GenericSelect, TPipe],
  templateUrl: './quiz-inline-creator.component.html',
  styleUrl: './quiz-inline-creator.component.css',
  host: { 'aria-labelledby': 'inline-creator-title' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizInlineCreatorComponent {
  readonly typeOptions = input.required<GenericSelectOption[]>();

  readonly type = input('');

  /** Changing it rebuilds the type select, which clears what the user had picked. */
  readonly typeReset = input(0);

  readonly quantity = input('1');

  readonly quantityError = input('');

  readonly canAdd = input(false);

  readonly typeChange = output<string>();

  readonly quantityChange = output<string>();

  readonly add = output<void>();
}
