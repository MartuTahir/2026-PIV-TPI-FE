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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDateTimeField,
  GenericInput,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { errorCodeMessage, userErrorMessage } from '../../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import {
  DEFAULT_AI_HOLD_HOURS,
  DEFAULT_MODE_DELAY_DAYS,
  FALLBACK_CAP_PERIODS,
  FallbackCapPeriod,
  FUNCTION_MODES,
  FunctionMode,
  FunctionPolicy,
  FunctionPolicyChange,
  LlmFunction,
  SCHEDULED_MODES,
} from '../../data-access/function-models.models';
import { FunctionModelsService } from '../../data-access/function-models.service';

/** What the impact dialog answers before a policy is saved. */
export interface PolicyChangeDecision {
  readonly confirmed: boolean;
  readonly acknowledgeDependents: boolean;
}

/** The single point the impact dialog (F4) plugs into. */
export type PolicyChangeConfirmer = (
  fn: LlmFunction,
  mode: FunctionMode,
) => Observable<PolicyChangeDecision>;

/** Hours a job can be held: the back accepts 1..8760. */
const MAX_HOLD_HOURS = 8760;
const MAX_REASON_LENGTH = 500;
type EffectiveChoice = 'default' | 'now' | 'scheduled';

/** `yyyy-MM-ddTHH:mm` in local time, the format of `generic-date-time-field`. */
function localInputValue(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Mode, effective date, fallback, cap, retention hours and history of one AI function policy
 * (ADR-032). Only whoever has `manageAiModels` sees it. The Agent has no policy of its own: it
 * follows the Tutor's.
 */
@Component({
  selector: 'app-llm-function-policy',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDateTimeField,
    GenericInput,
    GenericRadioGroup,
    GenericSelect,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './llm-function-policy.component.html',
  styleUrl: './llm-function-policy.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmFunctionPolicyComponent {
  private readonly i18n = inject(I18nPort);
  private readonly models = inject(FunctionModelsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly permissions = inject(PermissionsService);

  readonly fn = input.required<LlmFunction>();
  /** The policy as the panel read it; null while it is not loaded. */
  readonly policy = input<FunctionPolicy | null>(null);
  /** Asked before saving; the impact dialog replaces the default, which confirms. */
  readonly confirmChange = input<PolicyChangeConfirmer>(() =>
    of({ confirmed: true, acknowledgeDependents: false }),
  );
  /** The policy after a save or a cancelled change, so the panel keeps it. */
  readonly policyChanged = output<FunctionPolicy>();

  readonly canManage = computed(() => this.permissions.can('manageAiModels'));
  readonly isAgent = computed(() => this.fn() === 'AGENT');
  readonly isEmbedding = computed(() => this.fn() === 'EMBEDDING');
  readonly isEvaluator = computed(() => this.fn() === 'EVALUATOR');
  readonly isGenerator = computed(() => this.fn() === 'GENERATOR');

  /** The policy in force: the input until a save or a cancellation returns a newer one. */
  readonly current = linkedSignal<FunctionPolicy | null>(() => this.policy());
  readonly mode = linkedSignal<FunctionMode>(() => this.current()?.mode ?? 'ORGANIZATION');
  readonly effectiveChoice = linkedSignal<EffectiveChoice>(() => {
    this.current();
    return 'default';
  });
  readonly scheduledAt = linkedSignal<string>(() => {
    this.current();
    return '';
  });
  readonly fallback = linkedSignal<string>(() =>
    (this.current()?.fallbackToOrganization ?? true) ? 'yes' : 'no',
  );
  readonly capAmount = linkedSignal<string>(() => {
    const cap = this.current()?.fallbackCapUsd;
    return cap === null || cap === undefined ? '' : String(cap);
  });
  readonly capPeriod = linkedSignal<string>(() => this.current()?.fallbackCapPeriod ?? 'MONTH');
  readonly holdHours = linkedSignal<string>(() =>
    String(this.current()?.aiHoldHours ?? DEFAULT_AI_HOLD_HOURS),
  );
  readonly reason = linkedSignal<string>(() => {
    this.current();
    return '';
  });

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly cancelling = signal(false);
  readonly confirmingCancel = signal(false);
  readonly historyOpen = signal(false);
  /** Why the last save or cancellation failed, in the person's words. */
  readonly failure = signal<string | null>(null);
  /** What the last successful action did, for the live region. */
  readonly notice = signal<string | null>(null);

  readonly history = this.models.policyHistoryResource(
    () => this.fn(),
    () => this.historyOpen() && this.canManage() && !this.isAgent(),
  );

  readonly scheduledMode = computed(() => SCHEDULED_MODES.includes(this.mode()));
  readonly fallbackApplies = computed(() => this.mode() !== 'OFF');
  readonly fallbackYes = computed(() => this.fallback() === 'yes');
  readonly minDateTime = computed(() => localInputValue(new Date()));

  readonly pendingMode = computed(() => {
    const policy = this.current();
    return policy?.pendingMode && policy.pendingEffectiveAt ? policy.pendingMode : null;
  });

  readonly modeOptions = computed<GenericRadioOption[]>(() =>
    FUNCTION_MODES.map(value => ({
      value,
      label: this.i18n.t(`admin.llm.policy.mode.${value}.name`),
      description: this.i18n.t(`admin.llm.policy.mode.${value}.description`),
    })),
  );

  readonly effectiveOptions = computed<GenericRadioOption[]>(() => [
    {
      value: 'default',
      label: this.i18n.t('admin.llm.policy.effectiveAt.default', {
        date: this.formatDate(this.defaultEffectiveAt()),
      }),
    },
    { value: 'now', label: this.i18n.t('admin.llm.policy.effectiveAt.now') },
    { value: 'scheduled', label: this.i18n.t('admin.llm.policy.effectiveAt.scheduled') },
  ]);

  readonly fallbackOptions = computed<GenericRadioOption[]>(() => [
    { value: 'yes', label: this.i18n.t('admin.llm.policy.fallback.yes') },
    { value: 'no', label: this.i18n.t('admin.llm.policy.fallback.no') },
  ]);

  readonly periodOptions = computed<GenericSelectOption[]>(() =>
    FALLBACK_CAP_PERIODS.map(value => ({
      value,
      label: this.i18n.t(`admin.llm.policy.period.${value}`),
    })),
  );

  /** Field errors; only shown once the person tried to save. */
  readonly errors = computed(() => {
    const amount = this.capAmount().trim();
    const hold = this.holdHours().trim();
    const scheduled =
      this.scheduledMode() && this.effectiveChoice() === 'scheduled' ? this.scheduledAt() : null;
    return {
      reason: this.reason().trim() ? '' : this.i18n.t('admin.llm.policy.reason.required'),
      cap:
        this.fallbackApplies() &&
        this.fallbackYes() &&
        amount &&
        !(Number.isFinite(Number(amount)) && Number(amount) > 0)
          ? this.i18n.t('admin.llm.policy.cap.invalid')
          : '',
      hold:
        /^\d+$/.test(hold) && Number(hold) >= 1 && Number(hold) <= MAX_HOLD_HOURS
          ? ''
          : this.i18n.t('admin.llm.policy.hold.invalid'),
      effectiveAt:
        scheduled !== null && (!scheduled || new Date(scheduled).getTime() <= Date.now())
          ? this.i18n.t('admin.llm.policy.effectiveAt.past')
          : '',
    };
  });

  readonly invalid = computed(() => Object.values(this.errors()).some(Boolean));
  readonly maxReason = MAX_REASON_LENGTH;
  readonly maxHold = MAX_HOLD_HOURS;

  private lastSubmission: { readonly body: string; readonly key: string } | null = null;

  /** @param value the mode the radio picked */
  onMode(value: string | undefined): void {
    if (FUNCTION_MODES.includes(value as FunctionMode)) {
      this.mode.set(value as FunctionMode);
    }
  }

  /** @param value the effective-date choice the radio picked */
  onEffective(value: string | undefined): void {
    if (value === 'default' || value === 'now' || value === 'scheduled') {
      this.effectiveChoice.set(value);
    }
  }

  /** @returns the date a change takes effect when the admin picks none */
  private defaultEffectiveAt(): Date {
    const date = new Date();
    date.setDate(date.getDate() + DEFAULT_MODE_DELAY_DAYS);
    return date;
  }

  /**
   * @param value a date or an ISO-8601 string
   * @returns it in the language of the person (`dd/mm/aaaa` in Spanish)
   */
  formatDate(value: Date | string | null | undefined): string {
    if (!value) {
      return '';
    }
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(value));
  }

  /**
   * @param mode a mode
   * @returns its readable name
   */
  modeName(mode: FunctionMode | null | undefined): string {
    return mode ? this.i18n.t(`admin.llm.policy.mode.${mode}.name`) : '';
  }

  private body(decision: PolicyChangeDecision): FunctionPolicyChange {
    const amount = this.capAmount().trim();
    const capped = this.fallbackApplies() && this.fallbackYes() && !!amount;
    let effectiveAt: string | undefined;
    if (this.scheduledMode()) {
      if (this.effectiveChoice() === 'now') {
        effectiveAt = new Date().toISOString();
      } else if (this.effectiveChoice() === 'scheduled') {
        effectiveAt = new Date(this.scheduledAt()).toISOString();
      }
    }
    return {
      mode: this.mode(),
      ...(effectiveAt ? { effectiveAt } : {}),
      fallbackToOrganization: this.fallbackYes(),
      fallbackCapUsd: capped ? Number(amount) : null,
      fallbackCapPeriod: capped ? (this.capPeriod() as FallbackCapPeriod) : null,
      aiHoldHours: Number(this.holdHours()),
      ...(decision.acknowledgeDependents ? { acknowledgeDependents: true } : {}),
      reason: this.reason().trim(),
    };
  }

  /** Validates, asks for the confirmation and saves; the idempotency key lives as long as the body. */
  save(): void {
    this.submitted.set(true);
    if (this.invalid() || this.saving() || !this.canManage()) {
      return;
    }
    this.saving.set(true);
    this.failure.set(null);
    this.notice.set(null);
    const fn = this.fn();
    this.confirmChange()(fn, this.mode())
      .pipe(
        switchMap(decision => {
          if (!decision.confirmed) {
            return of(null);
          }
          const body = this.body(decision);
          const json = JSON.stringify(body);
          if (this.lastSubmission?.body !== json) {
            this.lastSubmission = { body: json, key: crypto.randomUUID() };
          }
          return this.models.savePolicy(fn, body, this.lastSubmission.key);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: saved => {
          this.saving.set(false);
          if (!saved) {
            return;
          }
          this.lastSubmission = null;
          this.submitted.set(false);
          this.current.set(saved);
          this.notice.set(
            saved.pendingMode && saved.pendingEffectiveAt
              ? this.i18n.t('admin.llm.policy.savedScheduled', {
                  date: this.formatDate(saved.pendingEffectiveAt),
                })
              : this.i18n.t('admin.llm.policy.saved'),
          );
          this.policyChanged.emit(saved);
          this.refreshHistory();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.failure.set(this.failureText(error));
        },
      });
  }

  askCancelPending(): void {
    this.confirmingCancel.set(true);
  }

  /** Drops the scheduled change; the history keeps it as cancelled. */
  cancelPending(): void {
    if (this.cancelling()) {
      return;
    }
    this.confirmingCancel.set(false);
    this.cancelling.set(true);
    this.failure.set(null);
    this.notice.set(null);
    this.models
      .cancelPendingPolicy(this.fn())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.cancelling.set(false);
          this.current.set(saved);
          this.notice.set(this.i18n.t('admin.llm.policy.pending.cancelled'));
          this.policyChanged.emit(saved);
          this.refreshHistory();
        },
        error: (error: unknown) => {
          this.cancelling.set(false);
          this.failure.set(this.failureText(error));
        },
      });
  }

  toggleHistory(): void {
    this.historyOpen.update(open => !open);
  }

  private refreshHistory(): void {
    if (this.historyOpen()) {
      this.history.reload();
    }
  }

  private failureText(error: unknown): string {
    return (
      errorCodeMessage(error, this.i18n) ??
      userErrorMessage(error, this.i18n, this.i18n.t('admin.llm.policy.saveError'))
    );
  }
}
