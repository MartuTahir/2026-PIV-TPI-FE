import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { attendanceErrorMessage } from '../../../data-access/attendance/attendance-errors';
import { resolveManualKey } from '../../../data-access/attendance/attendance-keyboard';
import { AttendanceSettingsStore } from '../../../data-access/attendance/attendance-settings.store';
import {
  AttendanceClass,
  AttendanceHistory,
  AttendanceHistoryStudent,
  AttendanceStatus,
  DEFAULT_NEXT_STUDENT_KEY,
  attendanceStudentName,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceStatusChipComponent } from '../../../ui/attendance/attendance-status-chip/attendance-status-chip.component';

/** Prefix of the matrix column that holds one class. */
const CLASS_COLUMN_PREFIX = 'class-';

/** Monday of the week of `date`. */
function startOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** Sunday of the week of `date`. */
function endOfWeek(date: Date): Date {
  const sunday = startOfWeek(date);
  sunday.setDate(sunday.getDate() + 6);
  return sunday;
}

/** Local `yyyy-mm-dd`, the format of `classDate` and of the native date input. */
function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The cell of the matrix the keys change: one student in one class. */
interface SelectedCell {
  studentId: string;
  classId: string;
}

/**
 * History of a cohort: students by classes, with the absence alerts of its threshold. A mark of
 * the matrix is changed the same way as in the manual list: click the cell and press the letter
 * of the status.
 */
@Component({
  selector: 'app-attendance-history-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(document:click)': 'onDocumentClick($event)',
    '(focusout)': 'onFocusOut($event)',
  },
  template: `
    @if (history.isLoading() && !history.value()) {
      <generic-skeleton variant="card" />
    } @else if (history.error()) {
      <generic-callout tone="danger" [title]="'courses.attendance.history.loadError' | t">
        <generic-button variant="secondary" size="sm" (click)="history.reload()">
          {{ 'courses.common.retry' | t }}
        </generic-button>
      </generic-callout>
    } @else if (history.value(); as data) {
      <div class="history">
        <div class="stats">
          <generic-stat
            [label]="'courses.attendance.history.stats.classes' | t"
            [value]="data.summary.classesGiven"
          />
          <generic-stat
            [label]="'courses.attendance.history.stats.average' | t"
            [value]="averageText()"
          />
          <div class="flagged-card">
            <generic-stat
              [label]="'courses.attendance.history.stats.flagged' | t"
              [value]="data.summary.flaggedCount"
              [tone]="data.summary.flaggedCount > 0 ? 'danger' : 'success'"
            />
            <generic-button
              class="flagged-toggle"
              variant="secondary"
              size="sm"
              [ariaExpanded]="showFlagged()"
              ariaControls="alerts-section"
              (click)="showFlagged.set(!showFlagged())"
            >
              {{
                (showFlagged()
                  ? 'courses.attendance.history.alerts.hide'
                  : 'courses.attendance.history.alerts.show'
                ) | t
              }}
            </generic-button>
          </div>
        </div>

        <p class="rule">{{ ruleText() }}</p>

        @if (showFlagged()) {
          <section id="alerts-section" class="block" aria-labelledby="alerts-title">
            <h2 id="alerts-title">{{ 'courses.attendance.history.alerts.title' | t }}</h2>
            @if (flaggedRows().length === 0) {
              <generic-empty-state
                [title]="'courses.attendance.history.alerts.emptyTitle' | t"
                [description]="'courses.attendance.history.alerts.emptyBody' | t"
              />
            } @else {
              <div class="alerts">
                <generic-table
                  [columns]="alertColumns()"
                  [rows]="flaggedRows()"
                  [searchable]="false"
                  [pageSize]="flaggedRows().length"
                />
              </div>
            }
          </section>
        }

        <section class="block" aria-labelledby="matrix-title">
          <h2 id="matrix-title">{{ 'courses.attendance.history.matrix.title' | t }}</h2>

          @if (data.classes.length === 0 || data.students.length === 0) {
            <generic-empty-state
              [title]="'courses.attendance.history.matrix.emptyTitle' | t"
              [description]="'courses.attendance.history.matrix.emptyBody' | t"
            />
          } @else {
            <p class="hint">
              {{
                (canWrite()
                  ? 'courses.attendance.history.matrix.hint'
                  : 'courses.attendance.history.matrix.hintReadOnly'
                ) | t
              }}
            </p>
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
              <li class="unmarked">{{ 'courses.attendance.manual.unmarked' | t }}: –</li>
            </ul>

            <div class="filter">
              <generic-input
                type="date"
                [label]="'courses.attendance.history.matrix.filter.from' | t"
                [value]="rangeFrom()"
                (valueChange)="rangeFrom.set($event)"
              />
              <generic-input
                type="date"
                [label]="'courses.attendance.history.matrix.filter.to' | t"
                [value]="rangeTo()"
                (valueChange)="rangeTo.set($event)"
              />
              <generic-button variant="secondary" size="md" (click)="resetToCurrentWeek()">
                {{ 'courses.attendance.history.matrix.filter.thisWeek' | t }}
              </generic-button>
            </div>

            <div class="feedback" aria-live="polite">
              @if (feedback(); as message) {
                <generic-callout [tone]="feedbackIsError() ? 'danger' : 'success'">
                  <p>{{ message }}</p>
                </generic-callout>
              }
            </div>

            @if (rangeInvalid()) {
              <generic-callout tone="warning">
                <p>{{ 'courses.attendance.history.matrix.filter.invalidRange' | t }}</p>
              </generic-callout>
            } @else if (visibleClasses().length === 0) {
              <generic-empty-state
                [title]="'courses.attendance.history.matrix.filter.emptyTitle' | t"
                [description]="'courses.attendance.history.matrix.filter.emptyBody' | t"
              />
            } @else {
              <div class="matrix">
                <generic-table
                  [columns]="matrixColumns()"
                  [rows]="matrixRows()"
                  [searchable]="false"
                  [pageSize]="matrixRows().length"
                >
                  @for (item of visibleClasses(); track item.id) {
                    <ng-template [genericTableCell]="columnKey(item.id)" let-row>
                      <button
                        genericButton
                        variant="quiet"
                        type="button"
                        class="cell-btn"
                        [class.selected]="isSelected(row['id'], item.id)"
                        [disabled]="!canWrite()"
                        [attr.aria-pressed]="isSelected(row['id'], item.id)"
                        [attr.aria-label]="cellLabel(row['name'], item, row[columnKey(item.id)])"
                        (click)="selectCell(row['id'], item.id)"
                      >
                        @if (statusById().get(row[columnKey(item.id)] + ''); as status) {
                          <app-attendance-status-chip
                            [letter]="status.letter"
                            [color]="status.color"
                          />
                        } @else {
                          <span class="empty" aria-hidden="true">–</span>
                        }
                      </button>
                    </ng-template>
                  }
                </generic-table>
              </div>
            }
          }
        </section>
      </div>
      <p class="sr-only" role="status" aria-live="polite">{{ announcement() }}</p>
    }
  `,
  styles: `
    .history {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 1rem;
    }

    /* The button lives inside the box of the alerts counter. */
    .flagged-card {
      position: relative;
      min-height: 7rem;
    }

    .flagged-card generic-stat {
      height: 100%;
    }

    .flagged-toggle {
      position: absolute;
      right: 0.75rem;
      bottom: 0.75rem;
    }

    /* A long class label wraps inside its column instead of stretching the table. */
    :host ::ng-deep table.tpi-data th {
      max-width: 9rem;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .filter {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: 0.75rem;
    }

    /* Lines the button up with the date boxes, below their labels. */
    .filter generic-button {
      margin-top: 1.65rem;
    }

    /*
     * TODO(ui-kit#165): drop these ::ng-deep rules once GenericTable supports a scrollable body,
     * sticky header and sticky columns natively.
     * The matrix scrolls inside its box, with the header row and the first and last columns left in place.
     */
    :host ::ng-deep .matrix .tpi-table-wrap {
      max-height: 95vh;
      overflow: auto;
    }

    :host ::ng-deep .matrix table.tpi-data thead th,
    :host ::ng-deep .alerts table.tpi-data thead th {
      position: sticky;
      top: 0;
      z-index: 2;
    }

    /* TODO(ui-kit#165): the alerts table has the same height as the matrix and scrolls inside its box. */
    :host ::ng-deep .alerts .tpi-table-wrap {
      max-height: 60vh;
      overflow: auto;
    }

    :host ::ng-deep .matrix table.tpi-data th:first-child,
    :host ::ng-deep .matrix table.tpi-data td:first-child {
      position: sticky;
      left: 0;
      background: var(--bg-surface);
    }

    :host ::ng-deep .matrix table.tpi-data th:last-child,
    :host ::ng-deep .matrix table.tpi-data td:last-child {
      position: sticky;
      right: 0;
      background: var(--bg-surface);
    }

    :host ::ng-deep .matrix table.tpi-data th:first-child,
    :host ::ng-deep .matrix table.tpi-data td:first-child {
      min-width: 14rem;
    }

    :host ::ng-deep .matrix table.tpi-data th:last-child,
    :host ::ng-deep .matrix table.tpi-data td:last-child {
      min-width: 7rem;
    }

    :host ::ng-deep .matrix table.tpi-data td:first-child,
    :host ::ng-deep .matrix table.tpi-data td:last-child {
      z-index: 1;
    }

    :host ::ng-deep .matrix table.tpi-data thead th:first-child,
    :host ::ng-deep .matrix table.tpi-data thead th:last-child {
      z-index: 3;
      background: var(--bg-surface-alt);
    }

    .block {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    h2 {
      margin: 0;
      font-size: var(--fs-h3);
      color: var(--text-primary);
    }

    .rule,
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

    .unmarked,
    .empty {
      color: var(--text-secondary);
    }

    .cell-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 2.5rem;
      min-height: 2.25rem;
      padding: 0.25rem 0.5rem;
      border: 2px solid transparent;
      border-radius: var(--radius-control);
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .cell-btn:hover:not(:disabled) {
      border-color: var(--border-subtle);
    }

    .cell-btn:disabled {
      cursor: default;
    }

    /* The mark the keys will change. */
    .cell-btn.selected {
      border-color: var(--accent-primary);
      background: var(--bg-surface-alt);
      box-shadow: 0 0 0 3px var(--focus-glow, transparent);
    }

    .cell-btn:focus-visible {
      outline: 2px solid var(--accent-primary);
      outline-offset: 2px;
    }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }
  `,
})
export class AttendanceHistoryPageComponent {
  protected readonly store = inject(AttendanceSettingsStore);
  private readonly service = inject(AttendanceService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly cohortId = input<string>();

  private readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);
  protected readonly history = this.service.history(() => this.activeCohortId());
  protected readonly canWrite = this.facade.canWrite;

  /** The alert list stays closed until the professor asks for it. */
  protected readonly showFlagged = signal(false);
  protected readonly feedback = signal('');
  protected readonly feedbackIsError = signal(false);
  protected readonly announcement = signal('');

  /** Date range of the matrix, a week by default so the table does not scroll sideways. */
  protected readonly rangeFrom = signal(toIsoDate(startOfWeek(new Date())));
  protected readonly rangeTo = signal(toIsoDate(endOfWeek(new Date())));

  protected readonly rangeInvalid = computed(
    () => !!this.rangeFrom() && !!this.rangeTo() && this.rangeFrom() > this.rangeTo(),
  );

  protected readonly visibleClasses = computed(() => {
    if (this.rangeInvalid()) return [];
    const from = this.rangeFrom();
    const to = this.rangeTo();
    return (this.history.value()?.classes ?? []).filter(
      item => (!from || item.classDate >= from) && (!to || item.classDate <= to),
    );
  });

  /** Cell the keys change, and whether the keyboard belongs to the matrix. */
  private readonly selected = signal<SelectedCell | undefined>(undefined);
  private readonly armed = signal(false);

  /** Saves sent and not answered yet: the history is read again only when none is left. */
  private pendingSaves = 0;

  /**
   * Marks the professor just set, shown until the history is read again. A read that lands while
   * other saves are pending keeps the marks the server does not reflect yet.
   */
  private readonly overrides = linkedSignal<AttendanceHistory | undefined, Record<string, string>>({
    source: () => this.history.value(),
    computation: (value, previous) => {
      if (!previous || this.pendingSaves === 0) return {};
      const kept: Record<string, string> = {};
      for (const [key, statusId] of Object.entries(previous.value)) {
        const [classId, studentId] = key.split('|');
        const saved = value?.students.find(s => s.studentId === studentId)?.statusByClass[classId];
        if (saved !== statusId) kept[key] = statusId;
      }
      return kept;
    },
  });

  protected readonly statusById = computed(
    () => new Map<string, AttendanceStatus>(this.store.statuses().map(s => [s.id, s])),
  );

  protected readonly averageText = computed(() => {
    const average = this.history.value()?.summary.averageAttendancePercent;
    return average === null || average === undefined ? '–' : `${average}%`;
  });

  protected readonly ruleText = computed(() => {
    const settings = this.store.settings();
    if (!settings) return '';
    return settings.absenceThresholdType === 'COUNT'
      ? this.i18n.t('courses.attendance.rule.count', { count: settings.absenceThresholdCount })
      : this.i18n.t('courses.attendance.rule.percent', {
          percent: settings.absenceThresholdPercent,
        });
  });

  protected readonly alertColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courses.attendance.history.columns.student') },
    { key: 'absences', header: this.i18n.t('courses.attendance.history.columns.absences') },
    { key: 'percent', header: this.i18n.t('courses.attendance.history.columns.attendance') },
  ]);

  protected readonly flaggedRows = computed(() =>
    (this.history.value()?.students ?? [])
      .filter(student => student.flagged)
      .map(student => ({
        id: student.studentId,
        name: this.nameOf(student),
        absences: this.formatNumber(student.absences),
        percent: this.percentOf(student),
      })),
  );

  protected readonly matrixColumns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courses.attendance.history.columns.student') },
    ...this.visibleClasses().map(item => ({
      key: this.columnKey(item.id),
      header: this.classHeader(item),
      align: 'center' as const,
    })),
    {
      key: 'absences',
      header: this.i18n.t('courses.attendance.history.columns.absences'),
      align: 'center' as const,
    },
  ]);

  protected readonly matrixRows = computed(() =>
    (this.history.value()?.students ?? []).map(student => {
      const row: Record<string, string | number | boolean | null> = {
        id: student.studentId,
        name: this.nameOf(student),
        absences: this.formatNumber(student.absences),
      };
      for (const item of this.visibleClasses()) {
        row[this.columnKey(item.id)] =
          this.overrides()[this.cellKey(student.studentId, item.id)] ??
          student.statusByClass[item.id] ??
          '';
      }
      return row;
    }),
  );

  protected resetToCurrentWeek(): void {
    this.rangeFrom.set(toIsoDate(startOfWeek(new Date())));
    this.rangeTo.set(toIsoDate(endOfWeek(new Date())));
  }

  protected columnKey(classId: string): string {
    return `${CLASS_COLUMN_PREFIX}${classId}`;
  }

  protected isSelected(studentId: unknown, classId: string): boolean {
    const cell = this.selected();
    return this.armed() && cell?.studentId === studentId && cell?.classId === classId;
  }

  protected cellLabel(studentName: unknown, item: AttendanceClass, statusId: unknown): string {
    const status = this.statusById().get(String(statusId));
    return this.i18n.t('courses.attendance.history.matrix.cellAria', {
      student: String(studentName),
      date: this.classHeader(item),
      status: status?.name ?? this.i18n.t('courses.attendance.manual.unmarked'),
    });
  }

  protected selectCell(studentId: unknown, classId: string): void {
    if (!this.canWrite()) return;
    this.feedback.set('');
    this.armed.set(true);
    this.selected.set({ studentId: String(studentId), classId });
    this.afterSelectionChange();
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node | null)) this.armed.set(false);
  }

  /** Tabbing away from the page content hands the keyboard back to the next control. */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.armed.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const cell = this.selected();
    if (!cell || !this.armed() || !this.canWrite() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      this.armed.set(false);
      return;
    }
    if (this.keepsOwnKeys(event)) return;

    const settings = this.store.settings();
    const nextKey = settings?.nextStudentKey ?? DEFAULT_NEXT_STUDENT_KEY;
    const horizontal = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (horizontal !== 0 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      this.moveClass(cell, horizontal);
      return;
    }

    const action = resolveManualKey(event, this.store.activeStatuses(), nextKey);
    if (action.type === 'ignore' || action.type === 'clear') return;
    event.preventDefault();
    if (action.type === 'mark') this.mark(cell, action.statusId);
    else this.moveStudent(cell, action.type === 'next' ? 1 : -1);
  }

  private mark(cell: SelectedCell, statusId: string): void {
    const key = this.cellKey(cell.studentId, cell.classId);
    const current = this.overrides()[key] ?? this.savedStatus(cell);
    if (current !== statusId) {
      this.overrides.update(all => ({ ...all, [key]: statusId }));
      const student = this.history.value()?.students.find(s => s.studentId === cell.studentId);
      this.announcement.set(
        `${student ? this.nameOf(student) : ''}: ${this.statusById().get(statusId)?.name ?? ''}`,
      );
      this.save(cell, statusId);
    }
    this.moveStudent(cell, 1);
  }

  private save(cell: SelectedCell, statusId: string): void {
    const key = this.cellKey(cell.studentId, cell.classId);
    this.pendingSaves++;
    this.service.saveRecords(cell.classId, [{ studentId: cell.studentId, statusId }]).subscribe({
      next: () => {
        this.pendingSaves--;
        this.feedbackIsError.set(false);
        this.feedback.set(this.i18n.t('courses.attendance.history.matrix.saved'));
        if (this.pendingSaves === 0) this.history.reload();
      },
      error: (error: unknown) => {
        this.pendingSaves--;
        this.overrides.update(all => {
          const { [key]: _undone, ...rest } = all;
          return rest;
        });
        this.feedbackIsError.set(true);
        this.feedback.set(attendanceErrorMessage(error, this.i18n));
      },
    });
  }

  private moveStudent(cell: SelectedCell, step: 1 | -1): void {
    const students = this.history.value()?.students ?? [];
    const index = students.findIndex(student => student.studentId === cell.studentId);
    const target = students[index + step];
    if (!target) return;
    this.selected.set({ studentId: target.studentId, classId: cell.classId });
    this.afterSelectionChange();
  }

  private moveClass(cell: SelectedCell, step: 1 | -1): void {
    const classes = this.visibleClasses();
    const index = classes.findIndex(item => item.id === cell.classId);
    const target = classes[index + step];
    if (!target) return;
    this.selected.set({ studentId: cell.studentId, classId: target.id });
    this.afterSelectionChange();
  }

  /** Keeps the selected cell in view and, if a cell had the focus, moves the focus along. */
  private afterSelectionChange(): void {
    afterNextRender(
      () => {
        const root = this.host.nativeElement;
        const selected = root.querySelector<HTMLElement>('.cell-btn.selected');
        if (!selected) return;
        const active = root.ownerDocument.activeElement;
        if (active?.classList.contains('cell-btn') && active !== selected) {
          selected.focus({ preventScroll: true });
        }
        selected.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      },
      { injector: this.injector },
    );
  }

  private keepsOwnKeys(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
      return true;
    }
    const activates = event.key === 'Enter' || event.key === ' ';
    return activates && target.tagName === 'BUTTON' && !target.classList.contains('cell-btn');
  }

  private savedStatus(cell: SelectedCell): string | undefined {
    return this.history.value()?.students.find(student => student.studentId === cell.studentId)
      ?.statusByClass[cell.classId];
  }

  private cellKey(studentId: string, classId: string): string {
    return `${classId}|${studentId}`;
  }

  private classHeader(item: AttendanceClass): string {
    const [year, month, day] = item.classDate.split('-').map(Number);
    const date = new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(year, month - 1, day));
    return item.label ? `${date} · ${item.label}` : date;
  }

  private nameOf(student: AttendanceHistoryStudent): string {
    return attendanceStudentName(student) || this.i18n.t('courses.attendance.manual.noName');
  }

  private percentOf(student: AttendanceHistoryStudent): string {
    return student.attendancePercent === null || student.attendancePercent === undefined
      ? '–'
      : `${student.attendancePercent}%`;
  }

  private formatNumber(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 2 }).format(value);
  }
}
