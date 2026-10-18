import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay, tap } from 'rxjs';

import { API } from '../config/api.config';
import { HttpGenericService } from '../http';
import { MiniProfile } from '../models/mini-profile.model';

/** How long a card is reused. Well under the hour its presigned image URLs stay valid. */
export const MINI_PROFILE_TTL_MS = 5 * 60 * 1000;

interface CachedCard {
  readonly request: Observable<MiniProfile>;
  readonly loadedAt: number;
}

/**
 * Reads the profile card of another account and remembers it for a few minutes, so opening
 * and closing the same person's card does not repeat the request. A failed request is
 * forgotten at once: the next opening asks again.
 */
@Injectable({ providedIn: 'root' })
export class MiniProfileService {
  private readonly httpService = inject(HttpGenericService);
  private readonly cards = new Map<string, CachedCard>();

  /** The card of `id`; concurrent callers share one request. */
  get(id: string): Observable<MiniProfile> {
    const cached = this.cards.get(id);
    if (cached && Date.now() - cached.loadedAt < MINI_PROFILE_TTL_MS) return cached.request;

    const request = this.httpService
      .get<MiniProfile>(API.miniProfile(id))
      .pipe(
        tap({ error: () => this.forget(id, request) }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    this.cards.set(id, { request, loadedAt: Date.now() });
    return request;
  }

  /** Drops `id` from the cache, unless a newer request has already replaced `request`. */
  private forget(id: string, request: Observable<MiniProfile>): void {
    if (this.cards.get(id)?.request === request) this.cards.delete(id);
  }
}
