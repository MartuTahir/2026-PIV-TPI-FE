import { formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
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
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  AdminPage,
  CalibrationAuditEvent,
  failureStatus,
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
  policyProblem,
  VerificationPolicy,
} from '../../data-access/calibration-governance.models';
import { CalibrationGovernanceService } from '../../data-access/calibration-governance.service';
import {
  actorRoleKey,
  AUDIT_ACTIONS,
  auditActionKey,
  auditReason,
  INTERVAL_PRESETS,
  intervalText,
} from '../../data-access/calibration-governance.view';
import { CalibrationLimitsPanelComponent } from '../calibration-limits-panel/calibration-limits-panel.component';
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';

export type GovernanceTab = 'audit' | 'policy' | 'limits';
const TABS: readonly GovernanceTab[] = ['audit', 'policy', 'limits'];

const PAGE_SIZE = 20;
/** @param reason what the admin typed @returns whether the service would accept it as a reason */
const reasonFits = (reason: string): boolean => {
  const length = reason.trim().length;
  return length >= MIN_REASON_LENGTH && length <= MAX_REASON_LENGTH;
};

/**
 * Calibration governance (`/admin/llm/golden-set/governance`, ADMIN only).
 *
 * Administrative views of the calibration that llm-service already serves: the audit trail of
 * every course (reading it asks for a reason, recorded with the access), the periodic verification
 * policy of one course, and the institutional calibration limits. Courses are picked and shown by
 * name, and recorded codes are said in words: the admin never reads an id or a backend code.
 */
@Component({
  selector: 'app-calibration-governance-page',
  imports: [
    AnnouncePaginationDirective,
    CalibrationLimitsPanelComponent,
    CoursePickerComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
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
  providers: [CourseLookupService],
})
export class CalibrationGovernancePageComponent {
  private readonly governance = inject(CalibrationGovernanceService);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly courses = inject(CourseLookupService);

  readonly pageSize = PAGE_SIZE;
  readonly minReason = MIN_REASON_LENGTH;
  readonly maxReason = MAX_REASON_LENGTH;
  readonly activeTab = signal<GovernanceTab>('audit');

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return TABS.map(id => ({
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

  /** What the filter offers: every action, then each one in words. */
  readonly actionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('admin.calibrationGovernance.audit.allActions') },
      ...AUDIT_ACTIONS.map(action => ({
        value: action,
        label: this.i18n.t(auditActionKey(action)),
      })),
    ];
  });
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
      { key: 'actor', header: header('actor') },
      { key: 'reason', header: header('reason') },
    ];
  });

  readonly auditRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    this.courses.names();
    return (this.audit()?.items ?? []).map(event => ({
      id: event.event_id,
      occurred: this.date(event.occurred_at),
      action: this.i18n.t(auditActionKey(event.action)),
      course: event.course_id
        ? this.courses.label(event.course_id)
        : this.i18n.t('admin.calibrationGovernance.audit.wholePlatform'),
      actor: this.roleText(event.actor_role),
      reason: this.reasonText(event.reason_code),
    }));
  });

  constructor() {
    // The courses of the rows are named as their names arrive.
    effect(() => {
      const ids = (this.audit()?.items ?? [])
        .map(event => event.course_id)
        .filter((id): id is string => !!id);
      untracked(() => this.courses.request(ids));
    });
  }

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
   * Picking another course hides the form until that one is loaded, so a save never sends the
   * settings of one course to another.
   */
  readonly policyLoadedFor = signal<string | null>(null);

  /** The usual intervals in words, plus the one the course has when it is not among them. */
  readonly intervalOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const current = Number(this.policyInterval());
    const seconds =
      Number.isInteger(current) && current > 0 && !INTERVAL_PRESETS.includes(current)
        ? [...INTERVAL_PRESETS, current].sort((a, b) => a - b)
        : INTERVAL_PRESETS;
    return seconds.map(value => ({ value: String(value), label: this.intervalLabel(value) }));
  });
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

  /** @param courseId the course the admin picked; its policy is read right away */
  pickCourse(courseId: string): void {
    this.policyCourse.set(courseId);
    this.loadPolicy();
  }

  loadPolicy(): void {
    const course = this.policyCourse().trim();
    if (course === '') {
      return;
    }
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
          // Only a 404 means the course has no policy yet: that is no error, the form creates one.
          if (failureStatus(failure) === 404) {
            this.policyEnabled.set(false);
            this.policyInterval.set('86400');
            this.policyReason.set('');
            this.policyLoadedFor.set(course);
            return;
          }
          this.policyError.set(this.failureText(failure));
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

  /** @param seconds a verification interval @returns it in words, e.g. "every 3 days" */
  intervalLabel(seconds: number): string {
    const { key, count } = intervalText(seconds);
    return this.i18n.t(key, { count });
  }

  /** @param id a tab the tabs emitted */
  selectTab(id: string): void {
    const tab = TABS.find(candidate => candidate === id);
    if (tab) {
      this.activeTab.set(tab);
    }
  }

  private roleText(role: string | null | undefined): string {
    const key = actorRoleKey(role);
    return key ? this.i18n.t(key) : '—';
  }

  private reasonText(reason: string | null | undefined): string {
    const shown = auditReason(reason);
    if (!shown) {
      return '—';
    }
    return 'text' in shown ? shown.text : this.i18n.t(shown.key);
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
