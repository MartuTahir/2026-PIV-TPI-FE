import { Injectable, inject, signal } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { PRACTICAL_CHALLENGE_API_PATH } from '../data-access/practical-challenges.service';
import { ConfidenceLabel, EvidenceSummary, TimelinePage } from './evidence-panel.models';

/** CON-200: the teacher evidence read model of an attempt. */
export const evidenceSummaryEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/evidence/summary`;

/** CON-200: a page of the teacher evidence timeline of an attempt. */
export const evidenceTimelineEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${attemptId}/evidence/timeline`;

/** The largest page size the backend accepts (EvidenceProperties.maxLimit). */
export const EVIDENCE_MAX_LIMIT = 500;

/** The default page size. */
export const EVIDENCE_DEFAULT_LIMIT = 100;

/** A page request: cursor, limit and the two filters of CON-502. */
export interface EvidenceTimelineQuery {
  readonly cursor?: string | null;
  readonly limit?: number;
  readonly type?: string | null;
  readonly confidence?: ConfidenceLabel | null;
}

/**
 * Reads the teacher evidence read model of an attempt.
 *
 * The practical-challenge backend travels snake_case on the wire, so requests go
 * through the shared case-converter interceptor: this code keeps camelCase and
 * must NOT set SKIP_CASE_CONVERSION.
 */
@Injectable({ providedIn: 'root' })
export class EvidencePanelService {
  private readonly http = inject(HttpGenericService);

  /** Attempt whose evidence is being read, or undefined while it is unknown. */
  private readonly attemptId = signal<string | undefined>(undefined);

  /**
   * The summary resource of the selected attempt, disabled while no attempt is
   * selected. It follows the repo pattern: created once, reloaded on demand.
   */
  readonly summary = this.http.resource<EvidenceSummary>(() => {
    const id = this.attemptId();
    return id ? { url: evidenceSummaryEndpoint(id) } : undefined;
  });

  /**
   * Selects the attempt whose evidence is read.
   * @param attemptId the attempt id
   */
  select(attemptId: string | undefined): void {
    this.attemptId.set(attemptId);
  }

  /**
   * Reloads the summary, used by the retry action.
   */
  reload(): void {
    this.summary.reload();
  }

  /**
   * Reads one page of the timeline.
   * @param attemptId the attempt
   * @param query cursor, limit and filters
   * @returns the page
   */
  readTimelinePage(attemptId: string, query: EvidenceTimelineQuery): Observable<TimelinePage> {
    return this.http.get<TimelinePage>(evidenceTimelineEndpoint(attemptId), {
      params: timelineParams(query),
    });
  }
}

/**
 * Builds the query params of a timeline page request, clamping the limit to what
 * the backend accepts and dropping absent filters.
 * @param query cursor, limit and filters
 * @returns the params, without empty values
 */
const timelineParams = (query: EvidenceTimelineQuery): Record<string, string | number> => {
  const params: Record<string, string | number> = {};
  if (query.cursor) {
    params['cursor'] = query.cursor;
  }
  params['limit'] = Math.min(query.limit ?? EVIDENCE_DEFAULT_LIMIT, EVIDENCE_MAX_LIMIT);
  if (query.type) {
    params['type'] = query.type;
  }
  if (query.confidence) {
    params['confidence'] = query.confidence;
  }
  return params;
};
