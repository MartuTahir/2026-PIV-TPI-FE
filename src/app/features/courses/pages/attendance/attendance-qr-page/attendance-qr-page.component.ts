import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { EMPTY, Subject, catchError, concatMap, exhaustMap, map, of, switchMap, timer } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericStat,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { attendanceErrorMessage } from '../../../data-access/attendance/attendance-errors';
import {
  AttendanceMark,
  markOfRosterStudent,
  plainText,
  sameAttendanceMark,
} from '../../../data-access/attendance/attendance-marks';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  ATTENDANCE_LIVE_POLL_SECONDS,
  AttendanceAlert,
  AttendanceAlertLevel,
  AttendanceClassDetail,
  AttendanceClassStatus,
  AttendanceLive,
  AttendanceResolveAction,
  AttendanceStatus,
  DEFAULT_NEXT_STUDENT_KEY,
  attendanceStudentName,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceToastService } from '../../../data-access/attendance/attendance-toast.service';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceHelpComponent } from '../../../ui/attendance/attendance-help/attendance-help.component';
import { AttendanceStatusChipComponent } from '../../../ui/attendance/attendance-status-chip/attendance-status-chip.component';
import {
  AttendanceManualTableComponent,
  AttendanceMarkChange,
} from '../../../ui/attendance/attendance-manual-table/attendance-manual-table.component';
import { AttendanceQrProjectorComponent } from './attendance-qr-projector.component';

/** Request that identifies one poll: the class, the filters and whether it is still open. */
interface PollKey {
  classId: string;
  open: boolean;
}

/**
 * A QR class while it runs: the professor panel with live counters, alerts and the roster, and the
 * projector view with the rotating code.
 */
@Component({
  selector: 'app-attendance-qr-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericStat,
    GenericTabs,
    AttendanceManualTableComponent,
    AttendanceQrProjectorComponent,
    AttendanceHelpComponent,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let loadingDetail = detail.isLoading() && !detail.value();
    <p class="tpi-sr-only" role="status">
      {{ loadingDetail ? ('courses.attendance.loading' | t) : '' }}
    </p>
    @if (detail.isLoading() && !detail.value()) {
      <div class="loading">
        <generic-skeleton variant="card" aria-hidden="true" />
      </div>
    } @else if (detail.error() || !detail.value()) {
      <generic-empty-state
        role="status"
        [title]="'courses.attendance.qr.loadErrorTitle' | t"
        [description]="'courses.attendance.qr.loadErrorBody' | t"
      >
        <a action genericButton variant="primary" size="sm" [routerLink]="startLink()">
          {{ 'courses.attendance.manual.backToStart' | t }}
        </a>
      </generic-empty-state>
    } @else {
      <div class="qr">
        <header class="header">
          <h2>{{ classTitle() }}</h2>
          @if (canWrite()) {
            <generic-button
              [variant]="isOpen() ? 'danger' : 'secondary'"
              size="sm"
              [disabled]="isChangingStatus()"
              (click)="toggleClass()"
            >
              {{ (isOpen() ? 'courses.attendance.qr.close' : 'courses.attendance.qr.reopen') | t }}
            </generic-button>
          }
        </header>

        <generic-tabs [tabs]="tabs()" [(activeId)]="activeTab" />

        @if (feedback(); as message) {
          <div aria-live="polite">
            <generic-callout tone="danger">
              <p>{{ message }}</p>
            </generic-callout>
          </div>
        }

        @if (activeTab() === 'panel') {
          <section
            class="panel"
            role="tabpanel"
            [attr.aria-label]="'courses.attendance.qr.tabPanel' | t"
          >
            <div class="stats">
              <generic-stat
                [label]="'courses.attendance.qr.stats.present' | t"
                [value]="present()"
                [of]="'/ ' + total()"
              />
              <generic-stat
                [label]="'courses.attendance.qr.stats.alerts' | t"
                [value]="alerts().length"
                [tone]="alerts().length > 0 ? 'danger' : 'success'"
              />
              <div class="filters">
                <generic-select
                  [label]="'courses.attendance.qr.alerts.levelFilter' | t"
                  [placeholder]="'courses.attendance.qr.alerts.all' | t"
                  [options]="levelOptions()"
                  [(value)]="levelFilter"
                />
                <generic-select
                  [label]="'courses.attendance.qr.alerts.networkFilter' | t"
                  [placeholder]="'courses.attendance.qr.alerts.all' | t"
                  [options]="networkOptions()"
                  [(value)]="networkFilter"
                />
                <generic-button
                  class="alerts-toggle"
                  variant="secondary"
                  size="md"
                  [ariaExpanded]="showAlerts()"
                  ariaControls="alerts-body"
                  (click)="showAlerts.set(!showAlerts())"
                >
                  {{
                    (showAlerts()
                      ? 'courses.attendance.qr.alerts.hide'
                      : 'courses.attendance.qr.alerts.show'
                    ) | t
                  }}
                </generic-button>
              </div>
            </div>

            @if (showAlerts()) {
              <section class="alerts" [attr.aria-label]="'courses.attendance.qr.alerts.title' | t">
                <div id="alerts-body" class="alerts-body">
                  @if (hiddenCount() > 0) {
                    <p class="hidden-note">
                      {{ 'courses.attendance.qr.alerts.hidden' | t: { count: hiddenCount() } }}
                    </p>
                  }

                  @if (filteredAlerts().length === 0) {
                    <generic-empty-state
                      [title]="'courses.attendance.qr.alerts.emptyTitle' | t"
                      [description]="'courses.attendance.qr.alerts.emptyBody' | t"
                    />
                  } @else {
                    <ul class="alert-list">
                      @for (alert of filteredAlerts(); track alert.id) {
                        <li class="alert">
                          <div class="alert-copy">
                            <generic-badge [tone]="levelTone(alert.level)" size="sm">
                              {{ 'courses.attendance.qr.alerts.levels.' + alert.level | t }}
                            </generic-badge>
                            <strong>
                              {{ 'courses.attendance.qr.alerts.types.' + alert.type | t }}
                            </strong>
                            <span class="dash" aria-hidden="true">–</span>
                            <span>{{ alertStudents(alert) }}</span>
                          </div>
                          @if (canWrite()) {
                            <div class="alert-actions">
                              <generic-button
                                variant="secondary"
                                size="sm"
                                (click)="resolve(alert, 'CONFIRM_PRESENT')"
                              >
                                {{ 'courses.attendance.qr.alerts.confirmPresent' | t }}
                              </generic-button>
                              @for (target of alertTargets(alert); track target.id) {
                                <generic-button
                                  variant="ghost"
                                  size="sm"
                                  [destructive]="true"
                                  (click)="resolve(alert, 'SET_ABSENT', target.id)"
                                >
                                  @if (alertTargets(alert).length > 1) {
                                    {{
                                      'courses.attendance.qr.alerts.setAbsentNamed'
                                        | t: { name: target.name }
                                    }}
                                  } @else {
                                    {{ 'courses.attendance.qr.alerts.setAbsent' | t }}
                                  }
                                </generic-button>
                              }
                            </div>
                          }
                        </li>
                      }
                    </ul>
                  }
                </div>
              </section>
            }

            <section class="roster" aria-labelledby="roster-title">
              <div class="title-row">
                <h3 id="roster-title">{{ 'courses.attendance.qr.roster.title' | t }}</h3>
                <app-attendance-help
                  [text]="'courses.attendance.qr.roster.hint' | t"
                  [label]="'courses.attendance.qr.roster.helpLabel' | t"
                />
              </div>
              <div class="roster-toolbar">
                <generic-search-field
                  [label]="'courses.attendance.qr.roster.search.label' | t"
                  [placeholder]="'courses.attendance.qr.roster.search.placeholder' | t"
                  [clearLabel]="'courses.attendance.qr.roster.search.clear' | t"
                  [(value)]="rosterQuery"
                />
                <ul class="legend" [attr.aria-label]="'courses.attendance.manual.legendAria' | t">
                  @for (status of legend(); track status.id) {
                    <li>
                      <app-attendance-status-chip
                        [letter]="status.letter"
                        [color]="status.color"
                        [name]="status.name"
                      />
                    </li>
                  }
                </ul>
                <div class="state" aria-live="polite">
                  <span class="state-label">{{ 'courses.attendance.qr.stats.state' | t }}</span>
                  <generic-badge [tone]="isOpen() ? 'success' : 'neutral'">
                    {{
                      (isOpen() ? 'courses.attendance.qr.live' : 'courses.attendance.qr.closed') | t
                    }}
                  </generic-badge>
                </div>
              </div>
              <app-attendance-manual-table
                entryMode="KEYS"
                [students]="rosterStudents()"
                [present]="store.groups().present"
                [absent]="store.groups().absent"
                [tags]="store.groups().tags"
                [nextStudentKey]="nextStudentKey()"
                [marks]="marks()"
                [readOnly]="!canWrite()"
                [alertsByStudent]="alertsByStudent()"
                (markChange)="onMarkChange($event)"
              />
            </section>
          </section>
        } @else {
          @if (isOpen()) {
            <section role="tabpanel" [attr.aria-label]="'courses.attendance.qr.tabProjector' | t">
              <app-attendance-qr-projector
                [classId]="classId()!"
                [present]="present()"
                [total]="total()"
              />
            </section>
          } @else {
            <generic-empty-state
              [title]="'courses.attendance.qr.projectorClosedTitle' | t"
              [description]="'courses.attendance.qr.projectorClosedBody' | t"
            />
          }
        }
      </div>
    }
  `,
  styles: `
    .loading {
      display: grid;
    }

    .qr {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }

    .header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    h2,
    h3 {
      margin: 0;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
    }

    h2 {
      font-size: 1.05rem;
    }

    h3 {
      font-size: var(--fs-body);
    }

    .panel {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 1rem;
      align-items: start;
    }

    .state {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      margin-left: auto;
    }

    .state-label,
    .hidden-note {
      color: var(--text-secondary);
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .alerts,
    .roster {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .alerts-body {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 1rem;
    }

    /* Lines the button up with the select boxes, below their labels. */
    .alerts-toggle {
      margin-top: 1.65rem;
    }

    .hidden-note {
      margin: 0;
    }

    .title-row {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .title-row h3 {
      margin: 0;
    }

    .roster-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1.5rem;
    }

    .alert-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .alert {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.75rem;
      border: 1px solid var(--border-subtle);
      border-radius: var(--radius-control);
    }

    .alert-copy {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .dash {
      color: var(--tpi-text-secondary);
    }

    .alert-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
  `,
})
export class AttendanceQrPageComponent {
  protected readonly store = inject(AttendanceSettingsStore);
  private readonly service = inject(AttendanceService);
  private readonly toasts = inject(AttendanceToastService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  /** Class to run, bound from the route parameter. */
  readonly classId = input<string | undefined>(undefined);
  readonly cohortId = input<string>();

  protected readonly detail = this.service.classDetail(() => this.classId());
  protected readonly canWrite = this.facade.canWrite;

  protected readonly activeTab = signal('panel');
  protected readonly levelFilter = signal<string>('');
  protected readonly networkFilter = signal<string>('');
  protected readonly isChangingStatus = signal(false);
  protected readonly feedback = signal('');
  /** The alert list can be folded away to leave the roster in view. */
  protected readonly showAlerts = signal(false);

  private readonly live = signal<AttendanceLive | undefined>(undefined);
  private readonly classStatus = linkedSignal<AttendanceClassStatus>(
    () => this.detail.value()?.status ?? 'OPEN',
  );
  /** Marks the professor set from the roster, shown before the next poll confirms them. */
  private readonly overrides = signal<Record<string, string>>({});
  /** Marks edited and not saved yet: the next edit of the same student starts from them. */
  private readonly pendingMarks = signal<Record<string, AttendanceMark>>({});
  /** The saves of the roster, in the order the professor made them. */
  private readonly saveQueue = new Subject<{
    classId: string;
    change: AttendanceMarkChange;
    statusId: string;
  }>();
  /** Alerts reviewed by the professor, hidden until the next poll agrees. */
  private readonly resolvedAlerts = signal<ReadonlySet<string>>(new Set());
  /** Counts the professor's confirmed actions, to tell which live responses are older than them. */
  private actionCount = 0;

  protected readonly isOpen = computed(() => this.classStatus() === 'OPEN');
  protected readonly present = computed(() => this.live()?.present ?? 0);
  protected readonly total = computed(
    () => this.live()?.total ?? this.detail.value()?.students.length ?? 0,
  );
  protected readonly hiddenCount = computed(() => this.live()?.hiddenAlertsCount ?? 0);
  protected readonly alerts = computed<AttendanceAlert[]>(() =>
    (this.live()?.alerts ?? []).filter(alert => !this.resolvedAlerts().has(alert.id)),
  );

  /** The alerts the filters leave: they narrow this table and nothing else. */
  protected readonly filteredAlerts = computed(() => {
    const level = this.levelFilter();
    const network = this.networkFilter();
    return this.alerts().filter(
      alert => (!level || alert.level === level) && (!network || alert.networkZone === network),
    );
  });

  protected readonly tabs = computed<GenericTabItem[]>(() => [
    { id: 'panel', label: this.i18n.t('courses.attendance.qr.tabPanel') },
    { id: 'projector', label: this.i18n.t('courses.attendance.qr.tabProjector') },
  ]);

  protected readonly levelOptions = computed<GenericSelectOption[]>(() =>
    (['HIGH', 'MEDIUM', 'LOW'] as const).map(level => ({
      value: level,
      label: this.i18n.t(`courses.attendance.qr.alerts.levels.${level}`),
    })),
  );

  protected readonly networkOptions = computed<GenericSelectOption[]>(() =>
    (['CAMPUS', 'EXTERNAL', 'UNKNOWN'] as const).map(zone => ({
      value: zone,
      label: this.i18n.t(`courses.attendance.qr.alerts.zones.${zone}`),
    })),
  );

  protected readonly nextStudentKey = computed(
    () => this.store.settings()?.nextStudentKey ?? DEFAULT_NEXT_STUDENT_KEY,
  );

  /** What the professor typed to find a student of the roster. */
  protected readonly rosterQuery = signal('');

  /** The students that match the search. */
  protected readonly rosterStudents = computed(() => {
    const needle = plainText(this.rosterQuery());
    const students = this.detail.value()?.students ?? [];
    return needle
      ? students.filter(student => plainText(attendanceStudentName(student)).includes(needle))
      : students;
  });

  /** Present, absent and the complementary tags, as the legend shows them. */
  protected readonly legend = computed(() => {
    const { present, absent, tags } = this.store.groups();
    return [present, absent, ...tags].filter((status): status is AttendanceStatus => !!status);
  });

  /** Mark per student: present or absent as the live view says, tags and note as saved. */
  protected readonly marks = computed<Record<string, AttendanceMark>>(() => {
    const presentId = this.store.groups().present?.id;
    const marks: Record<string, AttendanceMark> = {};
    const pending = this.pendingMarks();
    for (const student of this.detail.value()?.students ?? []) {
      marks[student.studentId] = pending[student.studentId] ?? {
        ...markOfRosterStudent(student, presentId),
        present: !!presentId && this.statusOf(student.studentId) === presentId,
      };
    }
    return marks;
  });

  /** Unresolved alerts of each student involved in them. */
  protected readonly alertsByStudent = computed<Record<string, AttendanceAlert[]>>(() => {
    const byStudent: Record<string, AttendanceAlert[]> = {};
    for (const alert of this.alerts()) {
      for (const id of [alert.studentId, alert.relatedStudentId]) {
        if (id) (byStudent[id] ??= []).push(alert);
      }
    }
    return byStudent;
  });

  protected readonly classTitle = computed(() => {
    const current = this.detail.value();
    if (!current) return '';
    return current.label ? `${current.classDate} · ${current.label}` : current.classDate;
  });

  protected readonly startLink = computed(() => [
    '/courses',
    this.cohortId() ?? this.facade.cohort()?.id ?? '',
    'attendance',
  ]);

  private readonly names = computed(
    () =>
      new Map(
        (this.detail.value()?.students ?? []).map(student => [
          student.studentId,
          attendanceStudentName(student) || this.i18n.t('courses.attendance.manual.noName'),
        ]),
      ),
  );

  private readonly liveStatuses = computed(
    () => new Map((this.live()?.records ?? []).map(record => [record.studentId, record.statusId])),
  );

  constructor() {
    // The saves go one at a time: the server processes them in the order they were made and the
    // answers arrive in that order, so an old answer can never draw over a newer edit.
    this.saveQueue
      .pipe(
        concatMap(({ classId, change, statusId }) =>
          this.service
            .saveRecords(classId, [
              {
                studentId: change.studentId,
                statusId,
                tagIds: change.mark.tagIds,
                observation: change.mark.observation.trim() || null,
              },
            ])
            .pipe(
              map(saved => ({ change, statusId, saved, error: undefined })),
              catchError((error: unknown) => of({ change, statusId, saved: undefined, error })),
            ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(outcome => this.onSaved(outcome));

    const pollKey = computed<PollKey | undefined>(() => {
      const classId = this.classId();
      return classId
        ? {
            classId,
            open: this.isOpen(),
          }
        : undefined;
    });

    // While the class is open the panel asks for the live state every 3 seconds. exhaustMap skips
    // a tick when the previous request is still pending, and switchMap stops everything when the
    // class closes (one last read replaces the poll), the filters change (a new poll starts at
    // once) or the page is destroyed.
    toObservable(pollKey)
      .pipe(
        switchMap(key => {
          if (!key) return EMPTY;
          // A closed class has no polling, but its live state is still read once (and again when
          // the filters change) so the counters and the alert list match the saved marks.
          if (!key.open) {
            const requestedAt = this.actionCount;
            return this.service.live(key.classId).pipe(
              map(live => ({ live, requestedAt })),
              catchError(() => EMPTY),
            );
          }
          return timer(0, ATTENDANCE_LIVE_POLL_SECONDS * 1000).pipe(
            exhaustMap(() => {
              const requestedAt = this.actionCount;
              return this.service.live(key.classId).pipe(
                map(live => ({ live, requestedAt })),
                catchError(() => EMPTY),
              );
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ live, requestedAt }) => this.applyLive(live, requestedAt));
  }

  protected nameOf(studentId: string): string {
    return this.names().get(studentId) ?? this.i18n.t('courses.attendance.manual.noName');
  }

  /** Status shown for a student: what the professor just set, else what the server has. */
  protected statusOf(studentId: string): string {
    return (
      this.overrides()[studentId] ??
      this.liveStatuses().get(studentId) ??
      this.detail.value()?.students.find(student => student.studentId === studentId)?.statusId ??
      ''
    );
  }

  protected levelTone(level: AttendanceAlertLevel): 'danger' | 'gold' | 'neutral' {
    return level === 'HIGH' ? 'danger' : level === 'MEDIUM' ? 'gold' : 'neutral';
  }

  protected alertStudents(alert: AttendanceAlert): string {
    return this.alertTargets(alert)
      .map(target => target.name)
      .join(' · ');
  }

  protected alertTargets(alert: AttendanceAlert): { id: string; name: string }[] {
    const ids = [alert.studentId, ...(alert.relatedStudentId ? [alert.relatedStudentId] : [])];
    return ids.map(id => ({ id, name: this.nameOf(id) }));
  }

  protected resolve(
    alert: AttendanceAlert,
    action: AttendanceResolveAction,
    studentId?: string,
  ): void {
    const classId = this.classId();
    if (!classId) return;
    this.service.resolveAlert(classId, alert.id, action, studentId).subscribe({
      next: () => {
        this.actionCount++;
        this.toasts.saved(this.i18n.t('courses.attendance.manual.saved'));
        this.resolvedAlerts.update(current => new Set([...current, alert.id]));
        if (action === 'SET_ABSENT') this.refreshLive();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  /** Saves at once what the professor changed in the roster: the mark, its tags or its note. */
  protected onMarkChange(change: AttendanceMarkChange): void {
    const { present, absent } = this.store.groups();
    const classId = this.classId();
    if (!classId || !present || !absent) return;
    if (sameAttendanceMark(change.mark, this.marks()[change.studentId] ?? change.mark)) return;
    const statusId = change.mark.present ? present.id : absent.id;
    this.feedback.set('');
    this.pendingMarks.update(current => ({ ...current, [change.studentId]: change.mark }));
    this.saveQueue.next({ classId, change, statusId });
  }

  private onSaved(outcome: {
    change: AttendanceMarkChange;
    statusId: string;
    saved: AttendanceClassDetail | undefined;
    error: unknown;
  }): void {
    const { change, statusId, saved } = outcome;
    if (saved) {
      this.actionCount++;
      this.toasts.saved(this.i18n.t('courses.attendance.manual.saved'));
      this.overrides.update(current => ({ ...current, [change.studentId]: statusId }));
      this.detail.set(saved);
    } else {
      this.showError(outcome.error);
    }
    // What this save carried is now the server's (or was refused): a newer edit of the same
    // student stays pending until its own answer.
    this.dropPendingMark(change);
  }

  /** Forgets an edit that failed, unless a newer edit of the same student replaced it. */
  private dropPendingMark(change: AttendanceMarkChange): void {
    this.pendingMarks.update(current => {
      const pending = current[change.studentId];
      if (!pending || !sameAttendanceMark(pending, change.mark)) return current;
      const rest = { ...current };
      delete rest[change.studentId];
      return rest;
    });
  }

  protected toggleClass(): void {
    const classId = this.classId();
    if (!classId || this.isChangingStatus()) return;
    this.isChangingStatus.set(true);
    this.feedback.set('');
    const request = this.isOpen()
      ? this.service.closeClass(classId)
      : this.service.reopenClass(classId);
    request.subscribe({
      next: updated => {
        this.isChangingStatus.set(false);
        this.classStatus.set(updated.status);
        this.refreshLive();
      },
      error: (error: unknown) => {
        this.isChangingStatus.set(false);
        this.showError(error);
      },
    });
  }

  private applyLive(live: AttendanceLive, requestedAt: number): void {
    this.live.set(live);
    this.classStatus.set(live.classStatus);
    // A response requested before the professor's last action can still show the old state, so
    // the local overrides stay until a response requested after that action arrives.
    if (requestedAt !== this.actionCount) return;
    this.overrides.set({});
    this.resolvedAlerts.set(new Set());
  }

  /** One extra read, for the moments when polling is off (closed class) or a change just happened. */
  private refreshLive(): void {
    const classId = this.classId();
    if (!classId) return;
    const requestedAt = this.actionCount;
    this.service.live(classId).subscribe({
      next: live => this.applyLive(live, requestedAt),
      error: () => undefined,
    });
  }

  private showError(error: unknown): void {
    this.feedback.set(attendanceErrorMessage(error, this.i18n));
  }
}
