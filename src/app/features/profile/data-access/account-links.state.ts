import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';

import { ProfileService } from './profile.service';

/**
 * The backup address and the Google account of the signed-in person, read once
 * and shared by the two cards. They show the same address while both exist, so
 * an action on one has to refresh what the other shows.
 */
@Injectable({ providedIn: 'root' })
export class AccountLinksState {
  private readonly profile = inject(ProfileService);
  private pending: Subscription | null = null;

  readonly secondaryEmail = signal<string | null>(null);
  readonly secondaryVerified = signal(false);
  readonly googleLinked = signal(false);
  readonly googleEmail = signal<string | null>(null);

  /** Reads the profile again. A read still in flight is dropped for the newer one. */
  reload(): void {
    this.pending?.unsubscribe();
    this.pending = this.profile.me().subscribe(me => {
      this.secondaryEmail.set(me.secondaryEmail ?? null);
      this.secondaryVerified.set(Boolean(me.secondaryEmailVerified));
      this.googleLinked.set(Boolean(me.googleLinked));
      this.googleEmail.set(me.googleEmail ?? null);
    });
  }
}
