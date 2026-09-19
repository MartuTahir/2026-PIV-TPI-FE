import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { Observable } from 'rxjs';
import { Roadmap, PlayerLevel } from './roadmap.models';

@Injectable({ providedIn: 'root' })
export class RoadmapService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getRoadmap(courseId: string): Observable<Roadmap> {
    return this.http.get<Roadmap>(`${this.apiUrl}/api/v1/courses/${courseId}/roadmap`);
  }

  getProgress(courseId: string): Observable<PlayerLevel> {
    return this.http.get<PlayerLevel>(`${this.apiUrl}/api/v1/courses/${courseId}/progress`);
  }
}
