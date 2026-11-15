import { Injectable, computed, inject, signal } from '@angular/core';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';
import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';

/** Public endpoint that returns the one-line macOS VM installer command. */
export const practicalInstallCommandEndpoint = (): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/public/assessment/launch/install-command`;

/**
 * Reads the public macOS installer command before a pairing code is requested. Nothing is asked
 * until a screen calls {@link enable} (the student is on macOS); the answer is then cached for the
 * session, since the command only changes when the team publishes a new installer.
 */
@Injectable({ providedIn: 'root' })
export class PracticalInstallCommandService {
  private readonly http = inject(HttpGenericService);
  private readonly wanted = signal(false);
  private readonly resource = this.http.textResource(() =>
    this.wanted()
      ? { url: practicalInstallCommandEndpoint(), context: skipErrorToast() }
      : undefined,
  );

  /** The command, or null while unread, not published, or when the public endpoint is unavailable. */
  readonly command = computed(() =>
    this.resource.hasValue() ? this.resource.value().trim() || null : null,
  );

  /** Starts reading the command; repeating it is a no-op. */
  enable(): void {
    this.wanted.set(true);
  }
}
