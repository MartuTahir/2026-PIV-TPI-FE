import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { GradedWith } from '../../data-access/code-review.models';

/** Where the "retry the AI now" request stands. */
export type AiRetryState = 'idle' | 'done' | 'error';

/**
 * The reasons a teacher's key did not grade. `NO_TEACHER_KEY` is not one of them: it only says no
 * key was activated for the course, so the organization key grading is the normal case.
 */
const TEACHER_KEY_FALLBACK_REASONS: ReadonlySet<string> = new Set([
  'TEACHER_KEY_REJECTED',
  'TEACHER_KEY_UNAVAILABLE',
  'TEACHER_KEY_SUSPENDED',
  'TEACHER_KEY_NOT_ALLOWED',
]);

function isTeacherKeyFallback(reason: string | null | undefined): boolean {
  return !!reason && TEACHER_KEY_FALLBACK_REASONS.has(reason);
}

/**
 * What the teacher needs to know about the AI part of a correction: which key graded it (theirs or
 * the organization's after a fallback) and, while the AI is still pending, a way to ask for another
 * attempt right now. A student never sees this block: the page only draws it in teacher mode.
 */
@Component({
  selector: 'app-ai-grading-status',
  imports: [GenericButton, GenericCallout, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ai-grading-status.component.html',
  styleUrl: './ai-grading-status.component.css',
})
export class AiGradingStatusComponent {
  private readonly i18n = inject(I18nPort);

  /** Which key graded the AI criteria; null while nothing was graded or the back does not say. */
  readonly gradedWith = input<GradedWith | null>(null);
  /** Whether some AI criterion is still pending or waiting for review, so a retry makes sense. */
  readonly canRetry = input(false);
  readonly busy = input(false);
  readonly state = input<AiRetryState>('idle');

  readonly retry = output<void>();

  /** "Corrigió: tu key (modelo)" or the organization variants; null when there is nothing to say. */
  readonly gradedWithText = computed<string | null>(() => {
    this.i18n.lang();
    const graded = this.gradedWith();
    if (!graded) return null;
    const model = graded.modelId?.trim()
      ? graded.modelId.trim()
      : this.i18n.t('practicalReview.gradedWith.unknownModel');
    if (isTeacherKeyFallback(graded.fallbackReason)) {
      return this.i18n.t('practicalReview.gradedWith.fallback', { model });
    }
    switch (graded.credentialScope) {
      case 'PERSONAL':
        return this.i18n.t('practicalReview.gradedWith.personal', { model });
      case 'ORGANIZATION':
        return this.i18n.t('practicalReview.gradedWith.organization', { model });
      default:
        return null;
    }
  });

  readonly visible = computed(() => this.gradedWithText() !== null || this.canRetry());
}
