import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  IntegrityFlagTarget,
  IntegrityResolution,
  IntegrityResolutionAction,
  IntegrityResolutionRequest,
  MAX_RESOLUTION_REASON_LENGTH,
  MIN_ANNUL_REASON_LENGTH,
  annulsGrade,
  isResolvable,
} from '../../data-access/integrity-resolution.models';
import { IntegrityResolutionService } from '../../data-access/integrity-resolution.service';
import { TPipe } from '../../../../../core/i18n';

/** HTTP status the back answers when the alert or the question can no longer be resolved (HU116). */
const CONFLICT = 409;

/** HTTP status the back answers to a professor who may not resolve (HU116). */
const FORBIDDEN = 403;

/** HTTP status the back answers when the evaluation or the alert is not theirs (HU116, D8). */
const NOT_FOUND = 404;

/** Why a resolution failed, mapped to a message key under `integrityResolution.errors`. */
type ResolutionFailure = 'conflict' | 'forbidden' | 'notFound' | 'generic';

const FAILURE_BY_STATUS: Partial<Record<number, ResolutionFailure>> = {
  [CONFLICT]: 'conflict',
  [FORBIDDEN]: 'forbidden',
  [NOT_FOUND]: 'notFound',
};

/** The dialog copy of each decision. */
const DIALOG_KEYS: Readonly<Record<IntegrityResolutionAction, { title: string; message: string }>> =
  {
    DISMISS: {
      title: 'integrityResolution.dialog.dismissTitle',
      message: 'integrityResolution.dialog.dismissMessage',
    },
    ANNUL_ITEM: {
      title: 'integrityResolution.dialog.annulItemTitle',
      message: 'integrityResolution.dialog.annulItemMessage',
    },
    ANNUL_ATTEMPT: {
      title: 'integrityResolution.dialog.annulAttemptTitle',
      message: 'integrityResolution.dialog.annulAttemptMessage',
    },
  };

/**
 * HU116: the professor's three decisions about one integrity alert, Discard, Void question and Void attempt.
 * Every decision asks for confirmation in an accessible `GenericConfirmModal`; annulling also asks for a
 * reason of 10 to 500 characters, and the reason is optional when discarding.
 *
 * Presentational for the page: it calls the resolution service itself, and emits `resolved` with the new
 * grades so the review detail can refresh. The review detail (HU115) places it; this component is not
 * wired into any page yet.
 */
@Component({
  selector: 'app-integrity-flag-actions',
  imports: [GenericButtonStyle, GenericCallout, GenericConfirmModal, GenericTextarea, TPipe],
  templateUrl: './integrity-flag-actions.component.html',
  styleUrl: './integrity-flag-actions.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IntegrityFlagActionsComponent {
  private readonly resolutions = inject(IntegrityResolutionService);
  private readonly injector = inject(Injector);

  /** The evaluation the alert belongs to. */
  readonly evaluationId = input.required<string>();
  /** The alert to resolve. */
  readonly flag = input.required<IntegrityFlagTarget>();

  /** The alert was resolved; the page reloads the review. */
  readonly resolved = output<IntegrityResolution>();

  readonly maxReasonLength = MAX_RESOLUTION_REASON_LENGTH;

  /** Whether the confirmation dialog is open. Two-way with `GenericConfirmModal`. */
  readonly open = signal(false);
  /** The decision waiting for confirmation, or `null`. */
  readonly pending = signal<IntegrityResolutionAction | null>(null);
  /** The reason typed in the dialog. */
  readonly reason = signal('');
  /** Set when an annulment is confirmed without a valid reason. */
  readonly reasonInvalid = signal(false);
  /** A decision is on its way to the back. */
  readonly submitting = signal(false);
  /** Why the last decision failed, or `null`. */
  readonly failure = signal<ResolutionFailure | null>(null);

  /** Whether the alert still accepts a decision (`OPEN` or `CONTACTED`). */
  readonly canResolve = computed(() => isResolvable(this.flag().status));
  /** Whether the pending decision annuls, which makes the reason required. */
  readonly isAnnul = computed(() => {
    const action = this.pending();
    return action !== null && annulsGrade(action);
  });
  readonly dialogTitleKey = computed(() => DIALOG_KEYS[this.pending() ?? 'DISMISS'].title);
  readonly dialogMessageKey = computed(() => DIALOG_KEYS[this.pending() ?? 'DISMISS'].message);
  readonly reasonHintKey = computed(() =>
    this.isAnnul()
      ? 'integrityResolution.reason.requiredHint'
      : 'integrityResolution.reason.optionalHint',
  );
  readonly failureKey = computed(() => {
    const kind = this.failure();
    return kind === null ? null : `integrityResolution.errors.${kind}`;
  });

  /**
   * Opens the confirmation for one decision, with an empty reason.
   * @param action the decision the professor picked
   */
  ask(action: IntegrityResolutionAction): void {
    this.pending.set(action);
    this.reason.set('');
    this.reasonInvalid.set(false);
    this.failure.set(null);
    this.open.set(true);
  }

  /**
   * The professor confirmed. An annulment with a reason outside 10 to 500 characters is not sent: the dialog
   * opens again with the error, because `GenericConfirmModal` closes itself on confirm.
   */
  onConfirm(): void {
    const action = this.pending();
    if (action === null) {
      return;
    }
    const reason = this.reason().trim();
    if (
      annulsGrade(action) &&
      (reason.length < MIN_ANNUL_REASON_LENGTH || reason.length > MAX_RESOLUTION_REASON_LENGTH)
    ) {
      this.reasonInvalid.set(true);
      // The modal writes `open` back as false when it confirms. Reopening in the same turn would match the
      // last bound value and Angular would not push it, so the dialog reopens after the next render.
      afterNextRender(() => this.open.set(true), { injector: this.injector });
      return;
    }
    this.reasonInvalid.set(false);
    this.submitting.set(true);
    this.failure.set(null);
    const request: IntegrityResolutionRequest = reason.length > 0 ? { action, reason } : { action };
    this.resolutions.resolve(this.evaluationId(), this.flag().flagId, request).subscribe({
      next: resolution => {
        this.submitting.set(false);
        this.pending.set(null);
        this.resolved.emit(resolution);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.pending.set(null);
        this.failure.set(failureOf(error));
      },
    });
  }

  /** The professor cancelled with the button or Esc: nothing is sent. */
  onCancel(): void {
    this.pending.set(null);
    this.reasonInvalid.set(false);
  }
}

/**
 * Turns a failed call into the message the professor reads.
 * @param error what HttpClient raised
 * @returns the failure kind, `generic` when the status is not one the screen explains
 */
function failureOf(error: unknown): ResolutionFailure {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  return FAILURE_BY_STATUS[status] ?? 'generic';
}
