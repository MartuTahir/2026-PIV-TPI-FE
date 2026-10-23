import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GenericButton, GenericCallout, GenericInput } from '@2026-p4-fe/ui';
import { MatchingPair } from '../../data-access/theory-bank.models';

import { TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
/** Matching editor view; pair mutations and validation remain in the form. */
@Component({
  selector: 'app-theory-matching-editor',
  imports: [GenericButton, GenericCallout, GenericInput, HelpHintComponent, TPipe],
  templateUrl: './theory-matching-editor.component.html',
  styleUrl: './theory-matching-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryMatchingEditorComponent {
  readonly left = input.required<readonly string[]>();
  readonly right = input.required<readonly string[]>();
  readonly pairs = input.required<readonly MatchingPair[]>();
  readonly errors = input.required<Readonly<Record<string, string>>>();
  readonly addLeft = output<void>();
  readonly removeLeft = output<number>();
  readonly updateLeft = output<{ index: number; value: string }>();
  readonly addRight = output<void>();
  readonly removeRight = output<number>();
  readonly updateRight = output<{ index: number; value: string }>();
  readonly pairChanged = output<{ left: string; right: string }>();

  error(field: string): string {
    return this.errors()[field] ?? '';
  }

  matchedRight(left: string): string {
    return this.pairs().find(pair => pair.left === left)?.right ?? '';
  }
}
