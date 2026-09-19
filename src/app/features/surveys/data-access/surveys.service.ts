import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Survey, SurveyResponse } from './surveys.models';

@Injectable({ providedIn: 'root' })
export class SurveysService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getPending(courseId: string): Observable<Survey[]> {
    return this.http.get<Survey[]>(`${this.apiUrl}/api/v1/courses/${courseId}/surveys/pending`);
  }

  respond(surveyId: string, payload: SurveyResponse): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/api/v1/surveys/${surveyId}/respond`, payload);
  }
}
