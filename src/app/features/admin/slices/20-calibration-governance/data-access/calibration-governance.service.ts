import { HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import {
  CalibrationLimits,
  CalibrationLimitsUpdate,
} from '../../../../course-calibration/data-access/calibration-verification.models';
import {
  AdminCalibrationDraft,
  AdminPage,
  AuditQuery,
  CalibrationAuditEvent,
  VerificationPolicy,
  VerificationPolicyUpdate,
} from './calibration-governance.models';

const BASE = '/llm/admin';
/**
 * These endpoints keep their wire casing (see `calibration-governance.models.ts`), and the page
 * explains every failure next to what failed, so no toast repeats it.
 */
const WIRE = { context: skipCaseConversion().set(SKIP_ERROR_TOAST, true) };

/**
 * Administrative view of the calibration: the audit trail, the calibration drafts of every course
 * and the periodic verification policy of a course. Reading audited data asks for a reason, which
 * llm-service records with the access.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationGovernanceService {
  private readonly http = inject(HttpGenericService);

  auditEvents(query: AuditQuery): Observable<AdminPage<CalibrationAuditEvent>> {
    const params: Record<string, string | number> = {
      reason: query.reason,
      page: query.page,
      size: query.size,
    };
    if (query.action) {
      params['action'] = query.action;
    }
    if (query.from) {
      params['from'] = query.from;
    }
    if (query.to) {
      params['to'] = query.to;
    }
    return this.http.get<AdminPage<CalibrationAuditEvent>>(`${BASE}/audit-events`, {
      ...WIRE,
      params,
    });
  }

  drafts(reason: string, page: number, size: number): Observable<AdminPage<AdminCalibrationDraft>> {
    return this.http.get<AdminPage<AdminCalibrationDraft>>(`${BASE}/calibration-drafts`, {
      ...WIRE,
      params: { reason, page, size },
    });
  }

  policy(courseCohortId: string): Observable<VerificationPolicy> {
    return this.http.get<VerificationPolicy>(`${BASE}/calibration-verification-policy`, {
      ...WIRE,
      params: { course_id: courseCohortId },
    });
  }

  /**
   * Replaces the institutional calibration limits from `effective_from` on. The reason is required
   * and recorded with the change; llm-service correlates it by X-Request-Id.
   */
  updateLimits(reason: string, update: CalibrationLimitsUpdate): Observable<CalibrationLimits> {
    return this.http.put<CalibrationLimits>(`${BASE}/calibration-limits`, update, {
      ...WIRE,
      params: { reason },
      headers: new HttpHeaders({ 'X-Request-Id': crypto.randomUUID() }),
    });
  }

  /** A retry after a lost answer passes the same `idempotencyKey`. */
  updatePolicy(
    update: VerificationPolicyUpdate,
    idempotencyKey: string = crypto.randomUUID(),
  ): Observable<VerificationPolicy> {
    return this.http.put<VerificationPolicy>(`${BASE}/calibration-verification-policy`, update, {
      ...WIRE,
      headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    });
  }
}
