import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';

import { GenericButton, GenericCallout, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { readGradeDraft } from '../../data-access/grade-adjustment.rules';

const KEY = 'practicalReview.code.review.grade';

/**
 * The optional "adjust the grade" section of the teacher's review: the grade in force, the one
 * the re-correction gave, and the final grade with its reason.
 *
 * <p>It only edits two strings. The parent reads them with `readGradeDraft`, so the section stays
 * out of the way when both are empty and demands the reason as soon as a grade is typed.
 */
@Component({
  selector: 'app-grade-adjustment-form',
  imports: [GenericButton, GenericCallout, GenericInput, GenericTextarea, TPipe],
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
      <generic-callout tone="info" density="compact">
        {{ 'practicalReview.code.review.grade.held' | t }}
      </generic-callout>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .grade {
      display: grid;
      gap: var(--space-3);
      padding-top: var(--space-3);
      border-top: 1px solid var(--tpi-border);
    }
    .grade-title {
      margin: 0;
      font-size: var(--fs-body);
      font-weight: 600;
    }
    .facts {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4);
      margin: 0;
    }
    .fact dt {
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small);
    }
    .fact dd {
      margin: 0;
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradeAdjustmentFormComponent {
  private readonly i18n = inject(I18nPort);

  /** The grade in force (the newest confirmed revision, or the automatic correction). */
  readonly currentQuality = input<number | null>(null);
  /** The grade the re-correction with the suggestions gave, when there is one. */
  readonly regradeQuality = input<number | null>(null);
  readonly disabled = input(false);

  /** What the teacher typed. Empty in both is "do not adjust". */
  readonly quality = model('');
  readonly reason = model('');

  readonly title = computed(() => this.i18n.t(`${KEY}.title`));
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
