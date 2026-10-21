import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  AttendanceClass,
  AttendanceStatus,
} from '../../../data-access/attendance/attendance.models';
import { splitAttendanceStatuses } from '../../../data-access/attendance/attendance-marks';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { CohortContextFacade } from '../../../data-access/cohort-context.facade';
import { AttendanceObservationComponent } from '../../../ui/attendance/attendance-observation/attendance-observation.component';
import { AttendanceStatusChipComponent } from '../../../ui/attendance/attendance-status-chip/attendance-status-chip.component';

/** Prefix of the table column that holds one class. */
const CLASS_COLUMN_PREFIX = 'class-';

/**
 * Attendance of the signed-in student: one row with the mark of each class, read only. It looks
 * like the history of the professor, with the first and the last column left in place.
 */
@Component({
  selector: 'app-attendance-student-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTooltip,
    AttendanceObservationComponent,
    AttendanceStatusChipComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let loadingHistory = history.isLoading() && !history.value();
    <p class="tpi-sr-only" role="status">
      {{ loadingHistory ? ('courses.attendance.loading' | t) : '' }}
    </p>
    <section class="attendance" [attr.aria-busy]="history.isLoading()">
      @if (history.isLoading() && !history.value()) {
        <div class="loading">
          <generic-skeleton variant="card" aria-hidden="true" />
        </div>
      } @else if (history.error()) {
        <generic-empty-state
          role="alert"
          [title]="'courses.attendance.mine.loadError' | t"
          [description]="'courses.attendance.mine.loadErrorHint' | t"
        >
          <generic-button action variant="secondary" size="sm" (click)="history.reload()">
            {{ 'courses.common.retry' | t }}
          </generic-button>
        </generic-empty-state>
      } @else if (history.value(); as data) {
        <ng-template #alertMark>
          <div class="alert-mark">
            <generic-tooltip position="left" [text]="'courses.attendance.mine.alert' | t">
              <span
                class="alert-icon"
                tabindex="0"
                role="img"
                [attr.aria-label]="'courses.attendance.mine.alert' | t"
              >
                <generic-icon name="alert" [size]="20" label="" />
              </span>
            </generic-tooltip>
            @if (generalObservation(); as notes) {
              <app-attendance-observation
                [value]="notes"
                [label]="'courses.attendance.mine.alertObservations' | t"
                [compact]="true"
              />
            }
          </div>
        </ng-template>

        <div class="stats">
          <generic-stat
            [label]="'courses.attendance.history.stats.classes' | t"
            [value]="data.classesGiven"
          />
          <div class="stat">
            <generic-stat
              [label]="'courses.attendance.mine.stats.absences' | t"
              [value]="absencesText()"
            />
            @if (data.flagged) {
              <ng-container *ngTemplateOutlet="alertMark" />
            }
          </div>
          <div class="stat">
            <generic-stat
              [label]="'courses.attendance.mine.stats.attendance' | t"
              [value]="percentText()"
            />
            @if (data.flagged) {
              <ng-container *ngTemplateOutlet="alertMark" />
            }
          </div>
        </div>

        @if (data.classes.length === 0) {
          <generic-empty-state
            [title]="'courses.attendance.mine.emptyTitle' | t"
            [description]="'courses.attendance.mine.emptyBody' | t"
          />
        } @else {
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

          <div class="matrix">
            <generic-table
              [columns]="columns()"
              [rows]="rows()"
              [caption]="'courses.attendance.mine.title' | t"
              [searchable]="false"
              [pageSize]="1"
            >
              @for (item of data.classes; track item.id) {
                <ng-template [genericTableCell]="columnKey(item.id)" let-row>
                  <span class="cell">
                    <span class="marks" role="img" [attr.aria-label]="cellLabel(item)">
                      @if (baseOf(item.id); as base) {
                        <app-attendance-status-chip [letter]="base.letter" [color]="base.color" />
                      }
                      @for (tag of tagsOf(item.id); track tag.id) {
                        <app-attendance-status-chip [letter]="tag.letter" [color]="tag.color" />
                      }
                    </span>
                    @if (observationOf(item.id)) {
                      <app-attendance-observation
                        [value]="observationOf(item.id)"
                        [label]="observationLabel(item)"
                        [compact]="true"
                      />
                    }
                  </span>
                </ng-template>
              }
            </generic-table>
          </div>
        }
      }
    </section>
  `,
  styles: `
    .loading {
      display: grid;
    }

    .attendance {
      display: flex;
      flex-direction: column;
      gap: var(--page-gap);
    }

    /* The alert sits in the corner of the number it is about. */
    .stat {
      position: relative;
    }

    /* The alert on top and, under it, the notes of the professors about those absences. */
    .alert-mark {
      position: absolute;
      top: 0.75rem;
      right: 0.75rem;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
    }

    .alert-icon {
      display: inline-flex;
      color: var(--tpi-danger);
    }

    .alert-icon:focus-visible {
      outline: 2px solid var(--accent-primary);
      outline-offset: 2px;
      border-radius: var(--radius-control);
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 1rem;
    }

    /* TODO(ui-kit): GenericTable has no sticky first/last column, so the table is styled from here like the history of the professor. */

    /* A long class label wraps inside its column instead of stretching the table. */
    :host ::ng-deep table.tpi-data th {
      max-width: 11rem;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    :host ::ng-deep .matrix table.tpi-data th:not(:first-child):not(:last-child) {
      min-width: 10rem;
    }

    /* The table scrolls inside its box, with the header row and the first and last columns left in place. */
    :host ::ng-deep .matrix .tpi-table-wrap {
      max-height: 95vh;
      overflow: auto;
    }

    :host ::ng-deep .matrix table.tpi-data thead th {
      position: sticky;
      top: 0;
      z-index: 2;
    }

    :host ::ng-deep .matrix table.tpi-data th:first-child,
    :host ::ng-deep .matrix table.tpi-data td:first-child {
      position: sticky;
      left: 0;
      min-width: 20rem;
      background: var(--tpi-surface);
    }

    :host ::ng-deep .matrix table.tpi-data th:last-child,
    :host ::ng-deep .matrix table.tpi-data td:last-child {
      position: sticky;
      right: 0;
      min-width: 7rem;
      background: var(--tpi-surface);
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

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .marks {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }

    .cell {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      min-width: 2.5rem;
      min-height: 2.25rem;
    }
  `,
})
export class AttendanceStudentPageComponent {
  private readonly service = inject(AttendanceService);
  private readonly facade = inject(CohortContextFacade);
  private readonly i18n = inject(I18nPort);

  readonly cohortId = input<string>();

  private readonly activeCohortId = computed(() => this.cohortId() ?? this.facade.cohort()?.id);
  protected readonly history = this.service.myHistory(() => this.activeCohortId());

  protected readonly classes = computed(() => this.history.value()?.classes ?? []);

  protected readonly statusById = computed(
    () =>
      new Map<string, AttendanceStatus>((this.history.value()?.statuses ?? []).map(s => [s.id, s])),
  );

  private readonly groups = computed(() =>
    splitAttendanceStatuses(this.history.value()?.statuses ?? []),
  );

  /** Present and absent first, then the tags that exist or that were used in some class. */
  protected readonly legend = computed(() => {
    const data = this.history.value();
    const { present, absent } = this.groups();
    const used = new Set(Object.values(data?.tagsByClass ?? {}).flat());
    const tags = (data?.statuses ?? []).filter(
      status => !status.systemDefined && (status.active || used.has(status.id)),
    );
    return [present, absent, ...tags].filter((status): status is AttendanceStatus => !!status);
  });

  /** The general note of the professors about the absences of the student, if they wrote one. */
  protected readonly generalObservation = computed(
    () => this.history.value()?.observation?.trim() ?? '',
  );

  protected readonly percentText = computed(() => {
    const percent = this.history.value()?.attendancePercent;
    return percent === null || percent === undefined ? '–' : `${percent}%`;
  });

  protected readonly absencesText = computed(() =>
    this.formatNumber(this.history.value()?.absences ?? 0),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'name', header: this.i18n.t('courses.attendance.history.columns.student') },
    ...this.classes().map(item => ({
      key: this.columnKey(item.id),
      header: this.classHeader(item),
    })),
    {
      key: 'absences',
      header: this.i18n.t('courses.attendance.history.columns.absences'),
      align: 'center' as const,
    },
  ]);

  protected readonly rows = computed(() => {
    const data = this.history.value();
    if (!data) return [];
    const row: Record<string, string | number | boolean | null> = {
      id: 'me',
      name: this.i18n.t('courses.attendance.mine.me'),
      absences: this.absencesText(),
    };
    for (const item of this.classes()) {
      row[this.columnKey(item.id)] = data.statusByClass[item.id] ?? '';
    }
    return [row];
  });

  protected columnKey(classId: string): string {
    return `${CLASS_COLUMN_PREFIX}${classId}`;
  }

  /** Present or absent: a class without a saved mark counts as absent. */
  protected baseOf(classId: string): AttendanceStatus | undefined {
    const { present, absent } = this.groups();
    const statusId = this.history.value()?.statusByClass[classId];
    return statusId && statusId === present?.id ? present : absent;
  }

  protected tagsOf(classId: string): AttendanceStatus[] {
    return (this.history.value()?.tagsByClass?.[classId] ?? [])
      .map(id => this.statusById().get(id))
      .filter((tag): tag is AttendanceStatus => !!tag);
  }

  protected observationOf(classId: string): string {
    return this.history.value()?.observationByClass?.[classId] ?? '';
  }

  protected observationLabel(item: AttendanceClass): string {
    return this.i18n.t('courses.attendance.mine.observationOf', { date: this.classHeader(item) });
  }

  protected cellLabel(item: AttendanceClass): string {
    const words = [this.baseOf(item.id)?.name ?? '', ...this.tagsOf(item.id).map(tag => tag.name)];
    return this.i18n.t('courses.attendance.mine.cellAria', {
      date: this.classHeader(item),
      status: words.filter(Boolean).join(', '),
    });
  }

  private classHeader(item: AttendanceClass): string {
    const [year, month, day] = item.classDate.split('-').map(Number);
    const date = new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(year, month - 1, day));
    return item.label ? `${date} · ${item.label}` : date;
  }

  private formatNumber(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 2 }).format(value);
  }
}
