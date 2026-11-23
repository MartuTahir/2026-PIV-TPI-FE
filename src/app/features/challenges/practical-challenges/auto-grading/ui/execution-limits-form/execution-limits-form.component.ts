import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { disabled, form, FormField, required } from '@angular/forms/signals';

import {
  GenericCallout,
  GenericInput,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericStatusLabel,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { HelpHintBesideTitleDirective } from '../../../../../../core/ui/help-hint/help-hint-beside-title.directive';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { GradingProfile } from '../../data-access/auto-grading.models';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';

/**
 * Internal form model for the execution limits form.
 */
export interface ExecutionLimitsFormModel {
  readonly profileId: string;
  readonly timeoutSec: string;
  readonly memoryMb: string;
}

/**
 * Presentational form component for selecting an execution profile and configuring limits.
 * Pure visual component; coordinates user inputs via outputs.
 * Uses Signal Forms while ensuring the store inputs remain the single source of truth.
 */
/**
 * Text of a custom limit input: empty while a preset is chosen. What the teacher typed stays while
 * it is the value in force, so typing "100" does not lose the "10" that matches a preset on the way.
 * @param current limit in force
 * @param options presets of the profile
 * @param typed text the input had
 * @returns the text the input shows
 */
function customText(
  current: number | null,
  options: readonly number[],
  typed: string | undefined,
): string {
  if (current === null) {
    return '';
  }
  if (typed !== undefined && typed.trim() !== '' && Number(typed.trim()) === current) {
    return typed;
  }
  return options.includes(current) ? '' : String(current);
}

/**
 * Space-separated ids for `aria-describedby`, keeping only the ones that are rendered.
 * @param hintId id of the min/max hint
 * @param hasHint whether the hint is rendered
 * @param errorId id of the error message
 * @param hasError whether the error is rendered
 * @returns the ids, or an empty string
 */
function describedBy(hintId: string, hasHint: boolean, errorId: string, hasError: boolean): string {
  return [hasHint ? hintId : '', hasError ? errorId : ''].filter(Boolean).join(' ');
}

@Component({
  selector: 'app-execution-limits-form',
  standalone: true,
  imports: [
    GenericSpinner,
    FormField,
    GenericCallout,
    GenericInput,
    GenericSelect,
    GenericSegmented,
    GenericStatusLabel,
    HelpHintBesideTitleDirective,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './execution-limits-form.component.html',
  styleUrl: './execution-limits-form.component.css',
})
export class ExecutionLimitsFormComponent {
  private readonly i18n = inject(I18nPort);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  readonly profiles = input<readonly GradingProfile[]>([]);
  readonly selectedProfileId = input<string | null>(null);
  readonly timeoutSec = input<number | null>(null);
  readonly memoryMb = input<number | null>(null);
  readonly timeoutOptions = input<readonly number[]>([]);
  readonly memoryOptions = input<readonly number[]>([]);
  readonly timeoutMax = input<number | null>(null);
  readonly memoryMax = input<number | null>(null);
  /** Profile minimums; null when the Sandbox declares none. */
  readonly timeoutMin = input<number | null>(null);
  readonly memoryMin = input<number | null>(null);
  /** True when a saved limit was below the profile minimum and was raised to the default. */
  readonly limitsRaised = input(false);
  readonly disabled = input<boolean>(false);
  /** Sandbox error texts of `profile`, `limits.timeoutSec` and `limits.memoryMb` (HU-8.3-T9). */
  readonly profileServerError = input('');
  readonly timeoutServerError = input('');
  readonly memoryServerError = input('');
  /** True while the execution targets are being requested. */
  readonly targetsLoading = input(false);
  /** The CIs the challenge can run on (Jenkins, GitHub Actions); empty hides the field. */
  readonly targetOptions = input<GenericSegmentedOption[]>([]);
  /** Value of the chosen CI. */
  readonly selectedTarget = input('');
  /** Whether the target can no longer change, and why (real student submissions exist). */
  readonly targetLockedReason = input('');
  /** Why the assignment failed, as text. */
  readonly targetError = input('');

  readonly profileChange = output<string>();
  readonly timeoutChange = output<number>();
  readonly memoryChange = output<number>();
  /** The teacher chose another CI. */
  readonly targetChange = output<string>();
  /** True while a custom ("Otro") timeout or memory value is invalid, so the host blocks saving. */
  readonly customLimitInvalidChange = output<boolean>();

  /**
   * Value of the custom timeout input, empty when a preset is selected.
   */
  readonly timeoutCustomValue = linkedSignal<
    { current: number | null; options: readonly number[] },
    string
  >({
    source: () => ({ current: this.timeoutSec(), options: this.timeoutOptions() }),
    computation: (source, previous) => customText(source.current, source.options, previous?.value),
  });

  /**
   * Value of the custom memory input, empty when a preset is selected.
   */
  readonly memoryCustomValue = linkedSignal<
    { current: number | null; options: readonly number[] },
    string
  >({
    source: () => ({ current: this.memoryMb(), options: this.memoryOptions() }),
    computation: (source, previous) => customText(source.current, source.options, previous?.value),
  });

  readonly timeoutCustomError = signal('');
  readonly memoryCustomError = signal('');
  private lastCustomLimitInvalid = false;

  /** Ids the "Otro" timeout input is described by: the min/max hint, plus the error when shown. */
  readonly timeoutDescribedBy = computed(() =>
    describedBy(
      'execution-limits-timeout-hint',
      this.timeoutMin() !== null || this.timeoutMax() !== null,
      'execution-limits-timeout-custom-error',
      this.timeoutCustomError() !== '',
    ),
  );

  /** Ids the "Otro" memory input is described by: the min/max hint, plus the error when shown. */
  readonly memoryDescribedBy = computed(() =>
    describedBy(
      'execution-limits-memory-hint',
      this.memoryMin() !== null || this.memoryMax() !== null,
      'execution-limits-memory-custom-error',
      this.memoryCustomError() !== '',
    ),
  );

  /**
   * Internal Signal Forms model kept in sync with external inputs via linkedSignal.
   */
  readonly formModel = linkedSignal<ExecutionLimitsFormModel>(() => ({
    profileId: this.selectedProfileId() ?? '',
    timeoutSec: this.timeoutSec() !== null ? String(this.timeoutSec()) : '',
    memoryMb: this.memoryMb() !== null ? String(this.memoryMb()) : '',
  }));

  /**
   * Signal Form schema with validation and disabled rules.
   */
  readonly executionForm = form(this.formModel, path => {
    disabled(path.profileId, () => this.disabled());
    disabled(path.timeoutSec, () => this.disabled());
    disabled(path.memoryMb, () => this.disabled());
    required(path.profileId);
  });

  /**
   * Options formatted for `GenericSelect`.
   */
  readonly profileOptions = computed<GenericSelectOption[]>(() =>
    this.profiles().map(profile => ({
      value: profile.id,
      label: profile.displayName,
    })),
  );

  /**
   * Validation error message for `GenericSelect`.
   * Signal Forms outputs errors for required(path.profileId) when empty; without a local error the
   * Sandbox one is shown.
   */
  readonly profileError = computed(() => {
    const errors = this.executionForm.profileId().errors();
    if (errors.length === 0) {
      return this.profileServerError();
    }
    return this.i18n.t('autoGrading.validation.profileRequired');
  });

  /**
   * Time limit options formatted for `GenericSegmented` with translated units and bridged disabled state.
   */
  readonly timeoutSegmentOptions = computed<GenericSegmentedOption[]>(() =>
    this.timeoutOptions().map(sec => ({
      value: String(sec),
      label: this.i18n.t('autoGrading.timeoutUnit', { n: sec }),
      disabled: this.disabled(),
    })),
  );

  /**
   * Memory limit options formatted for `GenericSegmented` with translated units and bridged disabled state.
   */
  readonly memorySegmentOptions = computed<GenericSegmentedOption[]>(() =>
    this.memoryOptions().map(mb => ({
      value: String(mb),
      label: this.i18n.t('autoGrading.memoryUnit', { n: mb }),
      disabled: this.disabled(),
    })),
  );

  /**
   * Emits profile change when a new option is chosen.
   *
   * @param profileId selected profile id
   */
  onProfileChange(profileId: string): void {
    if (profileId) {
      this.profileChange.emit(profileId);
    }
  }

  /**
   * Emits numeric timeout change when a segmented button is chosen.
   *
   * @param value selected option string value
   */
  onTimeoutChange(value: string): void {
    this.setTimeoutError('');
    this.timeoutCustomValue.set('');
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      this.timeoutChange.emit(numericValue);
    }
  }

  /**
   * Emits numeric memory change when a segmented button is chosen.
   *
   * @param value selected option string value
   */
  onMemoryChange(value: string): void {
    this.setMemoryError('');
    this.memoryCustomValue.set('');
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      this.memoryChange.emit(numericValue);
    }
  }

  /**
   * Validates and emits numeric timeout change when custom input is edited.
   *
   * @param raw custom input string value
   */
  onTimeoutCustomChange(raw: string): void {
    this.timeoutCustomValue.set(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      this.setTimeoutError(this.i18n.t('autoGrading.limitWholeNumber'));
      return;
    }

    const n = Number(trimmed);
    if (!/^-?\d+$/.test(trimmed) || n < 1) {
      this.setTimeoutError(this.i18n.t('autoGrading.limitWholeNumber'));
      return;
    }

    const max = this.timeoutMax();
    if (max !== null && n > max) {
      this.setTimeoutError(this.i18n.t('autoGrading.limitMaxTimeout', { n: max }));
      return;
    }

    const min = this.timeoutMin();
    if (min !== null && n < min) {
      this.setTimeoutError(this.i18n.t('autoGrading.limitMinTimeout', { n: min }));
      return;
    }

    this.setTimeoutError('');
    this.timeoutChange.emit(n);
  }

  /**
   * Validates and emits numeric memory change when custom input is edited.
   *
   * @param raw custom input string value
   */
  onMemoryCustomChange(raw: string): void {
    this.memoryCustomValue.set(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      this.setMemoryError(this.i18n.t('autoGrading.limitWholeNumber'));
      return;
    }

    const n = Number(trimmed);
    if (!/^-?\d+$/.test(trimmed) || n < 1) {
      this.setMemoryError(this.i18n.t('autoGrading.limitWholeNumber'));
      return;
    }

    const max = this.memoryMax();
    if (max !== null && n > max) {
      this.setMemoryError(this.i18n.t('autoGrading.limitMaxMemory', { n: max }));
      return;
    }

    const min = this.memoryMin();
    if (min !== null && n < min) {
      this.setMemoryError(this.i18n.t('autoGrading.limitMinMemory', { n: min }));
      return;
    }

    this.setMemoryError('');
    this.memoryChange.emit(n);
  }

  private setTimeoutError(message: string): void {
    this.timeoutCustomError.set(message);
    this.reportCustomLimitValidity();
  }

  private setMemoryError(message: string): void {
    this.memoryCustomError.set(message);
    this.reportCustomLimitValidity();
  }

  /** Tells the host, only when it changes, whether any custom limit is invalid. */
  private reportCustomLimitValidity(): void {
    const invalid = this.timeoutCustomError() !== '' || this.memoryCustomError() !== '';
    if (invalid !== this.lastCustomLimitInvalid) {
      this.lastCustomLimitInvalid = invalid;
      this.customLimitInvalidChange.emit(invalid);
    }
  }
}
