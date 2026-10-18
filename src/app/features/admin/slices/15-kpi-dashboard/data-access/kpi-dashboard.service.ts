import { HttpResourceRef } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { HttpGenericService } from '../../../../../core/http';

import { CsatKpi } from './csat-kpi.models';

/** Endpoint of the platform CSAT KPIs owned by the Backoffice (ADMIN, HU13). */
export const KPI_ENDPOINT = '/backoffice/reports/platform';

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
}
