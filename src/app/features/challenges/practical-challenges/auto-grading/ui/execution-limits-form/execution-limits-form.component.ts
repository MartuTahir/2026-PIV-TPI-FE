import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { disabled, form, FormField, required } from '@angular/forms/signals';

import {
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { GradingProfile } from '../../data-access/auto-grading.models';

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
@Component({
  selector: 'app-execution-limits-form',
  standalone: true,
  imports: [FormField, GenericSelect, GenericSegmented, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './execution-limits-form.component.html',
  styleUrl: './execution-limits-form.component.css',
})
export class ExecutionLimitsFormComponent {
  private readonly i18n = inject(I18nPort);

  readonly profiles = input<readonly GradingProfile[]>([]);
  readonly selectedProfileId = input<string | null>(null);
  readonly timeoutSec = input<number | null>(null);
  readonly memoryMb = input<number | null>(null);
  readonly timeoutOptions = input<readonly number[]>([]);
  readonly memoryOptions = input<readonly number[]>([]);
  readonly disabled = input<boolean>(false);
  /** Sandbox error texts of `profile`, `limits.timeoutSec` and `limits.memoryMb` (HU-8.3-T9). */
  readonly profileServerError = input('');
  readonly timeoutServerError = input('');
  readonly memoryServerError = input('');
  /** Registered targets the challenge can run on, plus the "default" choice; empty hides the field. */
  readonly targetOptions = input<GenericSelectOption[]>([]);
  /** Value of the chosen target option. */
  readonly selectedTarget = input('');
  /** Whether the target can no longer change, and why (real student submissions exist). */
  readonly targetLockedReason = input('');
  /** Why the assignment failed, as text. */
  readonly targetError = input('');

  readonly profileChange = output<string>();
  readonly timeoutChange = output<number>();
  readonly memoryChange = output<number>();
  /** The teacher chose another target; the value is the option value, empty for the default. */
  readonly targetChange = output<string>();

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
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      this.memoryChange.emit(numericValue);
    }
  }
}
