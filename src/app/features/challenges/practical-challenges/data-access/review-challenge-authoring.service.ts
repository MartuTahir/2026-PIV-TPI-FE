import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../../environments/environment';
import { Observable, of, delay, tap } from 'rxjs';

export interface ReviewChallengeRequest {
  title: string;
  description: string;
  files_original: Record<string, string>;
  files_modified: Record<string, string>;
}

export interface ReviewChallengeResponse {
  id: string;
  title: string;
  description: string;
}

@Injectable({
  providedIn: 'root',
})
export class ReviewChallengeAuthoringService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/challenges/review`;

  /**
   * Creates a new review challenge.
   * Currently mocked to return a success response.
   */
  createChallenge(request: ReviewChallengeRequest): Observable<ReviewChallengeResponse> {
    // Mock implementation for Phase 2
    const mockResponse: ReviewChallengeResponse = {
      id: crypto.randomUUID(),
      title: request.title,
      description: request.description,
    };

    return of(mockResponse).pipe(
      delay(800),
      tap(() => console.log('Mock: ReviewChallenge created', request))
    );

    // Real implementation:
    // return this.http.post<ReviewChallengeResponse>(this.apiUrl, request);
  }
}
