import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';

import {
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
  GenericSubtitle,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { TPipe } from '../../../../../../core/i18n';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../../../core/utils/persisted-view-mode.util';
import {
  buildPageSizeOptions,
  persistPageSize,
  readPersistedPageSize,
} from '../../../../../../core/utils/persisted-page-size.util';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { pollEvery } from '../../../../../../core/utils/poll-every';
import { defaultPeriodStartIsoDate, todayIsoDate } from '../../../../utils/date-range.util';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  REPORT_CONFIG_ERROR_MESSAGES,
  validateReportPeriod,
} from '../../../15-report-builder/data-access/report-config.validation';
import { AcademicCourseRow, filterAndSortCourses } from '../../data-access/academic-summary.models';
import { AcademicSummaryService } from '../../data-access/academic-summary.service';
import { ACADEMIC_SUMMARY_HELP_TOPICS } from '../../help-topics';
import { AcademicCourseCardComponent } from '../../ui/academic-course-card/academic-course-card.component';
import { AcademicCourseDetailDrawerComponent } from '../../ui/academic-course-detail-drawer/academic-course-detail-drawer.component';
import { AcademicCoursesTableComponent } from '../../ui/academic-courses-table/academic-courses-table.component';
import { AcademicKpiSummaryComponent } from '../../ui/academic-kpi-summary/academic-kpi-summary.component';

/** Polling interval for whole-organization academic summary data (30 seconds). */
export const ACADEMIC_SUMMARY_POLL_INTERVAL_MS = 30_000;

export const ACADEMIC_SUMMARY_VIEW_KEY = 'tpi.academicSummary.viewMode';
export const ACADEMIC_SUMMARY_PAGE_SIZE_KEY = 'tpi.academicSummary.pageSize';

@Component({
  selector: 'app-academic-summary-page',
  standalone: true,
  imports: [
    GenericSubtitle,
    GenericTitle,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericInput,
    GenericSearchField,
    GenericViewToggle,
    GenericPagination,
    AcademicKpiSummaryComponent,
    AcademicCourseCardComponent,
    AcademicCoursesTableComponent,
    AcademicCourseDetailDrawerComponent,
    CoursePickerComponent,
    HelpHintComponent,
    TPipe,
  ],
  providers: [AcademicSummaryService],
  templateUrl: './academic-summary-page.component.html',
  styleUrl: './academic-summary-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AcademicSummaryPageComponent implements OnInit {
  protected readonly help = ACADEMIC_SUMMARY_HELP_TOPICS;
  protected readonly service = inject(AcademicSummaryService);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private loadSubscription?: Subscription;
  private stopPollingFn?: () => void;

  readonly selectedCourseId = signal<string>('');
  readonly fromDate = signal(defaultPeriodStartIsoDate());
  readonly toDate = signal(todayIsoDate());
  readonly searchQuery = signal('');
  readonly viewMode = signal<ViewMode>(readPersistedViewMode(ACADEMIC_SUMMARY_VIEW_KEY));

  protected setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    persistViewMode(ACADEMIC_SUMMARY_VIEW_KEY, mode);
  }
  readonly page = signal(0);
  readonly pageSize = signal(readPersistedPageSize(ACADEMIC_SUMMARY_PAGE_SIZE_KEY, 10));
  get pageSizeOptions(): number[] {
    return buildPageSizeOptions([10, 12, 20], this.pageSize());
  }

  protected setPageSize(size: number): void {
    const next = size || 10;
    this.pageSize.set(next);
    this.page.set(0);
    persistPageSize(ACADEMIC_SUMMARY_PAGE_SIZE_KEY, next);
  }
  readonly sortKey = signal<string>('courseName');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  readonly selectedCourse = signal<AcademicCourseRow | null>(null);
  readonly drawerOpen = signal(false);

  readonly approvalRate = computed(() => this.service.overview()?.approvalRate ?? null);
  readonly riskDistribution = computed(() => this.service.overview()?.riskDistribution ?? null);
  readonly generatedAt = computed(() => {
    const raw = this.service.overview()?.generatedAt;
    if (!raw) return null;
    return this.regionalFormat.dateTime(raw);
  });

  readonly periodError = computed(() => {
    // Its metrics and grouping are fixed: the only thing the user can get wrong is the period.
    const errors = validateReportPeriod(this.fromDate(), this.toDate(), todayIsoDate());
    if (errors.length === 0) return null;
    return REPORT_CONFIG_ERROR_MESSAGES[errors[0]];
  });

  readonly filteredCourses = computed(() => {
    let list = this.service.courses();
    const pickedId = this.selectedCourseId();
    if (pickedId) {
      list = list.filter(c => c.courseId === pickedId);
    }
    return filterAndSortCourses(list, this.searchQuery(), this.sortKey(), this.sortDirection());
  });

  readonly paginatedCourses = computed(() => {
    const all = this.filteredCourses();
    const start = this.page() * this.pageSize();
    return all.slice(start, start + this.pageSize());
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.loadSubscription?.unsubscribe();
      this.stopPollingFn?.();
    });
  }

  ngOnInit(): void {
    this.refresh();
    this.setupPolling();
  }

  protected setupPolling(): () => void {
    this.stopPollingFn = pollEvery(
      () => {
        if (!this.periodError()) {
          this.refresh();
        }
      },
      {
        injector: this.injector,
        intervalMs: ACADEMIC_SUMMARY_POLL_INTERVAL_MS,
        isBusy: () => this.service.isLoading(),
      },
    );
    return this.stopPollingFn;
  }

  protected onCourseFilterChange(courseId: string): void {
    this.selectedCourseId.set(courseId);
    this.page.set(0);
  }

  protected onDateChange(): void {
    this.page.set(0);
    if (!this.periodError()) {
      this.refresh();
    }
  }

  protected refresh(): void {
    if (this.periodError()) return;
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.service.load(this.fromDate(), this.toDate()).subscribe();
  }

  protected onSortChange(sort: { key: string; direction: 'asc' | 'desc' }): void {
    this.sortKey.set(sort.key);
    this.sortDirection.set(sort.direction);
  }

  protected openDetail(course: AcademicCourseRow): void {
    this.selectedCourse.set(course);
    this.drawerOpen.set(true);
  }
}
