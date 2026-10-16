import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { form, FormField } from '@angular/forms/signals';

import { GenericSelect, GenericSelectOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { GradingProfile } from '../../data-access/auto-grading.models';

/**
 * Internal form model for the execution limits form.
 */
export interface ExecutionLimitsFormModel {
  readonly profileId: string;
}

/**
 * Presentational form component for selecting an execution profile and configuring limits.
 * Pure visual component; coordinates user inputs via outputs.
 */
@Component({
  selector: 'app-execution-limits-form',
  standalone: true,
  imports: [FormField, GenericSelect, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './execution-limits-form.component.html',
  styleUrl: './execution-limits-form.component.css',
})
export class ExecutionLimitsFormComponent {
  readonly profiles = input<readonly GradingProfile[]>([]);
  readonly selectedProfileId = input<string | null>(null);
  readonly image = input<string | null>(null);

  readonly profileChange = output<string>();

  /**
   * Internal Signal Forms model kept in sync with the external `selectedProfileId`.
   */
  private readonly formModel = linkedSignal<ExecutionLimitsFormModel>(() => ({
    profileId: this.selectedProfileId() ?? '',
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
   * Emits profile change when a new option is chosen.
   *
   * @param profileId selected profile id
   */
  onProfileChange(profileId: string): void {
    if (profileId) {
      this.profileChange.emit(profileId);
    }
  }
}
