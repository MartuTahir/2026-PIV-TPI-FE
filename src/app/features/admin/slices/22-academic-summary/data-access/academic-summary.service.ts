import { HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, forkJoin, map, of, switchMap, tap } from 'rxjs';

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
  private static readonly MAX_PAGES = 10;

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
   * Runs the report engine for one specific page.
   */
  fetchReportPage(from: string, to: string, page: number): Observable<ReportRunResponse | null> {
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
      page,
      size: 100,
    };

    return this.httpService
      .post<ReportRunResponse, ReportRunRequest>(REPORT_RUN_ENDPOINT, body, { context: quiet() })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Runs the report engine grouped by COURSE across all platform courses.
   * If totalElements exceeds page size (100), loads all remaining pages and concatenates their rows.
   */
  fetchReport(from: string, to: string): Observable<ReportRunResponse | null> {
    return this.fetchReportPage(from, to, 0).pipe(
      switchMap(firstPage => {
        if (!firstPage) return of(null);

        const totalElements = firstPage.totalElements ?? firstPage.rows?.length ?? 0;
        const totalPages = Math.ceil(totalElements / 100);

        if (totalPages <= 1) {
          return of(firstPage);
        }

        const pagesToFetch = Math.min(totalPages, AcademicSummaryService.MAX_PAGES);
        const remainingPages$: Observable<ReportRunResponse | null>[] = [];
        for (let p = 1; p < pagesToFetch; p++) {
          remainingPages$.push(this.fetchReportPage(from, to, p));
        }

        return forkJoin(remainingPages$).pipe(
          map(pages => {
            const allRows = [...(firstPage.rows ?? [])];
            for (const page of pages) {
              if (page?.rows) {
                allRows.push(...page.rows);
              }
            }
            return {
              ...firstPage,
              rows: allRows,
            };
          }),
        );
      }),
    );
  }

  /**
   * Refreshes both platform overview and aggregated courses data in parallel.
   */
  load(from: string, to: string): Observable<boolean> {
    this.isLoading.set(true);

    return forkJoin({
      overview: this.fetchOverview(),
      report: this.fetchReport(from, to),
    }).pipe(
      tap(({ overview, report }) => {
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
      catchError(() => {
        this.error.set('LOAD_FAILED');
        return of(false);
      }),
      finalize(() => {
        this.isLoading.set(false);
      }),
    );
  }
}
