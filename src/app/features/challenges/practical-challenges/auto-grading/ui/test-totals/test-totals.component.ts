import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericTooltip } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  computeTotals,
  MAX_TESTS,
  splitEvenly,
  totalsLimitErrors,
} from '../../data-access/totals/grading-totals';
import {
  GradingValidationErrorKind,
  ServerFieldError,
} from '../../data-access/validation/grading-validation.models';
import { GradingValidationStatus } from '../../data-access/validation/grading-validation.store-slice';
import { ValidationErrorsComponent } from '../validation-errors/validation-errors.component';

/**
 * Presentational header of the tests section (HU-8.3-T7, T9): the counters (tests and methods), the
 * sum of the weights (they are relative: the Sandbox normalizes them to 100), one line with what the Sandbox said about the configuration and the
 * even split button. The actions of the section (add a test and the other ways to add) are
 * projected next to the split button. It only reads its inputs and emits the split request; there
 * is no button to validate, since the configuration is checked as the teacher edits.
 */
@Component({
  selector: 'app-test-totals',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericTooltip, TPipe, ValidationErrorsComponent],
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
  /** Sandbox errors of `suites`, shown under the counters. */
  readonly serverErrors = input<readonly ServerFieldError[]>([]);
  /** `OVERLAP` errors of the last invalid answer. */
  readonly overlapCount = input(0);
  /** Tests the Sandbox flagged with at least one error in the last invalid answer. */
  readonly errorCardCount = input(0);
  /** Tests with a local validation error (weight below 1, empty name, ...), before any Sandbox answer. */
  readonly localErrorCount = input(0);

  /** Weight of each card in order, computed by {@link splitEvenly}. */
  readonly split = output<number[]>();

  readonly displayedServerErrors = computed(() =>
    this.serverErrors().filter(error => error.rule !== 'POINTS_SUM'),
  );

  /**
   * What the Sandbox said about the configuration, in one line: validating, no errors, or how many
   * tests have errors (and how many overlaps). Empty until it answers and while there are no tests.
   */
  readonly sandboxText = computed(() => {
    this.i18n.lang();
    const prefix = 'autoGrading.totals.sandbox';
    if (this.cards().length === 0) {
      return '';
    }
    switch (this.validationStatus()) {
      case 'validating':
        return this.i18n.t(`${prefix}Validating`);
      case 'valid':
        // The Sandbox only sees what the form can serialize; local errors must not read as "no errors".
        return this.i18n.t(this.localErrorCount() > 0 ? `${prefix}LocalErrors` : `${prefix}Ok`);
      case 'invalid': {
        const count = this.errorCardCount();
        const base =
          count === 1 ? this.i18n.t(`${prefix}One`) : this.i18n.t(`${prefix}Many`, { n: count });
        return this.overlapCount() > 0
          ? base + this.i18n.t(`${prefix}Overlaps`, { n: this.overlapCount() })
          : base;
      }
      default:
        return '';
    }
  });

  readonly totals = computed(() => computeTotals(this.cards()));
  readonly limitErrors = computed(() => totalsLimitErrors(this.totals()));
  readonly splitPoints = computed(() => splitEvenly(this.cards().length));

  /** "2 pruebas · 3 métodos": how many tests and methods there are, said once. */
  readonly countsText = computed(() => {
    this.i18n.lang();
    const { tests, methods } = this.totals();
    const prefix = 'autoGrading.totals.';
    const testsText =
      (tests === 1
        ? this.i18n.t(`${prefix}testsOne`)
        : this.i18n.t(`${prefix}testsMany`, { n: tests })) +
      (tests >= MAX_TESTS ? this.i18n.t(`${prefix}testsMax`) : '');
    const methodsText =
      methods === 1
        ? this.i18n.t(`${prefix}methodsOne`)
        : this.i18n.t(`${prefix}methodsMany`, { n: methods });
    return this.i18n.t(`${prefix}counts`, { tests: testsText, methods: methodsText });
  });

  /** "Los pesos suman 6 y se normalizan a 100.": how the weights add up, never a 100-based status. */
  readonly weightsText = computed(() => {
    this.i18n.lang();
    return this.i18n.t('autoGrading.totals.weights', { p: this.totals().points });
  });

  /** Why the split button is disabled, or an empty string when it is enabled. */
  readonly splitDisabledReason = computed(() => {
    this.i18n.lang();
    const count = this.cards().length;
    if (count === 0) {
      return this.i18n.t('autoGrading.totals.splitNoCards');
    }
    return count > MAX_TESTS ? this.i18n.t('autoGrading.totals.splitTooMany') : '';
  });

  /** Emits the even split; does nothing while the split is not possible. */
  onSplit(): void {
    const points = this.splitPoints();
    if (points !== null) {
      this.split.emit(points);
    }
  }
}
