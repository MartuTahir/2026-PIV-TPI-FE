import { Injectable, signal } from '@angular/core';

import type { PrivacyScope } from './privacy.models';

/**
 * Expiry of the privacy elevation (10 minutes) of this browser session, per console. Memory only,
 * never stored: a reload forgets it and the console is locked again, which fails closed. The server
 * is the one that decides; this only tells how long the unlocked screens may stay readable.
 */
@Injectable({ providedIn: 'root' })
export class PrivacyElevationService {
  private readonly expiries = signal<Readonly<Partial<Record<PrivacyScope, string>>>>({});

  expiresAt(scope: PrivacyScope): string | null {
    return this.expiries()[scope] ?? null;
  }

  set(scope: PrivacyScope, expiresAt: string): void {
    this.expiries.update(current => ({ ...current, [scope]: expiresAt }));
  }

  clear(scope: PrivacyScope): void {
    this.expiries.update(current => ({ ...current, [scope]: undefined }));
  }
}
