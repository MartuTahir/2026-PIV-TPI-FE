import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { API_BASE } from '../../../../core/config/api.config';
import { HttpGenericService } from '../../../../core/http';
import { skipErrorToast } from '../../../../core/interceptors/auth.interceptor';

/** `POST /api/users/profile/mini/by-ids` takes 1..200 ids per request. */
export const MINI_PROFILES_BY_IDS_ENDPOINT = `${API_BASE}/api/users/profile/mini/by-ids`;
export const MINI_PROFILES_BATCH_SIZE = 200;

/** A row of the batch: the unavailable accounts carry only `id` and `found: false`. */
interface MiniProfileRow {
  readonly id: string;
  readonly found: boolean;
  readonly firstNames?: string | null;
  readonly lastNames?: string | null;
}

/** The full names of students, read in as few requests as the batch allows. */
@Injectable({ providedIn: 'root' })
export class StudentNamesService {
  private readonly http = inject(HttpGenericService);

  /**
   * Names the accounts of `ids`. Only active accounts are found, so a missing one is simply left
   * out; a failed request leaves out its ids too, because the names are a nicety, not the screen.
   * @param ids the student ids, repeated ones are read once
   * @returns the full name by id
   */
  names(ids: readonly string[]): Observable<ReadonlyMap<string, string>> {
    const unique = [...new Set(ids)];
    if (!unique.length) return of(new Map());
    const chunks: string[][] = [];
    for (let start = 0; start < unique.length; start += MINI_PROFILES_BATCH_SIZE) {
      chunks.push(unique.slice(start, start + MINI_PROFILES_BATCH_SIZE));
    }
    return forkJoin(
      chunks.map(chunk =>
        this.http
          .post<MiniProfileRow[], { userIds: string[] }>(
            MINI_PROFILES_BY_IDS_ENDPOINT,
            { userIds: chunk },
            { context: skipErrorToast() },
          )
          .pipe(catchError(() => of([] as MiniProfileRow[]))),
      ),
    ).pipe(
      map(rows => {
        const names = new Map<string, string>();
        for (const row of rows.flat()) {
          const name = [row.firstNames, row.lastNames].filter(Boolean).join(' ').trim();
          if (row.found && name) names.set(row.id, name);
        }
        return names;
      }),
    );
  }
}
