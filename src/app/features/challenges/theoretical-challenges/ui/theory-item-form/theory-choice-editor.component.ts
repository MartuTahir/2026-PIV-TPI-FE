import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';
import { MultipleChoiceScoringMode } from '../../data-access/theory-bank.models';

import { TPipe } from '../../../../../core/i18n';
/** Multiple-choice editor view; scoring state and validation stay in the form. */
@Component({
  selector: 'app-theory-choice-editor',
  imports: [GenericBadge, GenericButton, GenericCheckbox, GenericInput, GenericSelect, TPipe],
  templateUrl: './theory-choice-editor.component.html',
  styleUrl: './theory-choice-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryChoiceEditorComponent {
  readonly options = input.required<readonly string[]>();
  readonly mode = input.required<MultipleChoiceScoringMode>();
  readonly modeOptions = input.required<GenericSelectOption[]>();
  readonly modeHelp = input.required<string>();
  readonly penaltyLabel = input.required<string>();
  readonly penalty = input.required<boolean>();
  readonly usesWeights = input.required<boolean>();
  readonly multipleAnswers = input.required<boolean>();
  readonly positiveWeightsSum = input.required<number>();
  readonly negativeWeightsSum = input.required<number>();
  readonly invalidWeightRange = input.required<boolean>();
  readonly weightsValid = input.required<boolean>();
  readonly weights = input.required<readonly number[]>();
  readonly correctIndexes = input.required<readonly number[]>();
  readonly correctIndex = input.required<number>();
  readonly errors = input.required<Readonly<Record<string, string>>>();
  readonly modeChanged = output<MultipleChoiceScoringMode>();
  readonly penaltyChanged = output<boolean>();
  readonly splitWeights = output<void>();
  readonly correctToggled = output<number>();
  readonly optionChanged = output<{ index: number; value: string }>();
  readonly weightChanged = output<{ index: number; value: number }>();
  readonly optionRemoved = output<number>();
  readonly optionAdded = output<void>();

  error(field: string): string {
    return this.errors()[field] ?? '';
  }

  isCorrect(index: number): boolean {
    switch (this.mode()) {
      case 'SINGLE':
        return this.correctIndex() === index;
      case 'WEIGHTED':
        return (this.weights()[index] ?? 0) > 0;
      default:
        return this.correctIndexes().includes(index);
    }
  }

  weight(index: number): string {
    return (this.weights()[index] ?? 0).toString();
  }
}
