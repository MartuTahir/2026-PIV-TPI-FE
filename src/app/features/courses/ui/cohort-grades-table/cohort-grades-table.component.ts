import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericIcon,
  GenericIconName,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  CourseGradeStatus,
  GradeCellState,
  GradebookColumn,
  GradebookRow,
} from '../../data-access/cohort-grades.models';
import { formatGradeScore } from '../../data-access/cohort-grades.view';

/** Table rows hold primitives only, so pagination is done by the page, never by the table. */
const SINGLE_PAGE = 10_000;

const CELL_TONE: Record<GradeCellState, Tone> = {
  notStarted: 'neutral',
  inProgress: 'primary',
  pendingCorrection: 'gold',
  passed: 'success',
  failed: 'danger',
};

/** The icon repeats the state with a shape, so it never depends on color alone. */
const CELL_ICON: Partial<Record<GradeCellState, GenericIconName>> = {
  pendingCorrection: 'clock',
  passed: 'check',
  failed: 'close',
};

const STATUS_TONE: Record<CourseGradeStatus, Tone> = {
  APPROVED: 'success',
  FAILED: 'danger',
  IN_PROGRESS: 'primary',
  NOT_STARTED: 'neutral',
};

/** Key of the flat table row that holds the cell of the column at `index`. */
const cellKey = (index: number): string => 'c' + index;

/**
 * Students x challenges grade grid. Each cell shows the counted score (or a short state) with a
 * tone and an icon, plus a full spoken label; the status column spells the course outcome.
 */
@Component({
  selector: 'app-cohort-grades-table',
  standalone: true,
  imports: [GenericBadge, GenericButtonStyle, GenericIcon, GenericTable, GenericTableCell, TPipe],
  templateUrl: './cohort-grades-table.component.html',
  styleUrl: './cohort-grades-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortGradesTableComponent {
  private readonly i18n = inject(I18nPort);

  /** Challenge columns, in roadmap order. */
  readonly columns = input.required<GradebookColumn[]>();
  /** Rows of the current page. */
  readonly rows = input.required<GradebookRow[]>();

  /** A student was picked to see how their grade is made; emits the user id. */
  readonly studentSelected = output<string>();

  protected readonly singlePage = SINGLE_PAGE;
  protected readonly cellKey = cellKey;

  protected readonly tableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const mandatory = this.i18n.t('courses.grades.table.mandatory');
    return [
      { key: 'student', header: this.i18n.t('courses.grades.table.student'), sortable: true },
      ...this.columns().map((column, index) => ({
        key: cellKey(index),
        header: column.mandatory ? `${column.title} (${mandatory})` : column.title,
        align: 'center' as const,
      })),
      {
        key: 'final',
        header: this.i18n.t('courses.grades.table.final'),
        sortable: true,
        align: 'center',
      },
      { key: 'status', header: this.i18n.t('courses.grades.table.status') },
    ];
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() => {
    const locale = this.i18n.locale();
    return this.rows().map(row => {
      const flat: GenericTableRow = {
        id: row.student.userId,
        student: row.student.fullName,
        studentNumber: row.student.studentNumber,
        final: row.finalScore,
        finalLabel: formatGradeScore(row.finalScore, locale),
        status: row.status,
      };
      row.cells.forEach((cell, index) => {
        flat[cellKey(index)] = formatGradeScore(cell.score, locale);
        flat[cellKey(index) + 'State'] = cell.state;
      });
      return flat;
    });
  });

  protected selectStudent(row: GenericTableRow): void {
    this.studentSelected.emit(String(row['id']));
  }

  protected cellState(row: GenericTableRow, index: number): GradeCellState {
    return (row[cellKey(index) + 'State'] as GradeCellState | null) ?? 'notStarted';
  }

  protected cellText(row: GenericTableRow, index: number): string {
    const score = row[cellKey(index)];
    return typeof score === 'string'
      ? score
      : this.i18n.t('courses.grades.cellShort.' + this.cellState(row, index));
  }

  protected cellLabel(row: GenericTableRow, index: number): string {
    const challenge = this.columns()[index]?.title ?? '';
    const state = this.i18n.t('courses.grades.cell.' + this.cellState(row, index));
    const score = row[cellKey(index)];
    return typeof score === 'string'
      ? this.i18n.t('courses.grades.table.cellScoreLabel', { challenge, score, state })
      : this.i18n.t('courses.grades.table.cellLabel', { challenge, state });
  }

  protected cellTone(row: GenericTableRow, index: number): Tone {
    return CELL_TONE[this.cellState(row, index)];
  }

  protected cellIcon(row: GenericTableRow, index: number): GenericIconName | null {
    return CELL_ICON[this.cellState(row, index)] ?? null;
  }

  protected statusTone(row: GenericTableRow): Tone {
    return STATUS_TONE[row['status'] as CourseGradeStatus] ?? 'neutral';
  }
}
