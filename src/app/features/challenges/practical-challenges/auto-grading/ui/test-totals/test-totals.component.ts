import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericStatusIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  computeTotals,
  MAX_SPLIT_CARDS,
  splitEvenly,
  totalsLimitErrors,
  totalsStatus,
} from '../../data-access/totals/grading-totals';
import {
  GradingValidationErrorKind,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { GradingValidationStatus } from '../../data-access/validation/grading-validation.store-slice';
import { ValidationErrorsComponent } from '../validation-errors/validation-errors.component';

/**
 * Presentational header of the tests section (HU-8.3-T7, T9): counters, points status, Sandbox
 * caps, the overlaps indicator, the even split button and the "Validar" button with the result of
 * the Sandbox validation. It only reads its inputs and emits the split and the validation request.
 */
@Component({
  selector: 'app-test-totals',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericStatusIcon,
    GenericTooltip,
    TPipe,
    ValidationErrorsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './test-totals.component.html',
  styleUrl: './test-totals.component.css',
})
export class TestTotalsComponent {
  private readonly i18n = inject(I18nPort);

  readonly cards = input<readonly TestCard[]>([]);
  /** Status of the Sandbox validation of the current `grading.yml` (HU-8.3-T9). */
  readonly validationStatus = input<GradingValidationStatus>('idle');
  /** Why the last validation could not run, when the status is `error`. */
  readonly validationErrorKind = input<GradingValidationErrorKind | null>(null);
  /** Sandbox errors of `suites` (for example `POINTS_SUM`), shown under the counters. */
  readonly serverErrors = input<readonly ServerFieldError[]>([]);
  /** `OVERLAP` errors of the last invalid answer. */
  readonly overlapCount = input(0);
  /** Total errors of the last invalid answer, including the ones the Sandbox did not send. */
  readonly errorCount = input(0);

  /** Points of each card in order, computed by {@link splitEvenly}. */
  readonly split = output<number[]>();
  /** The "Validar" button was pressed. */
  readonly validate = output<void>();

  readonly validating = computed(() => this.validationStatus() === 'validating');

  readonly displayedServerErrors = computed(() =>
    this.serverErrors().filter(error => error.rule !== 'POINTS_SUM'),
  );

  readonly validateDisabled = computed(() => this.validating() || this.totals().points !== 100);

  readonly validateDisabledReason = computed(() => {
    this.i18n.lang();
    if (this.totals().points !== 100) {
      return this.i18n.t('autoGrading.totals.validateNeeds100');
    }
    return '';
  });

  /** Overlaps indicator of T7: not validated, none, or the number of `OVERLAP` errors. */
  readonly overlapsText = computed(() => {
    this.i18n.lang();
    const status = this.validationStatus();
    const value =
      status === 'invalid' && this.overlapCount() > 0
        ? String(this.overlapCount())
        : status === 'valid' || status === 'invalid'
          ? this.i18n.t('autoGrading.totals.overlapsNone')
          : this.i18n.t('autoGrading.totals.overlapsNotValidated');
    return this.i18n.t('autoGrading.totals.overlaps', { value });
  });

  /** Result of the last answer, announced politely; empty while there is none. */
  readonly validationResultText = computed(() => {
    this.i18n.lang();
    switch (this.validationStatus()) {
      case 'valid':
        return this.i18n.t('autoGrading.totals.validationValid');
      case 'invalid':
        return this.errorCount() === 1
          ? this.i18n.t('autoGrading.totals.validationInvalidOne')
          : this.i18n.t('autoGrading.totals.validationInvalid', { n: this.errorCount() });
      default:
        return '';
    }
  });

  readonly totals = computed(() => computeTotals(this.cards()));
  readonly status = computed(() => totalsStatus(this.totals().points));
  /** Same glyph and colour the callouts use, so the status reads the same in every appearance. */
  readonly statusTone = computed<'success' | 'warning' | 'danger'>(() => {
    const { kind } = this.status();
    return kind === 'complete' ? 'success' : kind === 'over' ? 'danger' : 'warning';
  });
  readonly limitErrors = computed(() => totalsLimitErrors(this.totals()));
  readonly splitPoints = computed(() => splitEvenly(this.cards().length));

  readonly countsText = computed(() => {
    this.i18n.lang();
    const { tests, methods } = this.totals();
    return this.i18n.t('autoGrading.totals.counts', { n: tests, m: methods });
  });

  readonly pointsStatusText = computed(() => {
    this.i18n.lang();
    const { points } = this.totals();
    const { kind, amount } = this.status();
    return kind === 'complete'
      ? this.i18n.t('autoGrading.totals.complete', { p: points })
      : this.i18n.t(amount === 1 ? `autoGrading.totals.${kind}One` : `autoGrading.totals.${kind}`, {
          n: amount,
          p: points,
        });
  });

  readonly summary = computed(() => `${this.countsText()} · ${this.pointsStatusText()}`);

  /** Why the split button is disabled, or an empty string when it is enabled. */
  readonly splitDisabledReason = computed(() => {
    this.i18n.lang();
    const count = this.cards().length;
    if (count === 0) {
      return this.i18n.t('autoGrading.totals.splitNoCards');
    }
    return count > MAX_SPLIT_CARDS ? this.i18n.t('autoGrading.totals.splitTooMany') : '';
  });

  /** Emits the even split; does nothing while the split is not possible. */
  onSplit(): void {
    const points = this.splitPoints();
    if (points !== null) {
      this.split.emit(points);
    }
  }
}
