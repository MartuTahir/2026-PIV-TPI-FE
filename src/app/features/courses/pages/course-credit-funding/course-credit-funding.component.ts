import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericInput,
  GenericSectionCard,
  GenericSelect,
  type GenericSelectOption,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { formatCreditDecimal } from '../../../../shared/ai-credits/data-access/ai-credit-format';
import {
  creditCommandFailure,
  creditEconomyLabelKey,
  creditEconomyMode,
  type CreditCommandFailure,
} from '../../../../shared/ai-credits/data-access/credit-economy-presentation';
import type {
  CourseCreditFinances,
  CreditFundingSource,
} from '../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import {
  CreditEconomyV2Service,
  type CreditEconomyScope,
} from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import {
  CREDIT_REFERENCE_MAX_LENGTH,
  CreditFundingV2Service,
  isValidCreditReference,
  isValidFundingAmount,
} from '../../../../shared/ai-credits/data-access/credit-funding-v2.service';
import { CreditAmountComponent } from '../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';
import { MINE_SCOPE } from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersService } from '../../../admin/slices/09-llm-providers/data-access/llm-providers.service';
import { canRetryCourseCredits } from '../../data-access/course-ai-credit-context';

/** Cohort finances in the order the card shows them; each is an exact credit string. */
const FINANCE_KEYS: readonly (keyof CourseCreditFinances)[] = [
  'total',
  'institutional',
  'teacher',
  'assigned',
  'market',
  'frozen',
  'distributable',
];

/** A request of the signed-in teacher, ready for the list. */
interface FundingRequestRow extends GenericTableRow {
  id: string;
  requested: string;
  funded: string;
  approvalKey: string;
  approvalTone: 'primary' | 'success' | 'danger' | 'neutral';
  backingKey: string;
  reasonKey: string | null;
  cancellable: boolean;
}

const APPROVAL_TONES: Readonly<Record<string, FundingRequestRow['approvalTone']>> = {
  PENDING: 'primary',
  APPROVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
};

/**
 * The teacher's side of the credit economy V2: the cohort position, the teacher's own funding
 * requests and a new request backed by one of their personal keys. Accepting a request only means
 * the service recorded it: approval and funding are shown from the next reads, never assumed here.
 */
@Component({
  selector: 'app-course-credit-funding',
  imports: [
    RouterLink,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericInput,
    GenericSectionCard,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    CreditAmountComponent,
    ErrorStateComponent,
  ],
  templateUrl: './course-credit-funding.component.html',
  styleUrl: './course-credit-funding.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditFundingComponent {
  readonly cohortId = input<string>();
  /** Write membership in the cohort: without it there is nothing to request or cancel. */
  readonly canWrite = input(false);

  readonly i18n = inject(I18nPort);
  private readonly reads = inject(CreditEconomyV2Service);
  private readonly commands = inject(CreditFundingV2Service);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly scope = computed<CreditEconomyScope | undefined>(() => {
    const cohortId = this.cohortId();
    return cohortId ? { cohortId } : undefined;
  });
  readonly economy = this.reads.economyResource(this.scope);
  readonly requests = this.reads.myFundingRequestsResource(this.scope);
  /** Own personal keys, only read when the teacher can request. */
  readonly keys = inject(LlmProvidersService).cardsResource(() =>
    this.canWrite() && this.scope() ? MINE_SCOPE : undefined,
  );

  readonly financeKeys = FINANCE_KEYS;
  readonly referenceMax = CREDIT_REFERENCE_MAX_LENGTH;
  readonly canRetry = canRetryCourseCredits;
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);

  readonly modeKey = computed(() => {
    const mode = this.economy.hasValue() ? creditEconomyMode(this.economy.value()?.mode) : null;
    return mode ? 'aiCredits.economy.mode.' + mode : 'aiCredits.economy.mode.unknown';
  });

  /** Credit amount of a finance, for `app-credit-amount`. */
  finance(
    finances: CourseCreditFinances,
    key: keyof CourseCreditFinances,
  ): {
    credits: string;
    exactCredits: string;
  } {
    return { credits: finances[key], exactCredits: finances[key] };
  }

  readonly rows = computed<FundingRequestRow[]>(() => {
    const locale = this.i18n.locale();
    return (this.requests.hasValue() ? this.requests.value() : []).map(
      (source: CreditFundingSource) => ({
        id: source.id,
        requested: formatCreditDecimal(source.requested, locale),
        funded: formatCreditDecimal(source.funded, locale),
        approvalKey: creditEconomyLabelKey('approval', source.approval),
        approvalTone: APPROVAL_TONES[source.approval] ?? 'neutral',
        backingKey: creditEconomyLabelKey('backing', source.backing),
        reasonKey: source.reason ? creditEconomyLabelKey('reason', source.reason) : null,
        cancellable: source.approval === 'PENDING',
      }),
    );
  });

  readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'requested', header: this.t('requests.requested'), align: 'right' },
    { key: 'funded', header: this.t('requests.funded'), align: 'right' },
    { key: 'approval', header: this.t('requests.approval') },
    { key: 'backing', header: this.t('requests.backing'), priority: 'secondary' },
    ...(this.canWrite() && this.rows().some(row => row.cancellable)
      ? [{ key: 'actions', header: this.t('requests.actions') }]
      : []),
  ]);

  /** Active personal keys, by name and mask; the id only travels inside the session. */
  readonly keyOptions = computed<GenericSelectOption[]>(() =>
    (this.keys.hasValue() ? this.keys.value() : [])
      .filter(card => card.state === 'ACTIVE')
      .map(card => ({ value: card.id, label: `${card.displayName} · ${card.mask}` })),
  );

  readonly credential = signal('');
  readonly amount = signal('');
  readonly evidence = signal('');
  readonly submitted = signal(false);
  readonly saving = signal(false);
  /** Outcome of the last submission, tied to the values it was sent with. */
  private readonly outcome = signal<{ failure: CreditCommandFailure; values: string } | null>(null);
  /** A changed value is a new attempt: the previous outcome no longer describes it. */
  readonly failure = computed(() => {
    const outcome = this.outcome();
    return outcome?.values === this.values() ? outcome.failure : null;
  });
  private readonly values = computed(() =>
    JSON.stringify([this.credential(), this.amount().trim(), this.evidence().trim()]),
  );

  readonly credentialError = computed(() =>
    this.submitted() && !this.credential() ? this.t('form.credentialRequired') : '',
  );
  readonly amountError = computed(() => {
    const amount = this.amount().trim();
    return (amount || this.submitted()) && !isValidFundingAmount(amount)
      ? this.t('form.amountInvalid')
      : '';
  });
  readonly evidenceError = computed(() => {
    if (this.evidence().trim().length > CREDIT_REFERENCE_MAX_LENGTH)
      return this.t('form.evidenceTooLong', { max: CREDIT_REFERENCE_MAX_LENGTH });
    return this.submitted() && !this.evidence().trim() ? this.t('form.evidenceRequired') : '';
  });
  readonly valid = computed(
    () =>
      !!this.credential() &&
      isValidFundingAmount(this.amount().trim()) &&
      isValidCreditReference(this.evidence()),
  );

  /** Request being withdrawn, with its own reason; one at a time. */
  readonly cancelling = signal<string | null>(null);
  readonly cancelEvidence = signal('');
  readonly cancelSubmitted = signal(false);
  readonly cancelSaving = signal(false);
  readonly cancelFailure = signal<CreditCommandFailure | null>(null);
  readonly cancelEvidenceError = computed(() => {
    if (this.cancelEvidence().trim().length > CREDIT_REFERENCE_MAX_LENGTH)
      return this.t('form.evidenceTooLong', { max: CREDIT_REFERENCE_MAX_LENGTH });
    return this.cancelSubmitted() && !this.cancelEvidence().trim()
      ? this.t('form.evidenceRequired')
      : '';
  });

  constructor() {
    // Another cohort starts clean: nothing typed for one course is sent to another.
    effect(() => {
      this.cohortId();
      this.resetForm();
      this.closeCancel();
    });
  }

  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t('aiCredits.economy.' + key, params);
  }

  /** Text of a command failure; an unknown outcome invites a retry with the same values. */
  failureText(failure: CreditCommandFailure): string {
    return this.t('failure.' + failure);
  }

  submit(): void {
    this.submitted.set(true);
    const cohortId = this.cohortId();
    if (!cohortId || !this.canWrite() || this.saving() || !this.valid()) return;
    const values = this.values();
    this.saving.set(true);
    this.outcome.set(null);
    this.commands
      .request(cohortId, {
        credential: this.credential(),
        amountUsd: this.amount().trim(),
        evidence: this.evidence(),
      })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
          // The key is spent: sending the same values again would be a second request.
          this.resetForm();
          this.toast.success(this.t('requested.title'), this.t('requested.detail'));
          this.refresh();
        },
        error: (error: unknown) => {
          if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
          this.outcome.set({ failure: creditCommandFailure(error), values });
          // An unknown outcome may have been recorded: the list says what the service kept.
          this.refresh();
        },
      });
  }

  openCancel(id: string): void {
    if (!this.canWrite() || this.cancelSaving()) return;
    this.cancelling.set(id);
    this.cancelEvidence.set('');
    this.cancelSubmitted.set(false);
    this.cancelFailure.set(null);
  }

  closeCancel(): void {
    this.cancelling.set(null);
    this.cancelEvidence.set('');
    this.cancelSubmitted.set(false);
    this.cancelFailure.set(null);
  }

  confirmCancel(): void {
    this.cancelSubmitted.set(true);
    const cohortId = this.cohortId();
    const source = this.cancelling();
    if (
      !cohortId ||
      !source ||
      !this.canWrite() ||
      this.cancelSaving() ||
      !isValidCreditReference(this.cancelEvidence())
    )
      return;
    this.cancelSaving.set(true);
    this.cancelFailure.set(null);
    this.commands
      .cancel(cohortId, { source, evidence: this.cancelEvidence() })
      .pipe(finalize(() => this.cancelSaving.set(false)))
      .subscribe({
        next: () => {
          if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
          this.closeCancel();
          this.toast.success(this.t('cancelled.title'), this.t('cancelled.detail'));
          this.refresh();
        },
        error: (error: unknown) => {
          if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
          this.cancelFailure.set(creditCommandFailure(error));
          this.refresh();
        },
      });
  }

  /** Reads the requests and the cohort position again; nothing is added on the client. */
  refresh(): void {
    if (!this.scope()) return;
    this.requests.reload();
    this.economy.reload();
  }

  private resetForm(): void {
    this.credential.set('');
    this.amount.set('');
    this.evidence.set('');
    this.submitted.set(false);
    this.outcome.set(null);
  }
}
