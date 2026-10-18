import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { attendanceErrorMessage } from '../../../data-access/attendance/attendance-errors';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceClassDetail,
  AttendanceEntryMode,
  AttendanceRecordInput,
  DEFAULT_NEXT_STUDENT_KEY,
  UpdateAttendanceSettingsRequest,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import {
  AttendanceManualTableComponent,
  AttendanceMarkChange,
} from '../../../ui/attendance/attendance-manual-table/attendance-manual-table.component';
import { AttendanceStatusChipComponent } from '../../../ui/attendance/attendance-status-chip/attendance-status-chip.component';

/** Marks of a class as the backend has them: status id per student id. */
function savedMarks(detail: AttendanceClassDetail | undefined): Record<string, string | null> {
  const marks: Record<string, string | null> = {};
  for (const student of detail?.students ?? []) {
    marks[student.studentId] = student.statusId ?? null;
  }
  return marks;
}

/** Today as `YYYY-MM-DD` in the local calendar of the browser. */
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * Manual attendance of one class. The marks are a local draft until the professor saves them in
 * one request.
 */
@Component({
  selector: 'app-attendance-manual-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericSegmented,
    GenericSkeleton,
    AttendanceManualTableComponent,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!classId()) {
      <generic-empty-state
        [title]="'courses.attendance.manual.noClassTitle' | t"
        [description]="'courses.attendance.manual.noClassBody' | t"
      >
        <a action genericButton variant="primary" size="sm" [routerLink]="startLink()">
          {{ 'courses.attendance.manual.backToStart' | t }}
        </a>
      </generic-empty-state>
    } @else if (detail.isLoading() && !detail.value()) {
      <generic-skeleton variant="card" />
    } @else if (detail.error()) {
      <generic-callout tone="danger" [title]="'courses.attendance.manual.loadError' | t">
        <generic-button variant="secondary" size="sm" (click)="detail.reload()">
          {{ 'courses.common.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (detail.value(); as current) {
      <div class="manual">
        <header class="toolbar">
          <div>
            <h2>{{ classTitle() }}</h2>
            <p class="counters" aria-live="polite">
              {{
                'courses.attendance.manual.counter'
                  | t: { marked: markedCount(), total: current.students.length }
              }}
            </p>
          </div>
        </header>

        <ul class="legend" [attr.aria-label]="'courses.attendance.manual.legendAria' | t">
          @for (status of store.activeStatuses(); track status.id) {
            <li>
              <app-attendance-status-chip
                [letter]="status.letter"
                [color]="status.color"
                [name]="status.name"
              />
              <span class="count">{{ countOf(status.id) }}</span>
            </li>
          }
        </ul>

        <p class="hint">
          {{
            (entryMode() === 'KEYS'
              ? 'courses.attendance.manual.hintKeys'
              : 'courses.attendance.manual.hintChecks'
            ) | t
          }}
        </p>

        @if (isPastClass()) {
          <generic-callout tone="info">
            <p>{{ 'courses.attendance.manual.pastClass' | t }}</p>
          </generic-callout>
        }

        <div class="mode">
          <generic-segmented
            [label]="'courses.attendance.manual.modeLabel' | t"
            [options]="modeOptions()"
            [value]="entryMode()"
            (valueChange)="changeMode($event)"
          />
        </div>

        <app-attendance-manual-table
          [students]="current.students"
          [statuses]="store.activeStatuses()"
          [entryMode]="entryMode()"
          [nextStudentKey]="nextStudentKey()"
          [marks]="draft()"
          [readOnly]="!canWrite()"
          [canUnmark]="canUnmark"
          (markChange)="onMarkChange($event)"
        />

        <div class="feedback" aria-live="polite">
          @if (feedback(); as message) {
            <generic-callout [tone]="feedbackIsError() ? 'danger' : 'success'">
              <p>{{ message }}</p>
            </generic-callout>
          }
        </div>

        @if (canWrite()) {
          <footer class="actions">
            <generic-button variant="secondary" [disabled]="isSaving()" (click)="discard()">
              {{ 'courses.attendance.manual.discard' | t }}
            </generic-button>
            <generic-button
              variant="primary"
              [disabled]="isSaving() || pendingChanges().length === 0"
              (click)="save()"
            >
              {{
                (isSaving() ? 'courses.attendance.manual.saving' : 'courses.attendance.manual.save')
                  | t
              }}
            </generic-button>
          </footer>
        }
      </div>
    }
  `,
  styles: `
    .manual {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    h2 {
      margin: 0;
      font-size: var(--fs-h3);
      color: var(--text-primary);
      overflow-wrap: anywhere;
    }

    .counters,
    .hint {
      margin: 0;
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

    .legend li {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }

    .count {
      color: var(--text-secondary);
    }

    /* Sits right above the table, on its right edge. */
    .mode {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: flex-end;
      gap: 0.75rem;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.5rem;
    }
  `,
})
export class AttendanceManualPageComponent {
  protected readonly store = inject(AttendanceSettingsStore);
  private readonly service = inject(AttendanceService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  /** Class to mark, bound from the `classId` query parameter. */
  readonly classId = input<string | undefined>(undefined);
  readonly cohortId = input<string>();

  protected readonly detail = this.service.classDetail(() => this.classId());
  protected readonly canWrite = this.facade.canWrite;

  /** Marks the professor has set; it starts as a copy of what the backend has. */
  protected readonly draft = linkedSignal<Record<string, string | null>>(() =>
    savedMarks(this.detail.value()),
  );

  protected readonly isSaving = signal(false);
  protected readonly feedback = signal('');
  protected readonly feedbackIsError = signal(false);

  // The mode and the key follow the saved settings, but change at once when the professor picks
  // another one, so the buttons and the table never disagree while the change is being saved.
  protected readonly entryMode = linkedSignal<AttendanceEntryMode>(
    () => this.store.settings()?.entryMode ?? 'KEYS',
  );
  protected readonly nextStudentKey = linkedSignal(
    () => this.store.settings()?.nextStudentKey ?? DEFAULT_NEXT_STUDENT_KEY,
  );

  protected readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    // `t()` does not track the language by itself, so read it to rebuild the labels on a change.
    this.i18n.lang();
    return [
      { value: 'KEYS', label: this.i18n.t('courses.attendance.manual.modeKeys') },
      { value: 'CHECKS', label: this.i18n.t('courses.attendance.manual.modeChecks') },
    ];
  });

  protected readonly startLink = computed(() => [
    '/courses',
    this.cohortId() ?? this.facade.cohort()?.id ?? '',
    'attendance',
  ]);

  protected readonly markedCount = computed(
    () => Object.values(this.draft()).filter(statusId => statusId !== null).length,
  );

  protected readonly classTitle = computed(() => {
    const current = this.detail.value();
    if (!current) return '';
    return current.label ? `${current.classDate} · ${current.label}` : current.classDate;
  });

  protected readonly isPastClass = computed(() => {
    const current = this.detail.value();
    return current !== undefined && current.classDate < todayIso();
  });

  /** Marks that differ from what is saved and can be sent: a cleared mark cannot be sent. */
  protected readonly pendingChanges = computed<AttendanceRecordInput[]>(() => {
    const saved = savedMarks(this.detail.value());
    return Object.entries(this.draft()).flatMap(([studentId, statusId]) =>
      statusId !== null && statusId !== saved[studentId] ? [{ studentId, statusId }] : [],
    );
  });

  /** A saved mark cannot be removed (there is no way to delete it), only an unsaved one. */
  protected readonly canUnmark = (studentId: string): boolean =>
    !savedMarks(this.detail.value())[studentId];

  protected countOf(statusId: string): number {
    return Object.values(this.draft()).filter(id => id === statusId).length;
  }

  protected onMarkChange(change: AttendanceMarkChange): void {
    this.feedback.set('');
    this.draft.update(marks => ({ ...marks, [change.studentId]: change.statusId }));
  }

  /** Persists the entry mode in the cohort settings, so every professor of it sees the same. */
  protected changeMode(mode: string): void {
    if ((mode !== 'KEYS' && mode !== 'CHECKS') || mode === this.entryMode()) return;
    this.entryMode.set(mode);
    this.persist({ entryMode: mode });
  }

  /** Drops the unsaved marks and goes back to the start of the attendance module. */
  protected discard(): void {
    this.draft.set(savedMarks(this.detail.value()));
    void this.router.navigate(this.startLink());
  }

  protected save(): void {
    const classId = this.classId();
    const records = this.pendingChanges();
    if (!classId || records.length === 0 || this.isSaving()) return;

    this.isSaving.set(true);
    this.service.saveRecords(classId, records).subscribe({
      next: saved => {
        this.detail.set(saved);
        this.isSaving.set(false);
        this.feedbackIsError.set(false);
        this.feedback.set(this.i18n.t('courses.attendance.manual.saved'));
      },
      error: (error: unknown) => {
        this.isSaving.set(false);
        this.showError(error);
      },
    });
  }

  private persist(patch: Partial<UpdateAttendanceSettingsRequest>): void {
    const settings = this.store.settings();
    if (!settings || !this.canWrite()) return;
    const { statuses: _statuses, ...rest } = settings;
    this.store.saveSettings({ ...rest, ...patch }).subscribe({
      error: (error: unknown) => {
        // Put the screen back on what is saved.
        this.entryMode.set(settings.entryMode);
        this.nextStudentKey.set(settings.nextStudentKey);
        this.showError(error);
      },
    });
  }

  private showError(error: unknown): void {
    this.feedbackIsError.set(true);
    this.feedback.set(attendanceErrorMessage(error, this.i18n));
  }
}
