import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  type WritableSignal,
} from '@angular/core';

import { type Observable, finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericSectionCard,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { NgTemplateOutlet } from '@angular/common';

import { userErrorMessage } from '../../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../../../core/ui/error-state/error-state.component';
import { ResolvedPersonNameComponent } from '../../../../../chat/ui/resolved-person-name/resolved-person-name.component';
import { formatCreditDecimal } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import {
  activationReady,
  creditCommandFailure,
  creditEconomyAccess,
  creditEconomyLabelKey,
  creditEconomyMode,
  type CreditCommandFailure,
} from '../../../../../../shared/ai-credits/data-access/credit-economy-presentation';
import type {
  CreditCommandResult,
  CreditFundingSource,
} from '../../../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import {
  CreditEconomyV2Service,
  type CreditEconomyScope,
} from '../../../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import {
  CREDIT_REFERENCE_MAX_LENGTH,
  CreditFundingV2Service,
  isValidCreditReference,
  isValidFundingAmount,
  isValidTotalAmount,
  parseUsdAmount,
} from '../../../../../../shared/ai-credits/data-access/credit-funding-v2.service';
import { CreditEconomyFinancesComponent } from '../../../../../../shared/ai-credits/ui/credit-economy-finances/credit-economy-finances.component';
import {
  type AdminCreditCommandForm,
  CreditCommandHolds,
} from '../../../../../../shared/ai-credits/data-access/credit-command-holds';
import { formatUsd } from '../../data-access/decimal-usd';

/** What an ADMIN can do with one funding source, by its approval and backing. */
export type SourceAction = 'approve' | 'reject' | 'freeze' | 'review' | 'reactivate' | 'substitute';

/** Actions a source offers: only a pending one is decided, only an approved one changes backing. */
export function sourceActions(source: CreditFundingSource): SourceAction[] {
  if (source.approval === 'PENDING') return ['approve', 'reject'];
  if (source.approval !== 'APPROVED') return [];
  switch (source.backing) {
    case 'ACTIVE':
      return ['freeze', 'review'];
    case 'FROZEN':
    case 'REVIEW_REQUIRED':
      return ['reactivate', 'substitute'];
    default:
      return [];
  }
}

/** Actions that need a MANAGED cohort: only rejecting a pending source is possible before it. */
const MANAGED_ACTIONS: readonly SourceAction[] = [
  'approve',
  'freeze',
  'review',
  'reactivate',
  'substitute',
];

/** The actions a source offers in the cohort mode just read. */
export function sourceActionsIn(source: CreditFundingSource, managed: boolean): SourceAction[] {
  return sourceActions(source).filter(action => managed || !MANAGED_ACTIONS.includes(action));
}

/** Digits between USD and credits: 100000 credits per USD (`CreditPresentationPolicy.FACTOR`). */
const CREDITS_PER_USD_DIGITS = 5;
/** Decimals kept when comparing credits, enough for any exact credit string the service sends. */
const CREDIT_SCALE = 6;

/** An exact decimal as an integer of `scale` decimals; null when it is not a plain decimal. */
function scaled(value: string, scale: number): bigint | null {
  const parts = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!parts) return null;
  const [, sign, digits, fraction = ''] = parts;
  const units = BigInt(digits + fraction.padEnd(scale, '0').slice(0, scale));
  return sign ? -units : units;
}

/**
 * The institutional total in USD, from the exact credits the service sent: the contribution form
 * takes USD and replaces this total. Null when the credits are not an exact decimal.
 */
export function institutionalUsd(credits: string): string | null {
  const units = scaled(credits, CREDIT_SCALE);
  if (units === null) return null;
  const digits = CREDIT_SCALE + CREDITS_PER_USD_DIGITS;
  const negative = units < 0n;
  const text = (negative ? -units : units).toString().padStart(digits + 1, '0');
  const fraction = text.slice(-digits).replace(/0+$/, '');
  return (negative ? '-' : '') + text.slice(0, -digits) + (fraction ? '.' + fraction : '');
}

/**
 * Whether a new institutional total in USD is below the current one in credits. The service sets
 * the total, it does not add to it: a lower amount withdraws institutional backing.
 */
export function reducesInstitutional(amountUsd: string, currentCredits: string): boolean {
  const amount = scaled(amountUsd, CREDIT_SCALE + CREDITS_PER_USD_DIGITS);
  const current = scaled(currentCredits, CREDIT_SCALE);
  return amount !== null && current !== null && amount < current;
}

/** A short, readable reference of a source, the same in its row and in its confirmation. */
export function sourceReference(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

interface SourceRow extends GenericTableRow {
  id: string;
  reference: string;
  responsible: string | null;
  kindKey: string;
  requested: string;
  funded: string;
  approvalKey: string;
  backingKey: string;
  reasonKey: string | null;
}

/** One form of the screen in flight; each keeps its own outcome. */
type Form = AdminCreditCommandForm;

const FORMS: readonly Form[] = ['checkpoint', 'activation', 'source', 'limit', 'contribution'];

/** A reduction the ADMIN confirmed: valid only for that amount on that cohort version. */
interface ConfirmedReduction {
  amount: string;
  version: number;
}

/**
 * ADMIN side of the credit economy V2 for one cohort: the funding position, the MANAGED activation
 * diagnosis, the funding sources with their decisions and backing changes, the cohort limit and the
 * institutional contribution. Every command carries the versions just read; an accepted command is
 * shown only from the next reads, and a version conflict re-reads before anything is retried.
 */
@Component({
  selector: 'app-course-credit-economy-admin',
  imports: [
    NgTemplateOutlet,
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericSectionCard,
    GenericTable,
    GenericTableCell,
    CreditEconomyFinancesComponent,
    ErrorStateComponent,
    ResolvedPersonNameComponent,
  ],
  templateUrl: './course-credit-economy-admin.component.html',
  styleUrl: './course-credit-economy-admin.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditEconomyAdminComponent {
  readonly cohortId = input<string>();
  /**
   * An accepted command changed the economy: the host re-reads what it shows of the same course
   * (the V1 pool and summary), so it does not wait for its own polling.
   */
  readonly changed = output<void>();

  readonly i18n = inject(I18nPort);
  private readonly reads = inject(CreditEconomyV2Service);
  private readonly commands = inject(CreditFundingV2Service);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly holds = inject(CreditCommandHolds);
  private readonly permissions = inject(PermissionsService);
  /**
   * The panel is the ADMIN's: checkpoint, readiness and MANAGED activation take
   * `llm.budget-admin.write` with the ADMIN role. Every other operation asks its own funding
   * capability (see below), each said in place when it is missing. Computed, so a permission
   * snapshot that arrives after the panel opens still decides it.
   */
  readonly allowed = computed(() => this.permissions.can('manageCourseCreditEconomy'));
  /** Sources and limits (`llm.funding-origin.read`). */
  readonly canReadFunding = computed(() => this.permissions.can('readCourseCreditFunding'));
  /** Approving or rejecting a request (`llm.funding.approve`). */
  readonly canApprove = computed(() => this.permissions.can('approveCourseCreditFunding'));
  /** Freezing, reviewing, reactivating or substituting a backing (`llm.funding-backing.write`). */
  readonly canBack = computed(() => this.permissions.can('backCourseCreditFunding'));
  /** The cohort limit (`llm.funding-limits.write`). */
  readonly canLimit = computed(() => this.permissions.can('limitCourseCreditFunding'));
  /** The institutional contribution (`llm.funding-admin.write`). */
  readonly canContribute = computed(() => this.permissions.can('contributeCourseCreditFunding'));

  private readonly scope = computed<CreditEconomyScope | undefined>(() => {
    const cohortId = this.cohortId();
    return cohortId && this.allowed() ? { cohortId } : undefined;
  });
  /** Sources and limits are read only by who holds the funding read capability. */
  private readonly fundingScope = computed(() =>
    this.canReadFunding() ? this.scope() : undefined,
  );
  /** The cohort position (`GET /economy`, `llm.budget.read`): the ADMIN reads it without teaching. */
  readonly economy = this.reads.economyResource(this.scope);
  readonly activation = this.reads.activationResource(this.scope);
  readonly sources = this.reads.fundingSourcesResource(this.fundingScope);
  readonly limits = this.reads.fundingLimitsResource(this.fundingScope);
  readonly economyAccess = computed(() => creditEconomyAccess(this.economy.error()));
  readonly activationAccess = computed(() => creditEconomyAccess(this.activation.error()));
  readonly sourcesAccess = computed(() => creditEconomyAccess(this.sources.error()));
  readonly limitsAccess = computed(() => creditEconomyAccess(this.limits.error()));
  /** `llm.credits.http-enabled` is off here: the V2 routes do not exist. Said, nothing offered. */
  readonly v2Disabled = computed(() => this.economyAccess() === 'disabled');
  /** Whether the session language writes decimals with a dot, for the typed USD amounts. */
  private readonly dotIsDecimal = computed(() => this.i18n.locale().startsWith('en'));

  readonly referenceMax = CREDIT_REFERENCE_MAX_LENGTH;
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);

  /**
   * Cohort version of the last good read, from the position or, when the position cannot be read,
   * from the activation diagnosis (the same cohort version). Commands are not offered without it.
   */
  readonly cohortVersion = computed(() => {
    if (this.economy.hasValue()) return this.economy.value()?.version ?? null;
    return this.activation.hasValue() ? (this.activation.value()?.version ?? null) : null;
  });
  private readonly mode = computed(() => {
    if (this.economy.hasValue()) return creditEconomyMode(this.economy.value()?.mode);
    return this.activation.hasValue() ? creditEconomyMode(this.activation.value()?.mode) : null;
  });
  readonly modeKey = computed(() => 'aiCredits.economy.mode.' + (this.mode() ?? 'unknown'));
  /** Only a read that says MANAGED enables what the service refuses in TRACKING. */
  readonly managed = computed(() => this.mode() === 'MANAGED');

  // Activation -------------------------------------------------------------------------------
  readonly diagnosis = computed(() =>
    this.activation.hasValue() ? this.activation.value() : undefined,
  );
  readonly checks = computed(() => {
    const diagnosis = this.diagnosis();
    if (!diagnosis) return [];
    return (['reconciled', 'backed', 'drained', 'configured'] as const).map(key => ({
      key,
      ok: diagnosis[key],
    }));
  });
  readonly tracking = computed(() => creditEconomyMode(this.diagnosis()?.mode) === 'TRACKING');
  /**
   * The service has no economy for the cohort until its first checkpoint, so the reads answer 404
   * `credit_resource_not_found`: the screen offers that checkpoint instead of calling activation
   * unavailable. A 404 of a route that is not mounted is not this case.
   */
  readonly missingCheckpoint = computed(
    () => this.activationAccess() === 'missing' || this.economyAccess() === 'missing',
  );
  /**
   * The checkpoint and the activation live behind `llm.credits.managed-activation-enabled`: with it
   * off their routes are not mounted, so neither is offered and the screen says why.
   */
  readonly activationDisabled = computed(() => this.activationAccess() === 'disabled');
  /** The checkpoint can be registered: the cohort has none and the activation routes exist. */
  readonly checkpointOffered = computed(
    () => this.missingCheckpoint() && !this.activationDisabled(),
  );
  /**
   * The cohort is MANAGED and a teacher contribution is approved: the V1 total is then managed by
   * contributions (the budget PUT answers 409 `economic_contract_upgrade_required`). Known only
   * when the sources can be read; unknown counts as not locked, and the 409 still says it.
   */
  readonly teacherFunded = computed(
    () =>
      this.managed() &&
      this.sourceList().some(source => source.kind === 'TEACHER' && source.approval === 'APPROVED'),
  );
  readonly ready = computed(() => activationReady(this.diagnosis()));
  readonly checkpointReference = signal('');
  readonly transitionReference = signal('');
  readonly compatibilityReference = signal('');
  readonly activationReason = signal('');
  readonly activationValid = computed(
    () =>
      this.ready() &&
      [
        this.checkpointReference(),
        this.transitionReference(),
        this.compatibilityReference(),
        this.activationReason(),
      ].every(isValidCreditReference),
  );

  // Sources ----------------------------------------------------------------------------------
  private readonly sourceList = computed(() =>
    this.sources.hasValue() ? (this.sources.value() ?? []) : [],
  );
  readonly rows = computed<SourceRow[]>(() => {
    const locale = this.i18n.locale();
    return this.sourceList().map(source => ({
      id: source.id,
      reference: sourceReference(source.id),
      responsible: source.responsible,
      kindKey: creditEconomyLabelKey('funding', source.kind),
      requested: formatCreditDecimal(source.requested, locale),
      funded: formatCreditDecimal(source.funded, locale),
      approvalKey: creditEconomyLabelKey('approval', source.approval),
      backingKey: creditEconomyLabelKey('backing', source.backing),
      reasonKey: source.reason ? creditEconomyLabelKey('reason', source.reason) : null,
    }));
  });
  /** The actions a source offers in the cohort mode, kept only where this ADMIN may send them. */
  private readonly actionsById = computed(
    () =>
      new Map(
        this.sourceList().map(source => [
          source.id,
          sourceActionsIn(source, this.managed()).filter(action => this.mayDo(action)),
        ]),
      ),
  );
  /** Whether the session holds the capability of a source action. */
  mayDo(action: SourceAction): boolean {
    return action === 'approve' || action === 'reject' ? this.canApprove() : this.canBack();
  }
  /** The source actions the cohort mode allows but the session cannot send: told, not hidden. */
  readonly missingSourceCapabilities = computed(() => {
    const missing = new Set<'approve' | 'backing'>();
    for (const source of this.sourceList())
      for (const action of sourceActionsIn(source, this.managed()))
        if (!this.mayDo(action))
          missing.add(action === 'approve' || action === 'reject' ? 'approve' : 'backing');
    return [...missing];
  });
  /** Actions the row of a source offers. */
  actionsOf(id: string): SourceAction[] {
    return this.actionsById().get(id) ?? [];
  }
  readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'reference', header: this.t('sources.reference') },
    { key: 'responsible', header: this.t('sources.responsible') },
    { key: 'kind', header: this.t('sources.kind') },
    { key: 'requested', header: this.t('sources.requested'), align: 'right' },
    { key: 'funded', header: this.t('sources.funded'), align: 'right' },
    { key: 'approval', header: this.t('sources.approval') },
    { key: 'backing', header: this.t('sources.backing') },
    { key: 'actions', header: this.t('sources.actions') },
  ]);
  /** Source and action being prepared; one at a time, with its own evidence. */
  readonly pending = signal<{ id: string; action: SourceAction } | null>(null);
  readonly pendingSource = computed(() => {
    const pending = this.pending();
    return pending ? this.sourceList().find(source => source.id === pending.id) : undefined;
  });
  readonly sourceEvidence = signal('');
  readonly substitutionAmount = signal('');

  // Limit and contribution -------------------------------------------------------------------
  readonly cohortLimit = computed(() =>
    this.limits.hasValue()
      ? (this.limits.value() ?? []).find(
          policy => policy.kind === 'COHORT' && policy.subject === this.cohortId(),
        )
      : undefined,
  );
  /** The cohort limit as the service counts it, in credits. */
  readonly limitText = computed(() => {
    const limit = this.cohortLimit();
    if (!limit) return '';
    const locale = this.i18n.locale();
    return this.t('limit.current', {
      limit: formatCreditDecimal(limit.limit, locale),
      used: formatCreditDecimal(limit.used, locale),
      remaining: formatCreditDecimal(limit.remaining, locale),
    });
  });
  /**
   * The limit is written on the version just read: without a good read of the limits (no read
   * capability, a denial or a failure) the form waits instead of guessing version zero.
   */
  readonly limitReadable = computed(
    () => this.canReadFunding() && this.limits.hasValue() && !this.limits.error(),
  );
  readonly limitAmount = signal('');
  readonly limitEvidence = signal('');
  readonly contributionAmount = signal('');
  readonly contributionEvidence = signal('');
  /** Current institutional total, in exact credits, from the last good read. */
  readonly institutional = computed(() =>
    this.economy.hasValue() ? (this.economy.value()?.finances.institutional ?? null) : null,
  );
  readonly institutionalText = computed(() => {
    const credits = this.institutional();
    if (credits === null) return '';
    const locale = this.i18n.locale();
    const usd = institutionalUsd(credits);
    return this.t('contribution.current', {
      usd: usd === null ? '—' : formatUsd(usd, locale),
      credits: formatCreditDecimal(credits, locale),
    });
  });
  /** The amount typed would lower the institutional backing: it needs an explicit confirmation. */
  readonly contributionReduces = computed(() => {
    const credits = this.institutional();
    const amount = this.usd(this.contributionAmount());
    return credits !== null && isValidTotalAmount(amount) && reducesInstitutional(amount, credits);
  });
  /** What lowering the total would do, from the total just read to the amount typed. */
  readonly reductionText = computed(() => {
    const credits = this.institutional();
    const from = credits === null ? null : institutionalUsd(credits);
    const locale = this.i18n.locale();
    return this.t('contribution.reduceConfirm', {
      from: from === null ? '—' : formatUsd(from, locale),
      to: formatUsd(this.usd(this.contributionAmount()), locale),
    });
  });
  /** The contribution needs the version, a MANAGED cohort and no command waiting for its outcome. */
  readonly contributionLocked = computed(
    () =>
      !!this.saving() ||
      !this.canContribute() ||
      this.cohortVersion() === null ||
      !this.managed() ||
      this.isHeld('contribution'),
  );
  readonly reference = sourceReference;
  /**
   * Amount and cohort version the ADMIN confirmed lowering the total on. Another amount, or a
   * version moved by someone else in between, asks again with the impact read now.
   */
  private readonly confirmedReduction = signal<ConfirmedReduction | null>(null);
  readonly reductionPending = signal(false);

  // Shared state -----------------------------------------------------------------------------
  readonly saving = signal<Form | null>(null);
  readonly submitted = signal<Form | null>(null);
  readonly failures = signal<Partial<Record<Form, CreditCommandFailure>>>({});

  /**
   * Values typed and not sent yet, which leaving the panel or changing the cohort would drop. A
   * held command is not a draft: it survives both. The checkpoint reference is left out because it
   * stays on purpose after the checkpoint, to be reused by the activation.
   */
  readonly dirty = computed(() => {
    const typed = (form: Form, values: string[]): boolean =>
      !this.isHeld(form) && values.some(value => !!value.trim());
    return (
      typed('activation', [
        this.transitionReference(),
        this.compatibilityReference(),
        this.activationReason(),
      ]) ||
      (!!this.pending() && typed('source', [this.sourceEvidence(), this.substitutionAmount()])) ||
      typed('limit', [this.limitAmount(), this.limitEvidence()]) ||
      typed('contribution', [this.contributionAmount(), this.contributionEvidence()])
    );
  });

  /** Whether a form keeps a command whose outcome is unknown; its values stay as they were sent. */
  isHeld(form: Form): boolean {
    const cohortId = this.cohortId();
    return !!cohortId && !!this.holds.get(cohortId, form);
  }

  constructor() {
    // Another cohort starts clean: nothing prepared for one course is sent to another. What the
    // cohort itself still holds comes back, with the values it was sent with.
    effect(() => {
      const cohortId = this.cohortId();
      untracked(() => {
        this.resetAll();
        if (cohortId) this.restoreHeld(cohortId);
      });
    });
  }

  /** The values a form sends, in a fixed order, so a held command can show them again. */
  private fieldsOf(form: Form): WritableSignal<string>[] {
    switch (form) {
      case 'checkpoint':
        return [this.checkpointReference];
      case 'activation':
        return [
          this.checkpointReference,
          this.transitionReference,
          this.compatibilityReference,
          this.activationReason,
        ];
      case 'source':
        return [this.sourceEvidence, this.substitutionAmount];
      case 'limit':
        return [this.limitAmount, this.limitEvidence];
      case 'contribution':
        return [this.contributionAmount, this.contributionEvidence];
    }
  }

  private restoreHeld(cohortId: string): void {
    for (const form of FORMS) {
      const held = this.holds.get(cohortId, form);
      if (!held) continue;
      this.fieldsOf(form).forEach((field, index) => field.set(held.fields[index] ?? ''));
      if (form === 'source' && held.pending)
        this.pending.set({ id: held.pending.id, action: held.pending.action as SourceAction });
      this.failures.update(failures => ({ ...failures, [form]: 'unknownOutcome' }));
    }
  }

  private resetAll(): void {
    this.pending.set(null);
    this.resetSourceForm();
    for (const field of [
      this.checkpointReference,
      this.transitionReference,
      this.compatibilityReference,
      this.activationReason,
      this.limitAmount,
      this.limitEvidence,
      this.contributionAmount,
      this.contributionEvidence,
    ])
      field.set('');
    this.submitted.set(null);
    this.failures.set({});
    this.confirmedReduction.set(null);
    this.reductionPending.set(false);
  }

  t(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t('admin.aiConsumption.credits.economy.' + key, params);
  }

  failureText(failure: CreditCommandFailure): string {
    return this.i18n.t('aiCredits.economy.failure.' + failure);
  }

  /** Text of a form's failure: a held command explains that a retry replays it as it was sent. */
  formFailureText(form: Form, failure: CreditCommandFailure): string {
    return this.isHeld(form) ? this.t('held.notice') : this.failureText(failure);
  }

  /** Error of a required reference, said once the form was submitted or when too long. */
  referenceError(form: Form, value: string): string {
    if (value.trim().length > CREDIT_REFERENCE_MAX_LENGTH)
      return this.i18n.t('aiCredits.economy.form.evidenceTooLong', {
        max: CREDIT_REFERENCE_MAX_LENGTH,
      });
    return this.submitted() === form && !value.trim()
      ? this.i18n.t('aiCredits.economy.form.evidenceRequired')
      : '';
  }

  /**
   * A typed USD amount as the service takes it, whichever decimal mark was used. What cannot be
   * read stays as typed, so the validators still refuse it.
   */
  private usd(value: string): string {
    return parseUsdAmount(value, this.dotIsDecimal()) ?? value.trim();
  }

  /** Error of an amount; a total (`allowZero`) takes zero, a funding amount must be positive. */
  amountError(form: Form, value: string, allowZero = false): string {
    const amount = this.usd(value);
    const valid = allowZero ? isValidTotalAmount(amount) : isValidFundingAmount(amount);
    if (!(amount || this.submitted() === form) || valid) return '';
    return this.i18n.t(
      allowZero ? 'aiCredits.economy.form.totalInvalid' : 'aiCredits.economy.form.amountInvalid',
    );
  }

  // Commands ---------------------------------------------------------------------------------

  registerCheckpoint(): void {
    if (!this.allowed() || this.activationDisabled()) return;
    if (this.retryHeld('checkpoint')) return;
    this.submitted.set('checkpoint');
    const cohortId = this.cohortId();
    if (!cohortId || !isValidCreditReference(this.checkpointReference())) return;
    this.run(
      'checkpoint',
      cohortId,
      this.commands.checkpoint(cohortId, {
        reference: this.checkpointReference(),
      }),
    );
  }

  activate(): void {
    if (!this.allowed() || this.activationDisabled()) return;
    if (this.retryHeld('activation')) return;
    this.submitted.set('activation');
    const cohortId = this.cohortId();
    const version = this.diagnosis()?.version;
    if (!cohortId || !version || !this.activationValid()) return;
    this.run(
      'activation',
      cohortId,
      this.commands.activate(cohortId, {
        checkpointReference: this.checkpointReference().trim(),
        transitionReference: this.transitionReference().trim(),
        compatibilityReference: this.compatibilityReference().trim(),
        reason: this.activationReason().trim(),
        version,
      }),
    );
  }

  prepare(id: string, action: SourceAction): void {
    if (this.saving() || this.isHeld('source') || !this.mayDo(action)) return;
    this.pending.set({ id, action });
    this.resetSourceForm();
  }

  closeSource(): void {
    if (this.saving() === 'source' || this.isHeld('source')) return;
    this.pending.set(null);
    this.resetSourceForm();
  }

  confirmSource(): void {
    if (this.retryHeld('source')) return;
    this.submitted.set('source');
    const cohortId = this.cohortId();
    const pending = this.pending();
    const source = this.pendingSource();
    const cohortVersion = this.cohortVersion();
    const evidence = this.sourceEvidence();
    if (!cohortId || !pending || !source || cohortVersion === null) return;
    if (!this.mayDo(pending.action) || !isValidCreditReference(evidence)) return;
    if (
      pending.action === 'substitute' &&
      !isValidFundingAmount(this.usd(this.substitutionAmount()))
    )
      return;
    const versions = { sourceVersion: source.version, cohortVersion };
    const command: Observable<CreditCommandResult> = ((): Observable<CreditCommandResult> => {
      switch (pending.action) {
        case 'approve':
        case 'reject':
          return this.commands.decide(cohortId, {
            source: source.id,
            approve: pending.action === 'approve',
            evidence,
            ...versions,
          });
        case 'freeze':
        case 'review':
        case 'reactivate':
          return this.commands.changeBacking(cohortId, {
            source: source.id,
            state:
              pending.action === 'freeze'
                ? 'FROZEN'
                : pending.action === 'review'
                  ? 'REVIEW_REQUIRED'
                  : 'ACTIVE',
            evidence,
            ...versions,
          });
        case 'substitute':
          return this.commands.substitute(cohortId, {
            source: source.id,
            amountUsd: this.usd(this.substitutionAmount()),
            evidence,
            ...versions,
          });
      }
    })();
    this.run('source', cohortId, command);
  }

  saveLimit(): void {
    if (!this.canLimit() || !this.limitReadable()) return;
    if (this.retryHeld('limit')) return;
    this.submitted.set('limit');
    const cohortId = this.cohortId();
    const amount = this.usd(this.limitAmount());
    if (!cohortId || !isValidTotalAmount(amount) || !isValidCreditReference(this.limitEvidence()))
      return;
    this.run(
      'limit',
      cohortId,
      this.commands.setLimit(cohortId, {
        kind: 'COHORT',
        subject: cohortId,
        amountUsd: amount,
        version: this.cohortLimit()?.version ?? 0,
        evidence: this.limitEvidence(),
      }),
    );
  }

  contribute(): void {
    if (!this.canContribute()) return;
    if (this.retryHeld('contribution')) return;
    this.submitted.set('contribution');
    const cohortId = this.cohortId();
    const version = this.cohortVersion();
    const amount = this.usd(this.contributionAmount());
    if (
      !cohortId ||
      version === null ||
      !this.managed() ||
      !isValidTotalAmount(amount) ||
      !isValidCreditReference(this.contributionEvidence())
    )
      return;
    // Lowering the total withdraws backing: it is sent only after the ADMIN confirms that amount on
    // the version just read; a version moved by someone else shows the impact again.
    const confirmed = this.confirmedReduction();
    if (
      this.contributionReduces() &&
      (confirmed?.amount !== amount || confirmed.version !== version)
    ) {
      this.confirmedReduction.set(null);
      this.reductionPending.set(true);
      return;
    }
    this.reductionPending.set(false);
    this.run(
      'contribution',
      cohortId,
      this.commands.contribute(cohortId, {
        amountUsd: amount,
        version,
        evidence: this.contributionEvidence(),
      }),
    );
  }

  /** The ADMIN accepts lowering the institutional total to the amount typed, on this version. */
  confirmReduction(): void {
    const version = this.cohortVersion();
    if (version === null) return;
    this.confirmedReduction.set({ amount: this.usd(this.contributionAmount()), version });
    this.contribute();
  }

  cancelReduction(): void {
    this.reductionPending.set(false);
    this.confirmedReduction.set(null);
  }

  /**
   * Drops a held command once the ADMIN checked the screen: the next submission is a new operation,
   * with the versions read now and a new key.
   */
  discardHeld(form: Form): void {
    const cohortId = this.cohortId();
    if (this.saving() || !cohortId) return;
    const held = this.holds.get(cohortId, form);
    if (held) this.commands.forget(held.command);
    this.holds.release(cohortId, form);
    this.failures.update(failures => ({ ...failures, [form]: undefined }));
    if (form === 'contribution') this.confirmedReduction.set(null);
  }

  /** Replays the held command of a form exactly as it was sent; false when there is none. */
  private retryHeld(form: Form): boolean {
    const cohortId = this.cohortId();
    const held = cohortId ? this.holds.get(cohortId, form) : undefined;
    if (!cohortId || !held) return false;
    this.run(form, cohortId, held.command);
    return true;
  }

  /** What an accepted command of a form leaves on screen; the reads come right after. */
  private accepted(form: Form): void {
    switch (form) {
      case 'checkpoint':
        this.toast.success(this.t('checkpoint.done'));
        return;
      case 'activation':
        this.transitionReference.set('');
        this.compatibilityReference.set('');
        this.activationReason.set('');
        this.toast.success(this.t('activation.done'));
        return;
      case 'source':
        this.pending.set(null);
        this.resetSourceForm();
        this.toast.success(this.t('sources.done'));
        return;
      case 'limit':
        this.limitAmount.set('');
        this.limitEvidence.set('');
        this.toast.success(this.t('limit.done'));
        return;
      case 'contribution':
        this.contributionAmount.set('');
        this.contributionEvidence.set('');
        this.confirmedReduction.set(null);
        this.toast.success(this.t('contribution.done'));
        return;
    }
  }

  /** Reads everything again: the screen never adds an accepted command on its own. */
  refresh(): void {
    if (!this.scope()) return;
    this.economy.reload();
    this.activation.reload();
    this.sources.reload();
    this.limits.reload();
  }

  private run(form: Form, cohortId: string, command: Observable<unknown>): void {
    if (this.saving()) return;
    // Captured now: the answer may arrive after the ADMIN left the panel or the cohort.
    const fields = this.fieldsOf(form).map(field => field());
    const pending = form === 'source' ? this.pending() : null;
    this.saving.set(form);
    this.failures.update(failures => ({ ...failures, [form]: undefined }));
    command.pipe(finalize(() => this.saving.set(null))).subscribe({
      next: () => {
        this.holds.release(cohortId, form);
        if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
        this.submitted.set(null);
        this.accepted(form);
        this.refresh();
        this.changed.emit();
      },
      error: (error: unknown) => {
        const failure = creditCommandFailure(error);
        // Only a lost answer is held, even once the panel is gone: any answer from the service
        // says what happened to it.
        if (failure === 'unknownOutcome')
          this.holds.hold(cohortId, form, { command, fields, pending });
        else this.holds.release(cohortId, form);
        if (this.destroyRef.destroyed || this.cohortId() !== cohortId) return;
        this.failures.update(failures => ({ ...failures, [form]: failure }));
        // A conflict or an unknown outcome means the versions or the state may have moved.
        this.refresh();
      },
    });
  }

  private resetSourceForm(): void {
    this.sourceEvidence.set('');
    this.substitutionAmount.set('');
    if (this.submitted() === 'source') this.submitted.set(null);
    this.failures.update(failures => ({ ...failures, source: undefined }));
  }
}
