import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, tap } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { CourseLookupService } from '../../../data-access/course-lookup.service';
import { ReportRunRequest, ReportRunResponse } from '../../../data-access/reports.models';
import {
  ACADEMIC_SUMMARY_METRICS,
  AcademicCourseRow,
  PLATFORM_OVERVIEW_ENDPOINT,
  PlatformOverview,
  REPORT_RUN_ENDPOINT,
  mapReportRowToAcademicCourse,
} from './academic-summary.models';

const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Service providing platform-level and course-aggregated indicators for the
 * administrative academic summary. Periodically polls data and coordinates
 * course name resolutions.
 */
@Injectable()
export class AcademicSummaryService {
  private readonly httpService = inject(HttpGenericService);
  private readonly courseLookup = inject(CourseLookupService);

  readonly overview = signal<PlatformOverview | null>(null);
  readonly report = signal<ReportRunResponse | null>(null);
  readonly courses = signal<AcademicCourseRow[]>([]);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);

  readonly freshness = computed(() => this.report()?.freshness ?? null);
  readonly unavailableMetrics = computed(() => this.report()?.unavailableMetrics ?? []);
  readonly totalElements = computed(() => this.report()?.totalElements ?? this.courses().length);

  /**
   * Fetches the platform-level KPIs (risk distribution and approval rate).
   */
  fetchOverview(): Observable<PlatformOverview | null> {
    return this.httpService
      .get<PlatformOverview>(PLATFORM_OVERVIEW_ENDPOINT, { context: quiet() })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Runs the report engine grouped by COURSE across all platform courses.
   */
  fetchReport(from: string, to: string): Observable<ReportRunResponse | null> {
    const body: ReportRunRequest = {
      templateId: null,
      config: {
        courseId: null,
        metrics: [...ACADEMIC_SUMMARY_METRICS],
        groupBy: ['COURSE'],
        riskLevels: [],
        from,
        to,
      },
      page: 0,
      size: 100,
    };

    return this.httpService
      .post<ReportRunResponse, ReportRunRequest>(REPORT_RUN_ENDPOINT, body, { context: quiet() })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Refreshes both platform overview and aggregated courses data in parallel.
   */
  load(from: string, to: string): Observable<boolean> {
    if (!this.overview() && !this.report()) {
      this.isLoading.set(true);
    }

    return forkJoin({
      overview: this.fetchOverview(),
      report: this.fetchReport(from, to),
    }).pipe(
      tap(({ overview, report }) => {
        this.isLoading.set(false);
        if (overview) {
          this.overview.set(overview);
        }
        if (report) {
          this.report.set(report);
          const rawRows = report.rows ?? [];
          const courseIds = rawRows
            .map(row => row.dimensions.COURSE)
            .filter((id): id is string => Boolean(id));

          if (courseIds.length > 0) {
            this.courseLookup.request(courseIds);
          }

          const mapped = rawRows.map(row => {
            const courseId = row.dimensions.COURSE ?? '';
            const name =
              this.courseLookup.names().get(courseId) ?? this.courseLookup.label(courseId);
            return mapReportRowToAcademicCourse(row, name);
          });
          this.courses.set(mapped);
          this.error.set(null);
        } else if (!this.report()) {
          this.error.set('LOAD_FAILED');
        }
      }),
      map(({ overview, report }) => Boolean(overview ?? report)),
    );
  }
}
