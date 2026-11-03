import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../../environments/environment';
import { Observable, of, delay, tap } from 'rxjs';
import { ReviewSubmissionBody } from '../ui/review-submission-modal/review-submission-modal.component';

@Injectable({
  providedIn: 'root',
})
export class ReviewSubmissionService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/attempts`;

  createSubmission(attemptId: string, submission: ReviewSubmissionBody): Observable<void> {
    // Mock implementation for Phase 3
    return of(undefined).pipe(
      delay(800),
      tap(() => console.log('Mock: ReviewSubmission submitted', { attemptId, submission }))
    );

    // Real implementation:
    // return this.http.post<void>(`${this.apiUrl}/${attemptId}/review-submission`, submission);
  }
}
