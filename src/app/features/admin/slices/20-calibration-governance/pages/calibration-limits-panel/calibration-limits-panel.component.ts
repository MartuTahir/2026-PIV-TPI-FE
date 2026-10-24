import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { form, FormField, maxLength, minLength, pattern, validate } from '@angular/forms/signals';

import { GenericButton, GenericCallout, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { CalibrationLimits } from '../../../../../course-calibration/data-access/calibration-verification.models';
import { requiredText } from '../../../../../../core/forms';
import {
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
} from '../../data-access/calibration-governance.models';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';

/**
 * The limits as the admin types them, as text because the kit fields edit text: sizes in KB and
 * the window in minutes, converted to bytes and seconds when saved.
 */
interface LimitsModel {
  maxSkillCount: string;
  maxSkillKilobytes: string;
  maxContextTokens: string;
  maxRequestsPerWindow: string;
  windowMinutes: string;
  reason: string;
}

const EMPTY: LimitsModel = {
  maxSkillCount: '',
  maxSkillKilobytes: '',
  maxContextTokens: '',
  maxRequestsPerWindow: '',
  windowMinutes: '',
  reason: '',
};

/** A whole number from 0 up, as typed. */
const WHOLE_NUMBER = /^\d+$/;

/** The number fields, in the order they show, with their i18n key. */
export const LIMIT_FIELDS = [
  'maxSkillCount',
  'maxSkillKilobytes',
  'maxContextTokens',
  'maxRequestsPerWindow',
  'windowMinutes',
] as const;
type LimitField = (typeof LIMIT_FIELDS)[number];

/**
 * Institutional calibration limits (ADMIN): how many skills a calibration may attach and how much
 * they may weigh together, the context budget and how many runs fit in a window. They apply to every course from the
 * moment they are saved; llm-service records the reason. There is no admin read of the current
 * limits, so the form starts empty and the saved values are shown back.
 */
@Component({
  selector: 'app-calibration-limits-panel',
  imports: [FormField, GenericButton, GenericCallout, GenericInput, GenericTextarea, TPipe],
  templateUrl: './calibration-limits-panel.component.html',
  styleUrl: './calibration-limits-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationLimitsPanelComponent {
  private readonly governance = inject(CalibrationGovernanceService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly fields = LIMIT_FIELDS;
  readonly minReason = MIN_REASON_LENGTH;
  readonly maxReason = MAX_REASON_LENGTH;
  private readonly model = signal<LimitsModel>({ ...EMPTY });
  readonly limitsForm = form(this.model, path => {
    for (const field of LIMIT_FIELDS) {
      requiredText(path[field]);
      pattern(path[field], WHOLE_NUMBER);
    }
    // The window cannot be empty of time: llm-service requires at least one second.
    validate(path.windowMinutes, ({ value }) =>
      WHOLE_NUMBER.test(value()) && Number(value()) < 1 ? { kind: 'min' } : null,
    );
    requiredText(path.reason);
    minLength(path.reason, MIN_REASON_LENGTH);
    maxLength(path.reason, MAX_REASON_LENGTH);
  });
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** The limits llm-service answered after the last save. */
  readonly saved = signal<CalibrationLimits | null>(null);

  readonly savedLines = computed(() => {
    const limits = this.saved();
    return limits
      ? this.i18n.t('admin.calibrationGovernance.limits.saved', {
          skills: limits.max_skill_count ?? '—',
          size: Math.floor((limits.max_skill_bytes ?? 0) / 1024),
          tokens: limits.max_context_tokens ?? '—',
          requests: limits.max_requests_per_window ?? '—',
          minutes: Math.round((limits.window_seconds ?? 0) / 60),
        })
      : '';
  });

  /** @param field a number field @returns its error text once the admin tried to save */
  fieldError(field: LimitField | 'reason'): string {
    if (!this.tried()) {
      return '';
    }
    const errors = this.limitsForm[field]().errors();
    if (errors.length === 0) {
      return '';
    }
    if (field === 'reason') {
      return this.i18n.t('admin.calibrationGovernance.limits.errors.reason', {
        min: MIN_REASON_LENGTH,
        max: MAX_REASON_LENGTH,
      });
    }
    return this.i18n.t(
      field === 'windowMinutes'
        ? 'admin.calibrationGovernance.limits.errors.window'
        : 'admin.calibrationGovernance.limits.errors.number',
    );
  }

  /** @param field a number field @returns the i18n key of its label */
  labelKey(field: LimitField): string {
    return `admin.calibrationGovernance.limits.fields.${field}`;
  }

  /** @param field a number field @returns the i18n key of what it limits, in plain words */
  hintKey(field: LimitField): string {
    return `admin.calibrationGovernance.limits.hints.${field}`;
  }

  submit(event: Event): void {
    event.preventDefault();
    this.tried.set(true);
    if (this.busy() || this.limitsForm().invalid()) {
      return;
    }
    const value = this.model();
    this.busy.set(true);
    this.error.set(null);
    this.governance
      .updateLimits(value.reason.trim(), {
        limits: {
          max_skill_count: Number(value.maxSkillCount),
          max_skill_bytes: Number(value.maxSkillKilobytes) * 1024,
          max_context_tokens: Number(value.maxContextTokens),
          max_requests_per_window: Number(value.maxRequestsPerWindow),
          window_seconds: Number(value.windowMinutes) * 60,
        },
        effective_from: new Date().toISOString(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: limits => {
          this.busy.set(false);
          this.saved.set(limits);
          this.tried.set(false);
          this.model.set({ ...EMPTY });
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          const status =
            failure instanceof HttpErrorResponse
              ? failure.status
              : typeof (failure as { status?: unknown })?.status === 'number'
                ? (failure as { status: number }).status
                : 0;
          if (status === 400 || status === 422) {
            this.error.set(this.i18n.t('admin.calibrationGovernance.limits.errors.validation'));
          } else if (status === 0) {
            this.error.set(this.i18n.t('admin.calibrationGovernance.limits.errors.network'));
          } else {
            this.error.set(this.i18n.t('admin.calibrationGovernance.limits.errors.save'));
          }
        },
      });
  }
}
