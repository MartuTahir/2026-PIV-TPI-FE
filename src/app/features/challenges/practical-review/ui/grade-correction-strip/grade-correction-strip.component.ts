import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { GradeCorrection } from '../../data-access/code-review.models';

/**
 * The strip of the result card once the professor set the grade: the automatic grade struck
 * through, the professor's grade, and, when the reader may know them, the reason and the date.
 * The teacher also gets a link to change it again.
 */
@Component({
  selector: 'app-grade-correction-strip',
  imports: [GenericButton, TPipe],
  template: `
    <section
      class="strip"
      [attr.aria-label]="'practicalReview.outcome.gradeCorrection.strip.label' | t"
    >
      <div class="grades">
        @if (originalText(); as original) {
          <p class="grade">
            <span class="grade-label">
              {{ 'practicalReview.outcome.gradeCorrection.aiLabel' | t }}
            </span>
            <s class="grade-was num" [attr.aria-label]="wasLabel()">{{ original }}</s>
          </p>
          <span class="arrow" aria-hidden="true">→</span>
        }
        <p class="grade">
          <span class="grade-label">
            {{ 'practicalReview.outcome.gradeCorrection.strip.teacherLabel' | t }}
          </span>
          <strong class="grade-final num">{{ finalText() }}</strong>
        </p>
        @if (canChange()) {
          <generic-button class="change" variant="link" size="sm" (click)="changeRequested.emit()">
            {{ 'practicalReview.outcome.gradeCorrection.strip.change' | t }}
          </generic-button>
        }
      </div>
      @if (correction().reason; as reason) {
        <p class="reason">
          <span class="reason-label">
            {{ 'practicalReview.outcome.gradeCorrection.strip.reason' | t }}
          </span>
          {{ reason }}
        </p>
      }
      @if (whenText(); as when) {
        <p class="when">{{ when }}</p>
      }
    </section>
  `,
  styleUrl: './grade-correction-strip.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeCorrectionStripComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regional = inject(RegionalFormatService);

  readonly correction = input.required<GradeCorrection>();
  /** The teacher may reopen the correction; the student only reads it. */
  readonly canChange = input(false);
  readonly changeRequested = output<void>();

  readonly originalText = computed(() => {
    const original = this.correction().original;
    return original === null ? null : this.regional.number(original, '1.0-2');
  });
  readonly finalText = computed(() => this.regional.number(this.correction().final, '1.0-2'));
  readonly wasLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('practicalReview.outcome.gradeCorrection.was', {
      grade: this.originalText() ?? '',
    });
  });
  readonly whenText = computed(() => {
    this.i18n.lang();
    const at = this.correction().confirmedAt;
    return at === null
      ? null
      : this.i18n.t('practicalReview.outcome.gradeCorrection.strip.when', {
          date: this.regional.date(at),
        });
  });
}
