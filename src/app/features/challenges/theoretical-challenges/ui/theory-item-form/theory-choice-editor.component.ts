import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';
import { MultipleChoiceScoringMode } from '../../data-access/theory-bank.models';
import type { McKind } from './theory-item-form.component';

import { TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
/** Multiple-choice editor view; scoring state and validation stay in the form. */
@Component({
  selector: 'app-theory-choice-editor',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericInput,
    GenericSelect,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './theory-choice-editor.component.html',
  styleUrl: './theory-choice-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryChoiceEditorComponent {
  readonly options = input.required<readonly string[]>();
  readonly mode = input.required<MultipleChoiceScoringMode>();
  /** One correct, several correct, or weights: what the select shows. */
  readonly kind = input.required<string>();
  readonly modeOptions = input.required<GenericSelectOption[]>();
  readonly modeHelp = input.required<string>();
  /** With several correct answers, whether each right option earns its share. */
  readonly partial = input.required<boolean>();
  /** Short label of the penalty checkbox. */
  readonly penaltyLabel = input.required<string>();
  /** What the penalty does, with an example, in the help beside the checkbox. */
  readonly penaltyHelp = input.required<string>();
  readonly penalty = input.required<boolean>();
  readonly usesWeights = input.required<boolean>();
  readonly multipleAnswers = input.required<boolean>();
  readonly positiveWeightsSum = input.required<number>();
  readonly negativeWeightsSum = input.required<number>();
  readonly invalidWeightRange = input.required<boolean>();
  readonly weightsValid = input.required<boolean>();
  readonly weights = input.required<readonly number[]>();
  /** The correct options whose weight is fixed; the rest share what is left of the 100 %. */
  readonly weightLocks = input<readonly number[]>([]);
  readonly correctIndexes = input.required<readonly number[]>();
  readonly correctIndex = input.required<number>();
  readonly errors = input.required<Readonly<Record<string, string>>>();
  readonly kindChanged = output<McKind>();
  readonly partialChanged = output<boolean>();
  readonly penaltyChanged = output<boolean>();
  readonly splitWeights = output<void>();
  readonly correctToggled = output<number>();
  readonly optionChanged = output<{ index: number; value: string }>();
  readonly weightChanged = output<{ index: number; value: number }>();
  readonly weightLockToggled = output<number>();
  readonly optionRemoved = output<number>();
  readonly optionAdded = output<void>();

  onKindChange(value: string): void {
    if (value === 'SINGLE' || value === 'MULTIPLE' || value === 'WEIGHTED') {
      this.kindChanged.emit(value);
    }
  }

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

  isWeightLocked(index: number): boolean {
    return this.weightLocks().includes(index);
  }

  weight(index: number): string {
    return (this.weights()[index] ?? 0).toString();
  }
}
