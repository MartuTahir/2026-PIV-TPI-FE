import { formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, throwError } from 'rxjs';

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
  AuditQuery,
  CalibrationAuditEvent,
  failureStatus,
  MAX_REASON_LENGTH,
  MIN_REASON_LENGTH,
  policyProblem,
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
  /**
   * The search asked for, or `null` before the first one. Every search is a new object, so
   * searching again with the same filters reads (and records the access) again.
   */
  private readonly auditQuery = signal<AuditQuery | null>(null);
  private readonly auditResource = rxResource({
    params: () => this.auditQuery() ?? undefined,
    stream: ({ params }) => this.governance.auditEvents(params),
  });
  readonly auditPage = computed(() => this.auditQuery()?.page ?? 0);
  /** The page on screen: a new search starts empty, another page keeps the last one meanwhile. */
  readonly audit = linkedSignal<
    { page: number; result: AdminPage<CalibrationAuditEvent> | undefined },
    AdminPage<CalibrationAuditEvent> | null
  >({
    source: () => ({
      page: this.auditPage(),
      result: this.auditResource.hasValue() ? this.auditResource.value() : undefined,
    }),
    computation: ({ page, result }, previous) =>
      result ?? (page === 0 ? null : (previous?.value ?? null)),
  });
  readonly auditLoading = computed(() => this.auditResource.isLoading());
  readonly auditError = computed(() => {
    const failure = this.auditResource.error();
    return failure ? this.failureText(failure) : null;
  });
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
    const last = this.auditQuery();
    if (page !== 0 && last) {
      // Another page of the last search keeps the filters it was made with, not later edits.
      this.auditQuery.set({ ...last, page });
      return;
    }
    if (!this.auditReasonOk()) {
      return;
    }
    this.auditQuery.set({
      reason: this.auditReason().trim(),
      action: this.auditAction().trim() || undefined,
      page,
      size: PAGE_SIZE,
    });
  }

  // ---- Verification policy -----------------------------------------------------------------

  readonly policyCourse = signal('');
  /** The course whose policy is asked for; a new object per load, so loading again reads again. */
  private readonly policyQuery = signal<{ course: string } | null>(null);
  /** The policy of a course, or `null` when it has none yet (404): the form then creates one. */
  private readonly policyResource = rxResource({
    params: () => this.policyQuery() ?? undefined,
    stream: ({ params }) =>
      this.governance.policy(params.course).pipe(
        map(policy => ({ course: params.course, policy })),
        catchError((failure: unknown) =>
          failureStatus(failure) === 404
            ? of({ course: params.course, policy: null })
            : throwError(() => failure),
        ),
      ),
  });
  private readonly policyLoaded = computed(() =>
    this.policyResource.hasValue() ? this.policyResource.value() : undefined,
  );
  readonly policy = computed(() => this.policyLoaded()?.policy ?? null);
  readonly policyLoading = computed(() => this.policyResource.isLoading());
  /** Why saving failed; cleared by the next load or save. */
  private readonly policySaveError = signal<string | null>(null);
  readonly policyError = computed(() => {
    const failure = this.policyResource.error();
    return this.policySaveError() ?? (failure ? this.failureText(failure) : null);
  });
  // The form starts from the loaded policy, or from a new one turned off, once a day.
  readonly policyEnabled = linkedSignal(() => this.policyLoaded()?.policy?.enabled ?? false);
  readonly policyInterval = linkedSignal(() =>
    String(this.policyLoaded()?.policy?.interval_seconds ?? 86400),
  );
  readonly policyReason = linkedSignal(() => {
    this.policyLoaded();
    return '';
  });
  readonly policySaving = signal(false);
  /** Saving keeps its Idempotency-Key while a retry may repeat it. */
  private policyKey: { intent: string; key: string } | null = null;
  /**
   * The course whose policy the form shows: one that has it, or one that has none yet (404).
   * Picking another course hides the form until that one is loaded, so a save never sends the
   * settings of one course to another.
   */
  readonly policyLoadedFor = computed(() => this.policyLoaded()?.course ?? null);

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
    this.policySaveError.set(null);
    this.policyQuery.set({ course });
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
    this.policySaveError.set(null);
    this.governance
      .updatePolicy(update, this.policyKey.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: policy => {
          this.policySaving.set(false);
          this.policyKey = null;
          // The admin may have moved to another course while this one was saving.
          if (this.policyLoadedFor() === update.course_cohort_id) {
            this.policyResource.set({ course: update.course_cohort_id, policy });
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
          this.policySaveError.set(this.failureText(failure, true));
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
