import { Injectable, inject } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import type { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';

/** Result of the latest counted attempt returned by the challenge engine. */
export interface NodeCountedAttempt {
  state: string;
  countedAttemptId: string | null;
  countedScore: number | null;
  verdict: string | null;
  attemptsLeft: number | null;
}

/** One correction finding; wire keys are converted to camelCase by the shared interceptor. */
export interface AttemptFeedbackItem {
  severity: string;
  message: string;
  code: string | null;
  file: string | null;
  line: number | null;
}

/** Correction summary returned by the challenge engine. */
export interface AttemptFeedbackSummary {
  feedbackState: string;
  summaryItems: AttemptFeedbackItem[];
}

@Injectable({ providedIn: 'root' })
export class NodeFeedbackService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  countedAttempt(
    courseId: string,
    nodeId: string,
    challengeId: string,
  ): Observable<NodeCountedAttempt> {
    return this.http.get<NodeCountedAttempt>(
      `/engine-challenge/courses/${encodeURIComponent(courseId)}/students/me/nodes/${encodeURIComponent(nodeId)}/challenges/${encodeURIComponent(challengeId)}/counted-attempt`,
    );
  }

  summary(attemptId: string): Observable<AttemptFeedbackSummary> {
    return this.http.get<AttemptFeedbackSummary>(
      `/engine-challenge/attempts/${encodeURIComponent(attemptId)}/summary`,
      { headers: new HttpHeaders({ 'Accept-Language': this.i18n.lang() }) },
    );
  }
}
