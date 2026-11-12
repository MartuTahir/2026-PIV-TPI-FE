import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  StudentKeyPolicy,
  StudentKeyPolicyRequest,
  StudentKeysReport,
} from './student-key-policy.models';

/** The status endpoint accepts up to 500 ids; a smaller chunk keeps the URL short. */
export const STUDENT_KEYS_CHUNK_SIZE = 100;

const policyUrl = (courseId: string): string =>
  `/llm/courses/${encodeURIComponent(courseId)}/student-key-policy`;

/**
 * llm-service API of the course policy for the students' own keys. `courseId` is the cohort id.
 * The screen tells every failure, so the requests skip the global toast.
 */
@Injectable({ providedIn: 'root' })
export class StudentKeyPolicyService {
  private readonly http = inject(HttpGenericService);

  policy(courseId: string): Observable<StudentKeyPolicy> {
    return this.http.get<StudentKeyPolicy>(policyUrl(courseId), { context: skipErrorToast() });
  }

  save(courseId: string, request: StudentKeyPolicyRequest): Observable<StudentKeyPolicy> {
    return this.http.put<StudentKeyPolicy>(policyUrl(courseId), request, {
      context: skipErrorToast(),
    });
  }

  /** Back to the platform key. */
  reset(courseId: string): Observable<void> {
    return this.http.delete<void>(policyUrl(courseId), { context: skipErrorToast() });
  }

  /** Key status of the given students (up to 500 ids per call). */
  studentKeys(courseId: string, studentIds: readonly string[]): Observable<StudentKeysReport> {
    return this.http.get<StudentKeysReport>(
      `/llm/courses/${encodeURIComponent(courseId)}/student-keys`,
      { params: { student_ids: studentIds.join(',') }, context: skipErrorToast() },
    );
  }
}
