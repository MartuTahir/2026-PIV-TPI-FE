import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { RegionalFormatService } from '../../../core/format';
import { I18nPort } from '../../../core/i18n';
import { ToastService } from '../../../core/services/toast.service';
import {
  draftFingerprint,
  keepsGrantId,
  needsFreshPolicy,
  skipReasonKey,
  toCoinGrantFailure,
  toCoinGrantRequest,
  type CoinAdjustmentDraft,
  type CoinGrantFailure,
  type CoinGrantResponse,
} from './coin-adjustment';
import { StaffEconomyService } from './staff-economy.service';

/** A student an adjustment left out, with the reason already as an i18n key. */
export interface GrantSkippedStudent {
  id: string;
  name: string;
  reasonKey: string;
}

/** What the host of the flow does around a grant: the names, a fresh policy, closing, reloading. */
export interface CoinGrantFlowHooks {
  /** Name of a student, to say who was left out. */
  studentName(id: string): string | null;
  /** The policy changed under the panel: the host reads it again. */
  refreshPolicy(): void;
  /** Every student got it: the host closes the panel. */
  done(): void;
  /** The ledger changed: the host reads what it shows again. */
  applied(): void;
}

/**
 * Confirming and sending a manual coin adjustment, shared by every screen that offers the panel.
 * The grant id of a draft is kept while the same draft is retried (a timeout, a 503, a second
 * click), so Accounting never applies it twice; another draft gets a new one. Provide it in the
 * component that hosts the panel: its state lives as long as that screen.
 */
@Injectable()
export class CoinGrantFlow {
  private readonly economy = inject(StaffEconomyService);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private grant: { id: string; fingerprint: string } | null = null;

  readonly pending = signal<CoinAdjustmentDraft | null>(null);
  readonly busy = signal(false);
  readonly failure = signal<CoinGrantFailure | null>(null);
  readonly skipped = signal<readonly GrantSkippedStudent[]>([]);

  readonly confirmMode = computed(() => this.pending()?.mode ?? 'credit');

  readonly confirmMessage = computed(() => {
    const draft = this.pending();
    if (!draft) return '';
    const count = draft.recipients.studentIds.length;
    return this.i18n.t(`accounting.coinAdjustment.confirm.message.${draft.mode}`, {
      amount: this.money(draft.amount),
      count,
      total: this.money(draft.amount * count),
      // "Otro motivo" reads as what was written: that is what the student gets.
      reason: draft.concept.requiresReason ? (draft.reason ?? '') : draft.concept.label,
    });
  });

  /** A new adjustment: nothing of the last one stays, not even its grant id. */
  reset(): void {
    this.grant = null;
    this.pending.set(null);
    this.failure.set(null);
    this.skipped.set([]);
  }

  ask(draft: CoinAdjustmentDraft): void {
    if (!this.busy()) this.pending.set(draft);
  }

  cancel(): void {
    this.pending.set(null);
  }

  /** Sends the draft waiting for confirmation, to the course it belongs to. */
  confirm(courseId: string, hooks: CoinGrantFlowHooks): void {
    const draft = this.pending();
    this.pending.set(null);
    if (!draft || !courseId || this.busy()) return;

    const fingerprint = draftFingerprint(courseId, draft);
    if (this.grant?.fingerprint !== fingerprint) {
      this.grant = { id: crypto.randomUUID(), fingerprint };
    }
    this.busy.set(true);
    this.failure.set(null);
    this.skipped.set([]);
    this.economy
      .grantCoins(courseId, toCoinGrantRequest(this.grant.id, draft))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => this.granted(response, hooks),
        error: (error: unknown) => this.failed(toCoinGrantFailure(error), hooks),
      });
  }

  private granted(response: CoinGrantResponse, hooks: CoinGrantFlowHooks): void {
    this.busy.set(false);
    hooks.applied();
    if (response.appliedCount > 0) {
      const mode = response.operation === 'DEBIT' ? 'debit' : 'credit';
      this.toast.success(
        this.i18n.t(`accounting.coinAdjustment.success.${mode}`, {
          amount: this.money(response.amount),
          count: response.appliedCount,
        }),
      );
    }
    if (!response.skippedCount && response.appliedCount > 0) {
      hooks.done();
      return;
    }
    // Some students were left out: not an error, the rest got it. The panel says who and why.
    this.skipped.set(
      response.skipped.map(skipped => ({
        id: skipped.studentId,
        name:
          hooks.studentName(skipped.studentId) ??
          this.i18n.t('accounting.staffEconomy.unknownStudent'),
        reasonKey: skipReasonKey(skipped.reason),
      })),
    );
    if (!response.appliedCount) this.failure.set({ kind: 'noEligible' });
  }

  private failed(failure: CoinGrantFailure, hooks: CoinGrantFlowHooks): void {
    this.busy.set(false);
    // A reused id with other data is a bug of ours: the next confirmation gets a new one.
    if (!keepsGrantId(failure)) this.grant = null;
    // The admin may have lowered the cap or turned something off: the form follows the new policy.
    if (needsFreshPolicy(failure)) hooks.refreshPolicy();
    if (failure.kind === 'forbidden') {
      // error-toast-exempt: the panel closes on a 403, so the toast is the only place left to say it.
      this.toast.error(this.i18n.t('accounting.coinAdjustment.errors.forbidden'));
      hooks.done();
      return;
    }
    this.failure.set(failure);
  }

  private money(value: number): string {
    return this.format.number(value, '1.2-2');
  }
}
