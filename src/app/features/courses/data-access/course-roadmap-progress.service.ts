import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { ApiResponse } from '../../../core/models/api-response.model';

export interface BackendStudentProgressSummary {
  readonly studentId: string;
  readonly courseId: string;
  readonly xpTotal: number;
}

/**
 * Level curve based on PAR-09 standard:
 * index 0 is Level 1, requiring 0 XP.
 */
export const LEVEL_CURVE: readonly number[] = [
  0, 500, 1200, 2200, 3500, 5200, 7300, 9800, 13000, 17000,
];

export interface CourseStudentXpMetrics {
  readonly totalXp: number;
  readonly level: number;
  readonly currentXp: number;
  readonly levelXp: number;
}

export function levelFromTotalXp(totalXp: number): CourseStudentXpMetrics {
  const level = Math.max(LEVEL_CURVE.filter(required => totalXp >= required).length, 1);
  const start = LEVEL_CURVE[level - 1];
  const next = LEVEL_CURVE[level];
  const currentXp = Math.max(totalXp - start, 0);
  return {
    totalXp,
    level,
    currentXp,
    levelXp: next === undefined ? Math.max(currentXp, 1) : next - start,
  };
}

/**
 * Service scoped to /courses that communicates with Roadmap (/api/roadmap)
 * to retrieve student course XP without coupling accounting to roadmap.
 */
@Injectable({ providedIn: 'root' })
export class CourseRoadmapProgressService {
  private readonly http = inject(HttpGenericService);

  getCourseXp(
    courseCohortId: string,
    studentId: string,
  ): Observable<CourseStudentXpMetrics | null> {
    const url = `/roadmap/courses/${encodeURIComponent(courseCohortId)}/students/${encodeURIComponent(studentId)}/progress`;
    return this.http.get<ApiResponse<BackendStudentProgressSummary>>(url).pipe(
      map(res => levelFromTotalXp(res.data.xpTotal)),
      catchError(() => of(null)),
    );
  }
}
