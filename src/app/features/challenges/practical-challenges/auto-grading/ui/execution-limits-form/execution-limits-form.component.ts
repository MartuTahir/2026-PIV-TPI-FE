import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';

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
  readonly image = input<string | null>(null);
  readonly timeoutSec = input<number | null>(null);
  readonly memoryMb = input<number | null>(null);
  readonly timeoutOptions = input<readonly number[]>([]);
  readonly memoryOptions = input<readonly number[]>([]);

  readonly profileChange = output<string>();
  readonly timeoutChange = output<number>();
  readonly memoryChange = output<number>();

  /**
   * Internal Signal Forms model kept in sync with the external inputs.
   */
  private readonly formModel = linkedSignal<ExecutionLimitsFormModel>(() => ({
    profileId: this.selectedProfileId() ?? '',
    timeoutSec: this.timeoutSec() !== null ? String(this.timeoutSec()) : '',
    memoryMb: this.memoryMb() !== null ? String(this.memoryMb()) : '',
  }));

  /**
   * Signal Form schema instance.
   */
  readonly executionForm = form(this.formModel);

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
   * Time limit options formatted for `GenericSegmented` with translated units.
   */
  readonly timeoutSegmentOptions = computed<GenericSegmentedOption[]>(() =>
    this.timeoutOptions().map(sec => ({
      value: String(sec),
      label: this.i18n.t('autoGrading.timeoutUnit', { n: sec }),
    })),
  );

  /**
   * Memory limit options formatted for `GenericSegmented` with translated units.
   */
  readonly memorySegmentOptions = computed<GenericSegmentedOption[]>(() =>
    this.memoryOptions().map(mb => ({
      value: String(mb),
      label: this.i18n.t('autoGrading.memoryUnit', { n: mb }),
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
