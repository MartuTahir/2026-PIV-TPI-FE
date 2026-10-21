import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../core/a11y/pagination-announcer.directive';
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

/** Classes per page of the table. */
const PAGE_SIZE = 10;

/** Attendance of the signed-in student: one row per class with its date, type and mark, read only. */
@Component({
  selector: 'app-attendance-student-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    AnnouncePaginationDirective,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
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

          <generic-table
            [columns]="columns()"
            [rows]="pageRows()"
            [caption]="'courses.attendance.mine.title' | t"
            [searchable]="false"
            [pageSize]="pageSize"
          >
            <ng-template genericTableCell="status" let-row>
              @if (classOf(row.id); as item) {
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
              }
            </ng-template>
          </generic-table>

          <div class="pagination">
            <generic-pagination
              appAnnouncePagination
              [(page)]="page"
              [pageSize]="pageSize"
              [pageSizeOptions]="[]"
              [total]="rows().length"
              [noun]="'courses.attendance.mine.noun' | t"
              [showingLabel]="'common.pagination.showing' | t"
              [ofLabel]="'common.pagination.of' | t"
              [pageSizeLabel]="'common.pagination.pageSize' | t"
              [navLabel]="'common.pagination.nav' | t"
              [previousLabel]="'common.pagination.previous' | t"
              [nextLabel]="'common.pagination.next' | t"
              [pageLabel]="'common.pagination.page' | t"
            />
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

    .pagination,
    .pagination > generic-pagination {
      display: block;
      width: 100%;
      min-width: 0;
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

  protected readonly pageSize = PAGE_SIZE;

  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'date', header: this.i18n.t('courses.attendance.mine.columns.date') },
    { key: 'method', header: this.i18n.t('courses.attendance.mine.columns.method') },
    {
      key: 'status',
      header: this.i18n.t('courses.attendance.mine.columns.status'),
      align: 'center',
    },
  ]);

  private readonly classById = computed(
    () => new Map<string, AttendanceClass>(this.classes().map(item => [item.id, item])),
  );

  /** One row per class, the newest first. */
  protected readonly rows = computed(() =>
    [...this.classes()]
      .sort((a, b) => b.classDate.localeCompare(a.classDate))
      .map(item => ({
        id: item.id,
        date: this.classHeader(item),
        method: this.i18n.t(`courses.attendance.mine.method.${item.method}`),
        status: this.history.value()?.statusByClass[item.id] ?? '',
      })),
  );

  /** A new history goes back to the first page. */
  protected readonly page = linkedSignal({ source: this.rows, computation: () => 0 });

  protected readonly pageRows = computed(() => {
    const start = this.page() * this.pageSize;
    return this.rows().slice(start, start + this.pageSize);
  });

  protected classOf(id: unknown): AttendanceClass | undefined {
    return typeof id === 'string' ? this.classById().get(id) : undefined;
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
    // A QR class without a label of the professor is labelled "QR", which the type column already says.
    const label = item.method === 'QR' && item.label === 'QR' ? '' : item.label;
    return label ? `${date} · ${label}` : date;
  }

  private formatNumber(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 2 }).format(value);
  }
}
