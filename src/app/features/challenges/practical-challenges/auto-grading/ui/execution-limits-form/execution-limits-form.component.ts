import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import {
  GenericCodeBlock,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSelect,
  GenericSelectOption,
  GenericText,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { GradingProfile } from '../../data-access/auto-grading.models';

let nextExecutionLimitsFormId = 0;

/**
 * Presentational form component for selecting an execution profile and configuring limits.
 * Pure visual component; coordinates user inputs via outputs.
 * The store inputs are the single source of truth.
 */
@Component({
  selector: 'app-execution-limits-form',
  standalone: true,
  imports: [GenericCodeBlock, GenericSelect, GenericSegmented, GenericText, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './execution-limits-form.component.html',
  styleUrl: './execution-limits-form.component.css',
})
export class ExecutionLimitsFormComponent {
  private readonly i18n = inject(I18nPort);
  private readonly instanceId = nextExecutionLimitsFormId++;

  readonly imageLabelId = `execution-limits-image-label-${this.instanceId}`;
  readonly timeoutLabelId = `execution-limits-timeout-label-${this.instanceId}`;
  readonly memoryLabelId = `execution-limits-memory-label-${this.instanceId}`;

  readonly profiles = input<readonly GradingProfile[]>([]);
  readonly selectedProfileId = input<string | null>(null);
  readonly image = input<string | null>(null);
  readonly timeoutSec = input<number | null>(null);
  readonly memoryMb = input<number | null>(null);
  readonly timeoutOptions = input<readonly number[]>([]);
  readonly memoryOptions = input<readonly number[]>([]);
  readonly disabled = input<boolean>(false);

  readonly profileChange = output<string>();
  readonly timeoutChange = output<number>();
  readonly memoryChange = output<number>();

  readonly profileSelect = viewChild<GenericSelect>('profileSelect');
  readonly timeoutSegmented = viewChild<GenericSegmented>('timeoutSegmented');
  readonly memorySegmented = viewChild<GenericSegmented>('memorySegmented');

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
   */
  readonly profileError = computed(() => {
    if (!this.selectedProfileId()) {
      return this.i18n.t('autoGrading.validation.profileRequired');
    }
    return '';
  });

  /**
   * String representation of selected timeout for GenericSegmented binding.
   */
  readonly selectedTimeoutString = computed(() =>
    this.timeoutSec() !== null ? String(this.timeoutSec()) : '',
  );

  /**
   * String representation of selected memory for GenericSegmented binding.
   */
  readonly selectedMemoryString = computed(() =>
    this.memoryMb() !== null ? String(this.memoryMb()) : '',
  );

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

  private isReverting = false;

  /**
   * Emits profile change when a new option is chosen.
   * Immediately resets the child control's value to the input value to ensure the store is the single source of truth.
   *
   * @param profileId selected profile id
   */
  onProfileChange(profileId: string): void {
    if (this.isReverting) {
      return;
    }
    if (profileId) {
      this.profileChange.emit(profileId);
    }
    this.isReverting = true;
    try {
      const current = this.selectedProfileId() ?? '';
      const select = this.profileSelect();
      if (select) {
        select.value.set(current);
        const nativeSelect = (
          select as unknown as { control?: () => { nativeElement: HTMLSelectElement } }
        ).control?.()?.nativeElement;
        if (nativeSelect) {
          nativeSelect.value = current;
        }
      }
    } finally {
      this.isReverting = false;
    }
  }

  /**
   * Emits numeric timeout change when a segmented button is chosen.
   * Immediately resets the child control's value to the input value to ensure the store is the single source of truth.
   *
   * @param value selected option string value
   */
  onTimeoutChange(value: string): void {
    if (this.isReverting) {
      return;
    }
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      this.timeoutChange.emit(numericValue);
    }
    this.isReverting = true;
    try {
      this.timeoutSegmented()?.value.set(this.selectedTimeoutString());
    } finally {
      this.isReverting = false;
    }
  }

  /**
   * Emits numeric memory change when a segmented button is chosen.
   * Immediately resets the child control's value to the input value to ensure the store is the single source of truth.
   *
   * @param value selected option string value
   */
  onMemoryChange(value: string): void {
    if (this.isReverting) {
      return;
    }
    const numericValue = Number(value);
    if (!Number.isNaN(numericValue)) {
      this.memoryChange.emit(numericValue);
    }
    this.isReverting = true;
    try {
      this.memorySegmented()?.value.set(this.selectedMemoryString());
    } finally {
      this.isReverting = false;
    }
  }
}
