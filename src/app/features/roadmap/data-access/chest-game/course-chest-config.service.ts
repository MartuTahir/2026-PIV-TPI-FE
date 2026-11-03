import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { skipErrorToast } from '../../../../core/http';
import type { ApiResponse } from '../../../../core/models/api-response.model';
import type { CourseChestConfig } from '../../domain/chest-game';

export interface SaveChestConfigRequest {
  enabled: boolean;
  reward_coins: number;
  cooldown_hours: number;
  expiration_hours: number | null;
}

/**
 * Service to manage teacher configuration for the course chest game.
 */
@Injectable({
  providedIn: 'root',
})
export class CourseChestConfigService {
  private readonly http = inject(HttpClient);

  private configUrl(courseCohortId: string): string {
    return `/api/roadmap/courses/${encodeURIComponent(courseCohortId)}/chest-game/config`;
  }

  fetch(courseCohortId: string): Observable<CourseChestConfig> {
    return this.http
      .get<ApiResponse<CourseChestConfig>>(this.configUrl(courseCohortId), {
        context: skipErrorToast(),
      })
      .pipe(map(res => res.data));
  }

  save(courseCohortId: string, request: SaveChestConfigRequest): Observable<CourseChestConfig> {
    return this.http
      .put<ApiResponse<CourseChestConfig>>(this.configUrl(courseCohortId), request, {
        context: skipErrorToast(),
      })
      .pipe(map(res => res.data));
  }
}
