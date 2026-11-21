import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  CasinoSavedPlay,
  CasinoSavedPlayCreate,
  CasinoSavedPlayGame,
  CasinoSavedPlayUpdate,
} from './casino-play.models';

/** Every casino screen shows its own failure, so requests suppress the global error toast. */
const QUIET = (): { context: HttpContext } => ({
  context: new HttpContext().set(SKIP_ERROR_TOAST, true),
});

/**
 * Backend-persisted saved plays ("Mis jugadas") of the signed-in student in a course.
 * Plays belong to student + course + game and can be reused in any room of that game.
 */
@Injectable({ providedIn: 'root' })
export class CasinoSavedPlaysService {
  private readonly http = inject(HttpGenericService);

  /** Lists the student's saved plays, optionally filtered by game; idle until ids are present. */
  plays(
    courseId: () => string | undefined,
    game?: () => CasinoSavedPlayGame | undefined,
  ): HttpResourceRef<CasinoSavedPlay[] | undefined> {
    return this.http.resource<CasinoSavedPlay[]>(() => {
      const course = courseId();
      if (!course) return undefined;
      if (game) {
        const picked = game();
        if (!picked) return undefined;
        return {
          url: `${API.marketCasino(course)}/me/saved-plays?game=${encodeURIComponent(picked)}`,
          ...QUIET(),
        };
      }
      return {
        url: `${API.marketCasino(course)}/me/saved-plays`,
        ...QUIET(),
      };
    });
  }

  /** Saves a new play for the current student in the course. */
  create(courseId: string, body: CasinoSavedPlayCreate): Observable<CasinoSavedPlay> {
    return this.http.post(`${API.marketCasino(courseId)}/me/saved-plays`, body, QUIET());
  }

  /** Replaces name and payload of an existing play with optimistic lock `version`. */
  update(
    courseId: string,
    playId: number,
    body: CasinoSavedPlayUpdate,
  ): Observable<CasinoSavedPlay> {
    return this.http.put(
      `${API.marketCasino(courseId)}/me/saved-plays/${encodeURIComponent(String(playId))}`,
      body,
      QUIET(),
    );
  }

  /** Permanently deletes a saved play. */
  remove(courseId: string, playId: number): Observable<void> {
    return this.http.delete(
      `${API.marketCasino(courseId)}/me/saved-plays/${encodeURIComponent(String(playId))}`,
      QUIET(),
    );
  }
}
