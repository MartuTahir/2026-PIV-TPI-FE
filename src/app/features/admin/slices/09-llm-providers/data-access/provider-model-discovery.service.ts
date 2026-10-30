import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, shareReplay } from 'rxjs';

import { AuthService } from '../../../../../core/auth/auth.service';
import { DiscoveredModel, LlmScope, ProviderCard } from './llm-provider.models';
import { LlmProvidersService } from './llm-providers.service';

/** Discovery is advisory: cache recent answers in memory, never credentials or browser storage. */
interface DiscoveryEntry {
  readonly revision: string;
  readonly models: Observable<readonly DiscoveredModel[]>;
  expiresAt: number;
}

const DISCOVERY_TTL_MS = 5 * 60_000;
const FAILURE_TTL_MS = 30_000;

/** Shares model discovery across panel reloads; explicit connection tests always bypass it. */
@Injectable({ providedIn: 'root' })
export class ProviderModelDiscoveryService {
  private readonly providers = inject(LlmProvidersService);
  private readonly auth = inject(AuthService);
  private readonly entries = new Map<string, DiscoveryEntry>();
  private owner: string | undefined;

  /**
   * Reuses discovery only for the same user, scope and credential revision. Failures briefly
   * fall back to registered models; retrying a screen must not create another request burst.
   *
   * @param scope the keys visible to this panel
   * @param card the current credential, without its secret
   * @returns recently discovered models, or an empty list if discovery fails
   */
  discover(scope: LlmScope, card: ProviderCard): Observable<readonly DiscoveredModel[]> {
    const owner = this.auth.currentUser()?.id;
    if (owner !== this.owner) {
      this.entries.clear();
      this.owner = owner;
    }
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(key);
      }
    }
    const key = `${LlmProvidersService.basePath(scope)}:${card.id}`;
    const revision = JSON.stringify([
      card.providerKey,
      card.mask,
      card.rotatedAt,
      Object.entries(card.configuration).sort(([left], [right]) => left.localeCompare(right)),
    ]);
    const cached = this.entries.get(key);
    if (cached?.revision === revision) {
      return cached.models;
    }
    const entry: DiscoveryEntry = {
      revision,
      expiresAt: now + DISCOVERY_TTL_MS,
      models: this.providers.testExisting(scope, card.id, { quiet: true }).pipe(
        map(result => result.models),
        catchError(() => {
          entry.expiresAt = Date.now() + FAILURE_TTL_MS;
          return of<readonly DiscoveredModel[]>([]);
        }),
        // A panel destroyed while discovery is pending must not cancel it: re-entering would ask again.
        shareReplay({ bufferSize: 1, refCount: false }),
      ),
    };
    this.entries.set(key, entry);
    return entry.models;
  }
}
