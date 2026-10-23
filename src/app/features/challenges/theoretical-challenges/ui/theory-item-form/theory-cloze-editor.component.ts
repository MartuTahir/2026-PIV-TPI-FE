import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSegmented,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';
import { CLOZE_BLANK, CLOZE_BLANK_TYPES } from '../../data-access/theory-bank.models';
import type { ClozeBlankDraft } from './theory-item-form.component';

import { TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
/** Cloze editor view; draft mutations and request construction remain in the form. */
@Component({
  selector: 'app-theory-cloze-editor',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSegmented,
    GenericSelect,
    GenericTextarea,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './theory-cloze-editor.component.html',
  styleUrl: './theory-cloze-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryClozeEditorComponent {
  readonly text = input.required<string>();
  readonly blanks = input.required<readonly ClozeBlankDraft[]>();
  readonly typeOptions = input.required<GenericSelectOption[]>();
  readonly pointsSum = input.required<number>();
  readonly totalPoints = input.required<number>();
  readonly errors = input.required<Readonly<Record<string, string>>>();
  readonly blankErrors = input.required<readonly string[]>();
  readonly textChanged = output<string>();
  readonly splitPoints = output<void>();
  readonly blankChanged = output<{ index: number; patch: Partial<ClozeBlankDraft> }>();
  readonly correctOptionSet = output<{ blankIndex: number; optionIndex: number }>();
  readonly optionChanged = output<{ blankIndex: number; optionIndex: number; value: string }>();
  readonly optionAdded = output<number>();
  readonly optionRemoved = output<{ blankIndex: number; optionIndex: number }>();
  readonly answerChanged = output<{ blankIndex: number; answerIndex: number; value: string }>();
  readonly answerAdded = output<number>();
  readonly answerRemoved = output<{ blankIndex: number; answerIndex: number }>();

  /** Adds a gap marker at the end of the text; the form makes one more gap for it. */
  insertMarker(): void {
    const current = this.text();
    const spaced = current === '' || current.endsWith(' ');
    this.textChanged.emit(`${current}${spaced ? '' : ' '}${CLOZE_BLANK} `);
  }

  error(field: string): string {
    return this.errors()[field] ?? '';
  }

  blankError(index: number): string {
    return this.blankErrors()[index] ?? '';
  }

  typeChanged(index: number, type: string): void {
    const selectedType = CLOZE_BLANK_TYPES.find(candidate => candidate === type);
    if (selectedType) {
      this.blankChanged.emit({ index, patch: { type: selectedType } });
    }
  }
}
