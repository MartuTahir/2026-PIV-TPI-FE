import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { readGradeDraft } from '../../data-access/grade-adjustment.rules';

const KEY = 'practicalReview.code.review.grade';

/**
 * The optional "adjust the grade" section of the teacher's review: the grade in force, the one
 * the re-correction gave, and the final grade with its optional reason.
 *
 * <p>It only edits two strings. The parent reads them with `readGradeDraft`, so the section stays
 * out of the way when both are empty and demands the grade as soon as a reason is typed.
 *
 * <p>When the attempt failed a required minimum of its grading plan, a new grade alone keeps it
 * failed: the section says so and offers to waive the minimums, explaining what that does.
 */
@Component({
  selector: 'app-grade-adjustment-form',
  imports: [GenericButton, GenericCallout, GenericCheckbox, GenericInput, GenericTextarea, TPipe],
  template: `
    <section class="grade" [attr.aria-label]="title()">
      <h3 class="grade-title">{{ title() }}</h3>
      <dl class="facts">
        <div class="fact">
          <dt>{{ 'practicalReview.code.review.grade.current' | t }}</dt>
          <dd>{{ currentText() }}</dd>
        </div>
        @if (regradeQuality() !== null) {
          <div class="fact">
            <dt>{{ 'practicalReview.code.review.grade.regraded' | t }}</dt>
            <dd>
              {{ regradeQuality() }}
              <generic-button
                variant="link"
                size="sm"
                [disabled]="disabled()"
                (click)="useRegrade()"
              >
                {{ 'practicalReview.code.review.grade.useRegrade' | t }}
              </generic-button>
            </dd>
          </div>
        }
      </dl>
      <generic-input
        inputmode="decimal"
        autocomplete="off"
        [label]="'practicalReview.code.review.grade.finalLabel' | t"
        [hint]="'practicalReview.code.review.grade.finalHint' | t"
        [value]="quality()"
        [error]="qualityError()"
        [disabled]="disabled()"
        (valueChange)="quality.set($event)"
      />
      <generic-textarea
        [label]="'practicalReview.code.review.grade.reasonLabel' | t"
        [rows]="3"
        [value]="reason()"
        [error]="reasonError()"
        [disabled]="disabled()"
        (valueChange)="reason.set($event)"
      />
      @if (minimumsFailed()) {
        <div class="minimums">
          <generic-callout tone="warning" density="compact">
            {{ 'practicalReview.code.review.grade.minimums.failedNotice' | t }}
          </generic-callout>
          <generic-checkbox
            [label]="'practicalReview.code.review.grade.minimums.waiveLabel' | t"
            [checked]="minimumsWaived()"
            [disabled]="disabled()"
            (checkedChange)="minimumsWaived.set($event)"
          />
          @if (minimumsWaived()) {
            <generic-callout tone="info" density="compact">
              {{ 'practicalReview.code.review.grade.minimums.waiveNotice' | t }}
            </generic-callout>
          }
        </div>
      }
    </section>
  `,
  styleUrl: './grade-adjustment-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeAdjustmentFormComponent {
  private readonly i18n = inject(I18nPort);

  /** The grade in force (the newest confirmed revision, or the automatic correction). */
  readonly currentQuality = input<number | null>(null);
  /** The grade the re-correction with the suggestions gave, when there is one. */
  readonly regradeQuality = input<number | null>(null);
  /** Whether the attempt met the required minimums of its plan; null when it has no such fact. */
  readonly requiredMinimumsMet = input<boolean | null>(null);
  readonly disabled = input(false);

  /** What the teacher typed. Empty in both is "do not adjust". */
  readonly quality = model('');
  readonly reason = model('');
  /** The teacher waives the failed minimums; only offered when the attempt failed one. */
  readonly minimumsWaived = model(false);

  readonly title = computed(() => this.i18n.t(`${KEY}.title`));
  readonly minimumsFailed = computed(() => this.requiredMinimumsMet() === false);
  readonly currentText = computed(() => {
    const value = this.currentQuality();
    return value === null ? this.i18n.t(`${KEY}.none`) : String(value);
  });

  private readonly draft = computed(() => readGradeDraft(this.quality(), this.reason()));
  readonly qualityError = computed(() => {
    const problem = this.draft().qualityProblem;
    return problem === null ? '' : this.i18n.t(`${KEY}.errors.quality.${problem}`);
  });
  readonly reasonError = computed(() => {
    const problem = this.draft().reasonProblem;
    return problem === null ? '' : this.i18n.t(`${KEY}.errors.reason.${problem}`);
  });

  /** Takes the re-corrected grade as the final one; the teacher can still edit it. */
  useRegrade(): void {
    const value = this.regradeQuality();
    if (value !== null) this.quality.set(String(value));
  }
}
