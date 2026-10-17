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

import { EMPTY, catchError, exhaustMap, map, switchMap, timer } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericStat,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { attendanceErrorMessage } from '../../../data-access/attendance/attendance-errors';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  ATTENDANCE_LIVE_POLL_SECONDS,
  AttendanceAlert,
  AttendanceAlertLevel,
  AttendanceClassStatus,
  AttendanceLive,
  AttendanceNetworkZone,
  AttendanceResolveAction,
  DEFAULT_NEXT_STUDENT_KEY,
  attendanceStudentName,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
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
  level: AttendanceAlertLevel | undefined;
  network: AttendanceNetworkZone | undefined;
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
    GenericSelect,
    GenericSkeleton,
    GenericStat,
    GenericTabs,
    AttendanceManualTableComponent,
    AttendanceQrProjectorComponent,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (detail.isLoading() && !detail.value()) {
      <generic-skeleton variant="card" />
    } @else if (detail.error() || !detail.value()) {
      <generic-empty-state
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
              <div class="state" aria-live="polite">
                <span class="state-label">{{ 'courses.attendance.qr.stats.state' | t }}</span>
                <generic-badge [tone]="isOpen() ? 'success' : 'neutral'">
                  {{
                    (isOpen() ? 'courses.attendance.qr.live' : 'courses.attendance.qr.closed') | t
                  }}
                </generic-badge>
              </div>
            </div>

            <section class="alerts" aria-labelledby="alerts-title">
              <h3 id="alerts-title">{{ 'courses.attendance.qr.alerts.title' | t }}</h3>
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
              @if (showAlerts()) {
                <div id="alerts-body" class="alerts-body">
                  @if (hiddenCount() > 0) {
                    <p class="hidden-note">
                      {{ 'courses.attendance.qr.alerts.hidden' | t: { count: hiddenCount() } }}
                    </p>
                  }

                  @if (alerts().length === 0) {
                    <generic-empty-state
                      [title]="'courses.attendance.qr.alerts.emptyTitle' | t"
                      [description]="'courses.attendance.qr.alerts.emptyBody' | t"
                    />
                  } @else {
                    <ul class="alert-list">
                      @for (alert of alerts(); track alert.id) {
                        <li class="alert">
                          <div class="alert-copy">
                            <generic-badge [tone]="levelTone(alert.level)" size="sm">
                              {{ 'courses.attendance.qr.alerts.levels.' + alert.level | t }}
                            </generic-badge>
                            <strong>
                              {{ 'courses.attendance.qr.alerts.types.' + alert.type | t }}
                            </strong>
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
              }
            </section>

            <section class="roster" aria-labelledby="roster-title">
              <h3 id="roster-title">{{ 'courses.attendance.qr.roster.title' | t }}</h3>
              <p class="hint">{{ 'courses.attendance.qr.roster.hint' | t }}</p>
              <ul class="legend" [attr.aria-label]="'courses.attendance.manual.legendAria' | t">
                @for (status of store.activeStatuses(); track status.id) {
                  <li>
                    <app-attendance-status-chip
                      [letter]="status.letter"
                      [color]="status.color"
                      [name]="status.name"
                    />
                  </li>
                }
              </ul>
              <app-attendance-manual-table
                entryMode="KEYS"
                [students]="detail.value()!.students"
                [statuses]="store.activeStatuses()"
                [nextStudentKey]="nextStudentKey()"
                [marks]="marks()"
                [readOnly]="!canWrite()"
                [canUnmark]="cannotUnmark"
                [showStatusName]="false"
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
    .qr {
      display: flex;
      flex-direction: column;
      gap: 1rem;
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
      color: var(--text-primary);
      overflow-wrap: anywhere;
    }

    h2 {
      font-size: var(--fs-h3);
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
      align-items: center;
    }

    .state {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .state-label,
    .hidden-note,
    .hint {
      color: var(--text-secondary);
    }

    .hint {
      margin: 0;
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
  protected readonly showAlerts = signal(true);

  private readonly live = signal<AttendanceLive | undefined>(undefined);
  private readonly classStatus = linkedSignal<AttendanceClassStatus>(
    () => this.detail.value()?.status ?? 'OPEN',
  );
  /** Marks the professor set from the roster, shown before the next poll confirms them. */
  private readonly overrides = signal<Record<string, string>>({});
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

  /** Status id per student: what the professor just set, else what the server has. */
  protected readonly marks = computed<Record<string, string | null>>(() => {
    const marks: Record<string, string | null> = {};
    for (const student of this.detail.value()?.students ?? []) {
      marks[student.studentId] = this.statusOf(student.studentId) || null;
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
    const pollKey = computed<PollKey | undefined>(() => {
      const classId = this.classId();
      return classId
        ? {
            classId,
            open: this.isOpen(),
            level: (this.levelFilter() || undefined) as AttendanceAlertLevel | undefined,
            network: (this.networkFilter() || undefined) as AttendanceNetworkZone | undefined,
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
            return this.service.live(key.classId, key.level, key.network).pipe(
              map(live => ({ live, requestedAt })),
              catchError(() => EMPTY),
            );
          }
          return timer(0, ATTENDANCE_LIVE_POLL_SECONDS * 1000).pipe(
            exhaustMap(() => {
              const requestedAt = this.actionCount;
              return this.service.live(key.classId, key.level, key.network).pipe(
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
        this.resolvedAlerts.update(current => new Set([...current, alert.id]));
        if (action === 'SET_ABSENT') this.refreshLive();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  /** A QR mark cannot go back to unmarked, so the table does not offer it. */
  protected readonly cannotUnmark = (): boolean => false;

  /** A QR mark cannot go back to unmarked, so a cleared mark is ignored. */
  protected onMarkChange(change: AttendanceMarkChange): void {
    if (change.statusId) this.changeStatus(change.studentId, change.statusId);
  }

  protected changeStatus(studentId: string, statusId: string): void {
    const classId = this.classId();
    if (!classId || !statusId || statusId === this.statusOf(studentId)) return;
    this.feedback.set('');
    this.service.saveRecords(classId, [{ studentId, statusId }]).subscribe({
      next: () => {
        this.actionCount++;
        this.overrides.update(current => ({ ...current, [studentId]: statusId }));
      },
      error: (error: unknown) => this.showError(error),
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
    this.service
      .live(
        classId,
        (this.levelFilter() || undefined) as AttendanceAlertLevel | undefined,
        (this.networkFilter() || undefined) as AttendanceNetworkZone | undefined,
      )
      .subscribe({
        next: live => this.applyLive(live, requestedAt),
        error: () => undefined,
      });
  }

  private showError(error: unknown): void {
    this.feedback.set(attendanceErrorMessage(error, this.i18n));
  }
}
