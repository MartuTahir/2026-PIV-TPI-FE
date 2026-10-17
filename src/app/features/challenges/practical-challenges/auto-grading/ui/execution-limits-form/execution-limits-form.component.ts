import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { disabled, form, FormField, required } from '@angular/forms/signals';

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
  imports: [FormField, GenericCodeBlock, GenericSelect, GenericSegmented, GenericText, TPipe],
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

  readonly interactionVersion = signal(0);
  private isReverting = false;

  /**
   * Internal Signal Forms model kept in sync with external inputs via linkedSignal.
   */
  readonly formModel = linkedSignal<ExecutionLimitsFormModel>(() => {
    this.interactionVersion();
    return {
      profileId: this.selectedProfileId() ?? '',
      timeoutSec: this.timeoutSec() !== null ? String(this.timeoutSec()) : '',
      memoryMb: this.memoryMb() !== null ? String(this.memoryMb()) : '',
    };
  });

  /**
   * Signal Form schema with validation and disabled rules.
   */
  readonly executionForm = form(this.formModel, path => {
    disabled(path.profileId, () => this.disabled());
    disabled(path.timeoutSec, () => this.disabled());
    disabled(path.memoryMb, () => this.disabled());
    required(path.profileId);
    required(path.timeoutSec);
    required(path.memoryMb);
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
   * Signal Forms outputs errors for required(path.profileId) when empty.
   */
  readonly profileError = computed(() => {
    const errors = this.executionForm.profileId().errors();
    if (errors.length === 0) {
      return '';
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

  constructor() {
    effect(() => {
      if (this.interactionVersion() === 0) {
        return;
      }
      const currentProfile = this.selectedProfileId() ?? '';
      const currentTimeout = this.timeoutSec() !== null ? String(this.timeoutSec()) : '';
      const currentMemory = this.memoryMb() !== null ? String(this.memoryMb()) : '';

      this.isReverting = true;
      try {
        const timeoutSeg = this.timeoutSegmented();
        if (timeoutSeg) {
          timeoutSeg.value.set(currentTimeout);
        }

        const memSeg = this.memorySegmented();
        if (memSeg) {
          memSeg.value.set(currentMemory);
        }

        const select = this.profileSelect();
        if (select) {
          select.value.set(currentProfile);
          const nativeSelect = (
            select as unknown as { control?: () => { nativeElement: HTMLSelectElement } }
          ).control?.()?.nativeElement;
          if (nativeSelect && nativeSelect.value !== currentProfile) {
            nativeSelect.value = currentProfile;
          }
        }
      } finally {
        this.isReverting = false;
      }
    });
  }

  /**
   * Emits profile change when a new option is chosen.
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
    this.interactionVersion.update(v => v + 1);
  }

  /**
   * Emits numeric timeout change when a segmented button is chosen.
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
    this.interactionVersion.update(v => v + 1);
  }

  /**
   * Emits numeric memory change when a segmented button is chosen.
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
    this.interactionVersion.update(v => v + 1);
  }
}
