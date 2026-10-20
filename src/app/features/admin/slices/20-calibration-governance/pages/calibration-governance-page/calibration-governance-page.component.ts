import { formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSkeleton,
  GenericSwitch,
  GenericTabItem,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericTabs,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import {
  AdminCalibrationDraft,
  AdminPage,
  CalibrationAuditEvent,
  failureStatus,
  MAX_INTERVAL_SECONDS,
  MAX_REASON_LENGTH,
  MIN_INTERVAL_SECONDS,
  MIN_REASON_LENGTH,
  policyProblem,
  VerificationPolicy,
} from '../../data-access/calibration-governance.models';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';
import { CalibrationLimitsPanelComponent } from '../calibration-limits-panel/calibration-limits-panel.component';

export type GovernanceTab = 'audit' | 'drafts' | 'policy' | 'limits';

const PAGE_SIZE = 20;
/** @param reason what the admin typed @returns whether the service would accept it as a reason */
const reasonFits = (reason: string): boolean => {
  const length = reason.trim().length;
  return length >= MIN_REASON_LENGTH && length <= MAX_REASON_LENGTH;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** @param id a long id @returns its first eight characters */
const shortId = (id: string | null | undefined): string => (id ? id.slice(0, 8) : '—');

/**
 * Calibration governance (`/admin/llm/golden-set/governance`, ADMIN only).
 *
 * Administrative views of the calibration that llm-service already serves: the audit trail and the
 * calibration drafts of every course (reading either asks for a reason, recorded with the access),
 * the periodic verification policy of one course, which the admin can turn on or off, and the
 * institutional calibration limits.
 */
@Component({
  selector: 'app-calibration-governance-page',
  imports: [
    CalibrationLimitsPanelComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
    GenericSkeleton,
    GenericSwitch,
    GenericTable,
    GenericTabs,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './calibration-governance-page.component.html',
  styleUrl: './calibration-governance-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationGovernancePageComponent {
  private readonly governance = inject(CalibrationGovernanceService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = PAGE_SIZE;
  readonly minReason = MIN_REASON_LENGTH;
  readonly maxReason = MAX_REASON_LENGTH;
  readonly minInterval = MIN_INTERVAL_SECONDS;
  readonly maxInterval = MAX_INTERVAL_SECONDS;
  readonly activeTab = signal<GovernanceTab>('audit');

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return (['audit', 'drafts', 'policy', 'limits'] as const).map(id => ({
      id,
      label: this.i18n.t(`admin.calibrationGovernance.tabs.${id}`),
    }));
  });

  // ---- Audit trail -------------------------------------------------------------------------

  readonly auditReason = signal('');
  readonly auditAction = signal('');
  readonly auditPage = signal(0);
  readonly audit = signal<AdminPage<CalibrationAuditEvent> | null>(null);
  readonly auditLoading = signal(false);
  readonly auditError = signal<string | null>(null);
  readonly auditReasonOk = computed(() => reasonFits(this.auditReason()));
  /** The filters of the last search: its other pages are read with them, not with later edits. */
  private auditFilter: { reason: string; action?: string } | null = null;
  private auditRequest: Subscription | null = null;

  readonly auditColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`admin.calibrationGovernance.audit.columns.${key}`);
    return [
      { key: 'occurred', header: header('occurred') },
      { key: 'action', header: header('action') },
      { key: 'course', header: header('course') },
      { key: 'run', header: header('run') },
      { key: 'actor', header: header('actor') },
      { key: 'reason_code', header: header('reasonCode') },
      { key: 'request_id', header: header('requestId') },
    ];
  });

  readonly auditRows = computed<GenericTableRow[]>(() =>
    (this.audit()?.items ?? []).map(event => ({
      id: event.event_id,
      occurred: this.date(event.occurred_at),
      action: event.action,
      course: shortId(event.course_id),
      run: shortId(event.calibration_run_id),
      actor: event.actor_role ?? '—',
      reason_code: event.reason_code ?? '—',
      request_id: event.request_id ?? '—',
    })),
  );

  /**
   * @param page zero-based page; a new search starts at the first one with the filters on screen,
   *   and another page of it keeps the filters it was made with
   */
  searchAudit(page = 0): void {
    if (page === 0 || !this.auditFilter) {
      if (!this.auditReasonOk()) {
        return;
      }
      this.auditFilter = {
        reason: this.auditReason().trim(),
        action: this.auditAction().trim() || undefined,
      };
    }
    this.auditPage.set(page);
    if (page === 0) {
      this.audit.set(null);
    }
    this.auditLoading.set(true);
    this.auditError.set(null);
    this.auditRequest?.unsubscribe();
    this.auditRequest = this.governance
      .auditEvents({ ...this.auditFilter, page, size: PAGE_SIZE })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.audit.set(result);
          this.auditLoading.set(false);
        },
        error: (failure: unknown) => {
          this.auditLoading.set(false);
          this.auditError.set(this.failureText(failure));
        },
      });
  }

  // ---- Calibration drafts ------------------------------------------------------------------

  readonly draftsReason = signal('');
  readonly draftsPage = signal(0);
  readonly drafts = signal<AdminPage<AdminCalibrationDraft> | null>(null);
  readonly draftsLoading = signal(false);
  readonly draftsError = signal<string | null>(null);
  readonly draftsReasonOk = computed(() => reasonFits(this.draftsReason()));
  /** The reason of the last search, kept for its other pages. */
  private draftsFilter: string | null = null;
  private draftsRequest: Subscription | null = null;

  readonly draftColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t(`admin.calibrationGovernance.drafts.columns.${key}`);
    return [
      { key: 'draft', header: header('draft') },
      { key: 'course', header: header('course') },
      { key: 'target', header: header('target') },
      { key: 'state', header: header('state') },
      { key: 'revision', header: header('revision'), align: 'right' },
      { key: 'updated', header: header('updated') },
    ];
  });

  readonly draftRows = computed<GenericTableRow[]>(() =>
    (this.drafts()?.items ?? []).map(draft => ({
      id: draft.draft_id,
      draft: shortId(draft.draft_id),
      course: shortId(draft.course_id),
      target: draft.challenge_id
        ? `${draft.target_type} · ${shortId(draft.challenge_id)}`
        : draft.target_type,
      state: draft.state,
      revision: draft.revision,
      updated: this.date(draft.updated_at),
    })),
  );

  /** @param page zero-based page; another page of a search keeps the reason it was made with */
  searchDrafts(page = 0): void {
    if (page === 0 || this.draftsFilter === null) {
      if (!this.draftsReasonOk()) {
        return;
      }
      this.draftsFilter = this.draftsReason().trim();
    }
    this.draftsPage.set(page);
    if (page === 0) {
      this.drafts.set(null);
    }
    this.draftsLoading.set(true);
    this.draftsError.set(null);
    this.draftsRequest?.unsubscribe();
    this.draftsRequest = this.governance
      .drafts(this.draftsFilter, page, PAGE_SIZE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          this.drafts.set(result);
          this.draftsLoading.set(false);
        },
        error: (failure: unknown) => {
          this.draftsLoading.set(false);
          this.draftsError.set(this.failureText(failure));
        },
      });
  }

  // ---- Verification policy -----------------------------------------------------------------

  readonly policyCourse = signal('');
  readonly policy = signal<VerificationPolicy | null>(null);
  readonly policyLoading = signal(false);
  readonly policyError = signal<string | null>(null);
  readonly policyEnabled = signal(false);
  readonly policyInterval = signal('');
  readonly policyReason = signal('');
  readonly policySaving = signal(false);
  /** Saving keeps its Idempotency-Key while a retry may repeat it. */
  private policyRequest: Subscription | null = null;
  private policyKey: { intent: string; key: string } | null = null;
  /**
   * The course whose policy the form shows: one that has it, or one that has none yet (404).
   * Typing another course hides the form until that one is loaded, so a save never sends the
   * settings of one course to another.
   */
  readonly policyLoadedFor = signal<string | null>(null);

  readonly courseValid = computed(() => UUID.test(this.policyCourse().trim()));
  readonly policyEditable = computed(
    () => this.policyLoadedFor() !== null && this.policyLoadedFor() === this.policyCourse().trim(),
  );
  readonly policyUpdate = computed(() => ({
    course_cohort_id: this.policyLoadedFor() ?? '',
    enabled: this.policyEnabled(),
    interval_seconds: Number(this.policyInterval()),
    reason: this.policyReason().trim() || undefined,
  }));
  readonly policyFormProblem = computed(() => policyProblem(this.policyUpdate()));

  loadPolicy(): void {
    if (!this.courseValid()) {
      return;
    }
    const course = this.policyCourse().trim();
    this.policyLoading.set(true);
    this.policyError.set(null);
    this.policyLoadedFor.set(null);
    this.policyRequest?.unsubscribe();
    this.policyRequest = this.governance
      .policy(course)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: policy => {
          this.policyLoading.set(false);
          this.showPolicy(policy);
          this.policyLoadedFor.set(course);
        },
        error: (failure: unknown) => {
          this.policyLoading.set(false);
          this.policy.set(null);
          this.policyError.set(this.failureText(failure));
          // Only a 404 means the course has no policy yet: then the form creates one.
          if (failureStatus(failure) === 404) {
            this.policyEnabled.set(false);
            this.policyInterval.set('86400');
            this.policyReason.set('');
            this.policyLoadedFor.set(course);
          }
        },
      });
  }

  savePolicy(): void {
    if (!this.policyEditable() || this.policyFormProblem() || this.policySaving()) {
      return;
    }
    const update = this.policyUpdate();
    const intent = JSON.stringify(update);
    if (this.policyKey?.intent !== intent) {
      this.policyKey = { intent, key: crypto.randomUUID() };
    }
    this.policySaving.set(true);
    this.policyError.set(null);
    this.governance
      .updatePolicy(update, this.policyKey.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: policy => {
          this.policySaving.set(false);
          this.policyKey = null;
          // The admin may have moved to another course while this one was saving.
          if (this.policyLoadedFor() === update.course_cohort_id) {
            this.showPolicy(policy);
          }
          this.toast.success(this.i18n.t('admin.calibrationGovernance.policy.saved'));
        },
        error: (failure: unknown) => {
          this.policySaving.set(false);
          // A lost answer keeps the key: saving again must not apply the change twice.
          const status = failureStatus(failure);
          if (status > 0 && status < 500 && status !== 408 && status !== 429) {
            this.policyKey = null;
          }
          this.policyError.set(this.failureText(failure, true));
        },
      });
  }

  /** @param value an ISO date @returns it in the active language, or a dash */
  date(value: string | null | undefined): string {
    return value ? formatDate(value, 'short', this.i18n.locale()) : '—';
  }

  /** @param id a tab the tabs emitted */
  selectTab(id: string): void {
    if (id === 'audit' || id === 'drafts' || id === 'policy' || id === 'limits') {
      this.activeTab.set(id);
    }
  }

  private showPolicy(policy: VerificationPolicy): void {
    this.policy.set(policy);
    this.policyEnabled.set(policy.enabled);
    this.policyInterval.set(String(policy.interval_seconds));
    this.policyReason.set('');
  }

  /** @returns why a request failed, from its status; never the server's text */
  private failureText(failure: unknown, saving = false): string {
    const status = failureStatus(failure);
    const key =
      saving && (status === 400 || status === 404)
        ? 'saveRejected'
        : status === 400
          ? 'badRequest'
          : status === 401 || status === 403
            ? 'forbidden'
            : status === 404
              ? 'notFound'
              : status === 409
                ? 'conflict'
                : 'unavailable';
    return this.i18n.t(`admin.calibrationGovernance.errors.${key}`);
  }
}
