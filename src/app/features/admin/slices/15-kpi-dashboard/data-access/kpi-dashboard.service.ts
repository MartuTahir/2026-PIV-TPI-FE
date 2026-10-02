import { Injectable, signal } from '@angular/core';

import { CsatKpi } from './csat-kpi.models';

/**
 * Sample KPIs used until the HU13 endpoint (Joaquín) is available. The
 * backend exposes `GET /api/backoffice/reports/courses/{courseId}/kpis`
 * (PROFESSOR) and `GET /api/backoffice/reports/platform` (ADMIN).
 */
const STUB_KPI: CsatKpi = {
  courseId: null,
  distribution: { '1': 12, '2': 18, '3': 40, '4': 80, '5': 150 },
  responses: 300,
  abstentions: 15,
  satisfiedPct: 76.7,
  detractorPct: 10.0,
  insufficientSample: false,
  availableAfterCourseClose: false,
};

/**
 * Data-access service of the KPI dashboard slice (HU13 / #322).
 *
 * Until Joaquín's HU13 endpoint lands, the service serves a sample behind
 * the `useStub` flag; when disabled it must query the endpoint above.
 */
@Injectable({ providedIn: 'root' })
export class KpiDashboardService {
  /** Stub mode: keep the sample while the HU13 endpoint is absent. */
  readonly useStub = true;

  /** Current CSAT KPIs, or null when none are loaded. */
  readonly kpi = signal<CsatKpi | null>(STUB_KPI);
}
