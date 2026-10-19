import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';

import { CsatKpi } from './csat-kpi.models';

/** Endpoint of the platform CSAT KPIs owned by the Backoffice (ADMIN, HU13). */
export const KPI_ENDPOINT = '/backoffice/reports/platform';

/**
 * Builds the endpoint to download a course's KPI report as CSV (HU22 / S3-26).
 *
 * @param courseId course identifier
 * @returns the relative endpoint URL
 */
export function courseKpisCsvEndpoint(courseId: string): string {
  return `/backoffice/reports/courses/${encodeURIComponent(courseId)}/kpis.csv`;
}

/**
 * File name of a downloaded course KPI report, e.g. `kpis-curso-curs-2w2.csv`.
 *
 * @param courseId the course identifier
 * @returns readable CSV filename
 */
export function courseKpiCsvFileName(courseId: string): string {
  const safeId = courseId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-');
  return `kpis-curso-${safeId}.csv`;
}

/**
 * Data-access service of the KPI dashboard slice (HU13 / #322): the platform
 * CSAT KPIs consolidated from every course, reserved to the ADMIN.
 */
@Injectable({ providedIn: 'root' })
export class KpiDashboardService {
  private readonly httpService = inject(HttpGenericService);

  /** Platform KPIs: consolidated first, then one entry per course. */
  readonly platformKpis: HttpResourceRef<CsatKpi[] | undefined> = this.httpService.resource<
    CsatKpi[]
  >(() => KPI_ENDPOINT);

  /** The KPIs of each course: the platform view without its consolidated entry. */
  readonly courseKpis = computed<CsatKpi[]>(() =>
    (this.platformKpis.value() ?? []).filter(
      (entry): entry is CsatKpi & { courseId: string } =>
        entry.courseId !== null && entry.courseId !== 'ALL',
    ),
  );

  /**
   * Consolidated CSAT KPIs of the whole platform: the first entry of the
   * platform view, whose course id "ALL" is the platform marker.
   */
  readonly kpi = computed<CsatKpi | null>(() => {
    const list = this.platformKpis.value() ?? [];
    const consolidated =
      list.find(entry => entry.courseId === null || entry.courseId === 'ALL') ?? list[0] ?? null;
    return consolidated ? { ...consolidated, courseId: null } : null;
  });

  /**
   * Downloads the CSV export for a course's KPIs (HU22 / S3-26).
   *
   * @param courseId course identifier
   * @param dateRange optional date range filter (SYS-05 / S3-24)
   * @returns an Observable emitting the CSV file content as a Blob
   */
  downloadCourseKpisCsv(
    courseId: string,
    dateRange?: { from?: string; to?: string },
  ): Observable<Blob> {
    const params: Record<string, string> = {};
    if (dateRange?.from) {
      params['from'] = dateRange.from;
    }
    if (dateRange?.to) {
      params['to'] = dateRange.to;
    }
    return this.httpService.getBlob(courseKpisCsvEndpoint(courseId), {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
  }
}
