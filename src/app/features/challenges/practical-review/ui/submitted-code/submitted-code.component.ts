import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCodeBlock, GenericEmptyState, GenericSelect } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { SubmissionFile } from '../../data-access/attempt-feedback.models';
import { ReadFailure } from '../../data-access/attempt-feedback.rules';

/** State of the on-demand code read, independent from the grade and the feedback. */
export type CodeState = 'loading' | 'ready' | 'unavailable' | 'failed';

const LANGUAGES: Readonly<Record<string, string>> = {
  java: 'java',
  py: 'python',
  js: 'js',
  ts: 'ts',
  kt: 'kotlin',
  xml: 'xml',
  json: 'json',
  md: 'md',
};

/**
 * Read-only view of the frozen submission. The content goes to `generic-code-block` as plain
 * text, never as HTML, and nothing here can edit, run or open the attempt.
 */
@Component({
  selector: 'app-submitted-code',
  imports: [GenericButton, GenericCodeBlock, GenericEmptyState, GenericSelect, TPipe],
  templateUrl: './submitted-code.component.html',
  styleUrl: './submitted-code.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmittedCodeComponent {
  readonly state = input.required<CodeState>();
  /** Why the code is not shown; drives the message. */
  readonly failure = input<ReadFailure | 'noFiles' | 'notAvailable' | null>(null);
  readonly files = input<readonly SubmissionFile[]>([]);
  readonly selectedPath = input<string | null>(null);

  readonly selected = output<string>();
  readonly retry = output<void>();

  readonly current = computed(
    () => this.files().find(file => file.path === this.selectedPath()) ?? this.files()[0] ?? null,
  );

  readonly options = computed(() =>
    this.files().map(file => ({ value: file.path, label: file.path })),
  );

  readonly language = computed(() => {
    const path = this.current()?.path ?? '';
    return LANGUAGES[path.split('.').pop()?.toLowerCase() ?? ''] ?? '';
  });

  readonly messageKey = computed(() => {
    switch (this.failure()) {
      case 'conflict':
        return 'practicalReview.code.noSubmission';
      case 'tooLarge':
        return 'practicalReview.code.tooLarge';
      case 'serviceDown':
        return 'practicalReview.code.serviceDown';
      case 'noFiles':
      case 'notAvailable':
        return 'practicalReview.code.notAvailable';
      default:
        return 'practicalReview.code.failed';
    }
  });
}
