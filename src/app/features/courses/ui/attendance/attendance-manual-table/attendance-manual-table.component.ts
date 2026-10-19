import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericCheckbox,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { resolveManualKey } from '../../../data-access/attendance/attendance-keyboard';
import {
  AttendanceAlert,
  AttendanceAlertLevel,
  AttendanceEntryMode,
  AttendanceRosterStudent,
  AttendanceStatus,
  attendanceStudentName,
} from '../../../data-access/attendance/attendance.models';
import { AttendanceStatusChipComponent } from '../attendance-status-chip/attendance-status-chip.component';

/** A mark changed in the draft: `statusId` is null when the student goes back to unmarked. */
export interface AttendanceMarkChange {
  studentId: string;
  statusId: string | null;
}

/** Prefix of the table column that holds the checkbox of one status. */
const CHECK_COLUMN_PREFIX = 'check-';

/**
 * Roster of one class where the professor marks each student, with the keyboard (`KEYS`) or with
 * one checkbox per status (`CHECKS`). It only keeps the selected row; the marks themselves are a
 * draft that the page owns.
 *
 * In keyboard mode the professor clicks the status of a student, which is framed to show it was
 * selected, and from there the keys change it and move down the list. The keys only work while
 * the list is armed (the professor clicked inside it); a click anywhere else, or Escape, releases
 * the keyboard so letters typed elsewhere in the page are never taken.
 */
@Component({
  selector: 'app-attendance-manual-table',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButtonStyle,
    GenericCheckbox,
    GenericTable,
    GenericTableCell,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onKeydown($event)',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <div
      class="focus-zone"
      [class.keys]="isKeysMode()"
      [attr.tabindex]="isKeysMode() && !readOnly() ? 0 : null"
      [attr.role]="isKeysMode() ? 'group' : null"
      [attr.aria-label]="isKeysMode() ? ('courses.attendance.manual.tableAria' | t) : null"
      (focusin)="armed.set(true)"
      (focusout)="onFocusOut($event)"
    >
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="pageSize()"
        [emptyMessage]="'courses.attendance.manual.empty' | t"
        (rowClick)="onRowClick($event)"
      >
        <ng-template genericTableCell="name" let-row>
          <span class="student">
            <span class="num">{{ row['index'] }}</span>
            <span
              class="cell name"
              [class.selected]="isSelected(row['id'])"
              [attr.aria-current]="isSelected(row['id']) ? 'true' : null"
            >
              {{ row['name'] }}
            </span>
          </span>
        </ng-template>
        <ng-template genericTableCell="status" let-row>
          <button
            genericButton
            variant="quiet"
            type="button"
            class="status-btn"
            [class.selected]="isSelected(row['id'])"
            [disabled]="readOnly()"
            [attr.aria-pressed]="isSelected(row['id'])"
            [attr.aria-label]="statusLabel(row)"
            (click)="selectStudent(row['id'])"
          >
            @if (statusOf(row['id']); as status) {
              <app-attendance-status-chip
                [letter]="status.letter"
                [color]="status.color"
                [name]="showStatusName() ? status.name : ''"
              />
            } @else {
              <span class="unmarked">{{ 'courses.attendance.manual.unmarked' | t }}</span>
            }
          </button>
        </ng-template>
        <ng-template genericTableCell="alerts" let-row>
          <span class="alerts">
            @for (alert of alertsOf(row['id']); track alert.id) {
              <generic-badge [tone]="levelTone(alert.level)" size="sm">
                {{ 'courses.attendance.qr.alerts.levels.' + alert.level | t }} ·
                {{ 'courses.attendance.qr.alerts.types.' + alert.type | t }}
              </generic-badge>
            } @empty {
              <span class="unmarked">–</span>
            }
          </span>
        </ng-template>
        @for (status of statuses(); track status.id) {
          <ng-template [genericTableCell]="checkColumnKey(status.id)" let-row>
            <span class="cell" role="group" [attr.aria-label]="row['name']">
              <generic-checkbox
                [label]="status.name"
                [disabled]="
                  readOnly() || (marks()[row['id']] === status.id && !canUnmark()(row['id']))
                "
                [checked]="marks()[row['id']] === status.id"
                (checkedChange)="onCheck(row['id'], status.id, $event)"
              />
            </span>
          </ng-template>
        }
      </generic-table>
    </div>
    <p class="sr-only" aria-live="polite" role="status">{{ announcement() }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    .focus-zone {
      border-radius: var(--radius-card);
    }

    .focus-zone.keys:focus-visible {
      outline: 2px solid var(--accent-primary);
      outline-offset: 2px;
    }

    /*
     * TODO(ui-kit#165): drop these ::ng-deep rules once GenericTable supports a scrollable body,
     * sticky header and sticky columns natively.
     * The table scrolls inside its box, with the header row and the student column left in place.
     */
    :host ::ng-deep .tpi-table-wrap {
      max-height: 85vh;
      overflow: auto;
    }

    :host ::ng-deep table.tpi-data thead th {
      position: sticky;
      top: 0;
      z-index: 2;
    }

    :host ::ng-deep table.tpi-data th:first-child,
    :host ::ng-deep table.tpi-data td:first-child {
      position: sticky;
      left: 0;
      background: var(--bg-surface);
    }

    :host ::ng-deep table.tpi-data td:first-child {
      z-index: 1;
    }

    /* A checkbox cell shows only the box; its label stays for screen readers. */
    :host ::ng-deep .tpi-check-text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    :host ::ng-deep table.tpi-data thead th:first-child {
      z-index: 3;
      background: var(--bg-surface-alt);
    }

    .cell {
      display: inline-flex;
      align-items: center;
      min-height: 2rem;
      padding-inline: 0.5rem;
      border-radius: var(--radius-control);
    }

    .cell.selected {
      background: var(--bg-surface-alt);
      box-shadow: inset 0 0 0 2px var(--accent-primary);
      font-weight: 600;
    }

    .student {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }

    .num {
      min-width: 1.5rem;
      color: var(--text-muted);
      text-align: end;
    }

    .name {
      min-width: 12rem;
    }

    .status-btn {
      display: inline-flex;
      align-items: center;
      min-height: 2.25rem;
      padding: 0.25rem 0.5rem;
      border: 2px solid transparent;
      border-radius: var(--radius-control);
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .status-btn:hover:not(:disabled) {
      border-color: var(--border-subtle);
    }

    .status-btn:disabled {
      cursor: default;
    }

    /* The status the keys will change: a clear frame and a soft background. */
    .status-btn.selected {
      border-color: var(--accent-primary);
      background: var(--bg-surface-alt);
      box-shadow: 0 0 0 3px var(--focus-glow, transparent);
    }

    .status-btn:focus-visible {
      outline: 2px solid var(--accent-primary);
      outline-offset: 2px;
    }

    .alerts {
      display: inline-flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .unmarked {
      color: var(--text-muted);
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
export class AttendanceManualTableComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Students of the attendance roster. */
  readonly students = input.required<AttendanceRosterStudent[]>();
  /** Statuses offered for new marks (the active ones). */
  readonly statuses = input.required<AttendanceStatus[]>();
  readonly entryMode = input<AttendanceEntryMode>('KEYS');
  /** Key that moves to the next student without marking. */
  readonly nextStudentKey = input<string>('ArrowDown');
  /** Draft marks: status id per student id; a missing or null entry is unmarked. */
  readonly marks = input<Record<string, string | null>>({});
  /** Blocks every change (read-only professors, archived cohorts). */
  readonly readOnly = input<boolean>(false);
  /** Tells whether the mark of a student can go back to unmarked; the others keep their mark. */
  readonly canUnmark = input<(studentId: string) => boolean>(() => true);
  /** Whether the status shows its name next to its letter. */
  readonly showStatusName = input<boolean>(true);
  /** Unresolved alerts per student id; when set, the table gets an alerts column. */
  readonly alertsByStudent = input<Record<string, AttendanceAlert[]> | undefined>(undefined);

  readonly markChange = output<AttendanceMarkChange>();

  protected readonly isKeysMode = computed(() => this.entryMode() === 'KEYS');
  /** Whether the keyboard belongs to the list: set by clicking or focusing inside it. */
  protected readonly armed = signal(false);
  private readonly selectedIndex = signal(0);
  protected readonly announcement = signal('');

  protected readonly pageSize = computed(() => Math.max(this.students().length, 1));

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    const student: GenericTableColumn = {
      key: 'name',
      header: this.i18n.t('courses.attendance.manual.columns.student'),
    };
    const marks: GenericTableColumn[] = this.isKeysMode()
      ? [{ key: 'status', header: this.i18n.t('courses.attendance.manual.columns.status') }]
      : this.statuses().map(status => ({
          key: this.checkColumnKey(status.id),
          header: status.name,
          align: 'center' as const,
        }));
    const alerts: GenericTableColumn[] = this.alertsByStudent()
      ? [{ key: 'alerts', header: this.i18n.t('courses.attendance.manual.columns.alerts') }]
      : [];
    return [student, ...marks, ...alerts];
  });

  protected readonly rows = computed(() =>
    this.students().map((student, position) => ({
      id: student.studentId,
      index: position + 1,
      name: attendanceStudentName(student) || this.i18n.t('courses.attendance.manual.noName'),
    })),
  );

  private readonly statusById = computed(
    () => new Map(this.statuses().map(status => [status.id, status])),
  );

  constructor() {
    // Keep the selection inside the list when the roster shrinks, and in view when it moves.
    effect(() => {
      const last = this.students().length - 1;
      if (this.selectedIndex() > last) this.selectedIndex.set(Math.max(last, 0));
    });
    effect(() => {
      this.selectedIndex();
      afterNextRender(() => this.showSelection(), { injector: this.injector });
    });
  }

  protected checkColumnKey(statusId: string): string {
    return `${CHECK_COLUMN_PREFIX}${statusId}`;
  }

  protected isSelected(studentId: string | number | boolean | null): boolean {
    return (
      this.isKeysMode() &&
      this.armed() &&
      this.students()[this.selectedIndex()]?.studentId === studentId
    );
  }

  protected statusOf(studentId: string | number | boolean | null): AttendanceStatus | undefined {
    const statusId = this.marks()[String(studentId)];
    return statusId ? this.statusById().get(statusId) : undefined;
  }

  protected statusLabel(row: Record<string, string | number | boolean | null>): string {
    const status = this.statusOf(row['id']);
    const state = status?.name ?? this.i18n.t('courses.attendance.manual.unmarked');
    return `${row['name']}: ${state}`;
  }

  protected alertsOf(studentId: string | number | boolean | null): AttendanceAlert[] {
    return this.alertsByStudent()?.[String(studentId)] ?? [];
  }

  protected levelTone(level: AttendanceAlertLevel): 'danger' | 'gold' | 'neutral' {
    return level === 'HIGH' ? 'danger' : level === 'MEDIUM' ? 'gold' : 'neutral';
  }

  protected onRowClick(row: Record<string, string | number | boolean | null>): void {
    this.selectStudent(row['id']);
  }

  /** Makes a student the one the keys change. */
  protected selectStudent(studentId: string | number | boolean | null): void {
    if (!this.isKeysMode()) return;
    const position = this.students().findIndex(student => student.studentId === studentId);
    if (position >= 0) {
      this.armed.set(true);
      this.selectedIndex.set(position);
      this.announceSelected();
    }
  }

  protected onCheck(
    studentId: string | number | boolean | null,
    statusId: string,
    checked: boolean,
  ) {
    if (this.readOnly()) return;
    const id = String(studentId);
    const wasThis = this.marks()[id] === statusId;
    if (checked) {
      this.markChange.emit({ studentId: id, statusId });
    } else if (wasThis) {
      this.markChange.emit({ studentId: id, statusId: null });
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node | null)) this.armed.set(false);
  }

  /** Tabbing away to another control hands the keyboard back to it. */
  protected onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.armed.set(false);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.isKeysMode() || this.readOnly() || this.students().length === 0) return;
    if (!this.armed() || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      this.armed.set(false);
      return;
    }
    // Typing in a field, or pressing a button, keeps its own meaning.
    if (this.keepsOwnKeys(event)) return;

    const action = resolveManualKey(event, this.statuses(), this.nextStudentKey());
    if (action.type === 'ignore') return;
    event.preventDefault();

    switch (action.type) {
      case 'mark':
        this.mark(action.statusId);
        break;
      case 'clear':
        this.clear();
        break;
      case 'next':
        this.move(1);
        break;
      case 'previous':
        this.move(-1);
        break;
    }
  }

  private mark(statusId: string): void {
    const student = this.students()[this.selectedIndex()];
    if (!student) return;
    this.markChange.emit({ studentId: student.studentId, statusId });

    const status = this.statusById().get(statusId);
    const marked = `${this.nameOf(student)}: ${status?.name ?? ''}`;
    if (this.selectedIndex() < this.students().length - 1) {
      this.selectedIndex.update(index => index + 1);
      this.announcement.set(marked);
    } else {
      this.announcement.set(`${marked}. ${this.i18n.t('courses.attendance.manual.endOfList')}`);
    }
  }

  private clear(): void {
    const student = this.students()[this.selectedIndex()];
    if (!student || !this.canUnmark()(student.studentId)) return;
    this.markChange.emit({ studentId: student.studentId, statusId: null });
    this.announcement.set(
      `${this.nameOf(student)}: ${this.i18n.t('courses.attendance.manual.unmarked')}`,
    );
  }

  private move(step: 1 | -1): void {
    const target = this.selectedIndex() + step;
    if (target < 0) return;
    if (target >= this.students().length) {
      this.announcement.set(this.i18n.t('courses.attendance.manual.endOfList'));
      return;
    }
    this.selectedIndex.set(target);
    this.announceSelected();
  }

  private announceSelected(): void {
    const student = this.students()[this.selectedIndex()];
    if (!student) return;
    const status = this.statusById().get(this.marks()[student.studentId] ?? '');
    this.announcement.set(
      `${this.nameOf(student)}: ${status?.name ?? this.i18n.t('courses.attendance.manual.unmarked')}`,
    );
  }

  private nameOf(student: AttendanceRosterStudent): string {
    return attendanceStudentName(student) || this.i18n.t('courses.attendance.manual.noName');
  }

  private keepsOwnKeys(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) {
      return true;
    }
    const activates = event.key === 'Enter' || event.key === ' ';
    return activates && target.tagName === 'BUTTON' && !this.isStatusButton(target);
  }

  private isStatusButton(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && target.classList.contains('status-btn');
  }

  /** Brings the selected status into view and, when a status button had the focus, moves it along. */
  private showSelection(): void {
    const root = this.host.nativeElement;
    const selected = root.querySelector<HTMLElement>('.status-btn.selected');
    const target = selected ?? root.querySelector<HTMLElement>('.cell.name.selected');
    if (!target) return;
    const active = root.ownerDocument.activeElement;
    if (selected && this.isStatusButton(active) && active !== selected) {
      selected.focus({ preventScroll: true });
    }
    target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
