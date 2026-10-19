import { Injectable, inject, signal } from '@angular/core';

import { AuthService } from '../../../core/auth/auth.service';
import { TokenStoreService } from '../../../core/services/token-store.service';

/**
 * Keeps the "there is news in the terms" flag fresh while the app stays open.
 *
 * The flag lives in the session claims, which are only read at login / refresh, so an admin
 * scheduling a version would otherwise reach nobody until they reload. The shell calls
 * {@link check} on a timer; when the server's answer differs from the claim the claim is
 * patched (the dots follow) and {@link serverChanges} ticks, so a screen showing the terms can
 * read its own data again.
 */
@Injectable({ providedIn: 'root' })
export class TermsNoticeSyncService {
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);

  private readonly changes = signal(0);
  /** Counts the times the server disagreed with the local flag; screens react to it, never reset it. */
  readonly serverChanges = this.changes.asReadonly();

  private checking = false;

  /** Whether a read is running; used by the timer to skip overlapping ticks. */
  readonly isBusy = (): boolean => this.checking;

  /** Reads `/me` and aligns the terms flag with it. A failed read changes nothing. */
  check(): void {
    if (this.checking) return;
    this.checking = true;
    this.auth.me().subscribe({
      next: me => {
        this.checking = false;
        const next = me.newerTermsAvailable ?? false;
        if (next === this.tokenStore.newerTermsAvailable()) return;
        this.tokenStore.patchClaims({ newerTermsAvailable: next });
        this.changes.update(count => count + 1);
      },
      error: () => {
        this.checking = false;
      },
    });
  }
}
