import { ChangeDetectionStrategy, Component, input, output, viewChild } from '@angular/core';
import { TPipe } from '../../../../../core/i18n';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import {
  FieldErrors,
  TheoryItem,
  TheoryItemBase,
  TheoryItemRequest,
} from '../../data-access/theory-bank.models';
import { GradeScale } from '../../data-access/grade-scale';
import { MechanicKey } from '../arcade-walkway/mechanic-labels';
import { statementText } from '../../data-access/statement-code';
import { TheoryItemFormComponent } from '../theory-item-form/theory-item-form.component';
import { TheoryQuestionViewComponent } from '../theory-question-view/theory-question-view.component';

import { QuizSelection } from './quiz-selection-card.models';

/** Presents one selected question while the composition page owns its state. */
@Component({
  selector: 'li[app-quiz-selection-card]',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericSpinner,
    TheoryItemFormComponent,
    TheoryQuestionViewComponent,
    TPipe,
  ],
  templateUrl: './quiz-selection-card.component.html',
  styleUrl: './quiz-selection-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizSelectionCardComponent {
  readonly selection = input.required<QuizSelection>();
  readonly index = input.required<number>();
  readonly statement = input.required<string>();
  readonly typeText = input.required<string>();
  readonly complete = input.required<boolean>();
  readonly expanded = input.required<boolean>();
  readonly modality = input<string>('');
  readonly mechanic = input<MechanicKey | null>(null);
  readonly mechanicLabels = input.required<Readonly<Record<MechanicKey, string>>>();
  readonly mechanicHints = input.required<Readonly<Record<MechanicKey, string>>>();
  readonly problems = input<readonly string[]>([]);
  readonly fieldErrors = input<FieldErrors>({});
  readonly preview = input<TheoryItem | null>(null);
  readonly previewLoading = input(false);
  readonly previewError = input(false);
  readonly previewOpen = input(false);
  readonly previewPoints = input<number | undefined>();
  readonly gradeScale = input.required<GradeScale>();

  readonly toggleEditor = output<string>();
  readonly remove = output<string>();
  readonly previewChange = output<{ item: TheoryItemBase; open: boolean }>();

  private readonly itemForm = viewChild(TheoryItemFormComponent);

  /** Returns the mounted draft editor so its owner can validate and save it. */
  getForm(): TheoryItemFormComponent | undefined {
    return this.itemForm();
  }

  draftPreview(): TheoryItemRequest | null {
    return this.itemForm()?.buildRequest() ?? null;
  }

  displayStatement(): string {
    const current = this.statement();
    if (current) return current;
    const selection = this.selection();
    return selection.kind === 'draft' ? '' : statementText(selection.item.statement);
  }
}
