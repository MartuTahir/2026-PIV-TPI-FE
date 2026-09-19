import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Challenge, Submission } from './challenges.models';

@Injectable({ providedIn: 'root' })
export class ChallengesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getAll(courseId: string): Observable<Challenge[]> {
    return this.http.get<Challenge[]>(`${this.apiUrl}/api/v1/courses/${courseId}/challenges`);
  }

  getById(courseId: string, id: string): Observable<Challenge> {
    return this.http.get<Challenge>(`${this.apiUrl}/api/v1/courses/${courseId}/challenges/${id}`);
  }

  submit(courseId: string, id: string, payload: unknown): Observable<Submission> {
    return this.http.post<Submission>(
      `${this.apiUrl}/api/v1/courses/${courseId}/challenges/${id}/submit`,
      payload,
    );
  }
}
