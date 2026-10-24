import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import { ToastService } from '../../../core/services/toast.service';
import { ProfileService } from './profile.service';

/**
 * The backup address and the Google account of the signed-in person, read once
 * and shared by the two cards. They show the same address while both exist, so
 * an action on one has to refresh what the other shows.
 */
@Injectable({ providedIn: 'root' })
export class AccountLinksState {
  private readonly profile = inject(ProfileService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private pending: Subscription | null = null;

  readonly secondaryEmail = signal<string | null>(null);
  readonly secondaryVerified = signal(false);
  readonly googleLinked = signal(false);
  readonly googleEmail = signal<string | null>(null);

  /** Reads the profile again. A read still in flight is dropped for the newer one. */
  reload(): void {
    this.pending?.unsubscribe();
    this.pending = this.profile.me({ quiet: true }).subscribe({
      next: me => {
        this.secondaryEmail.set(me.secondaryEmail ?? null);
        this.secondaryVerified.set(Boolean(me.secondaryEmailVerified));
        this.googleLinked.set(Boolean(me.googleLinked));
        this.googleEmail.set(me.googleEmail ?? null);
      },
      // The cards keep what they showed, which may now be stale: say so instead of freezing quietly.
      error: () => this.toast.warning(this.i18n.t('profile.secondaryEmail.refreshFailed')),
    });
  }
}
