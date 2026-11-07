import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, of } from 'rxjs';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';
import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';

/** Public endpoint that returns the one-line macOS VM installer command. */
export const practicalInstallCommandEndpoint = (): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/public/assessment/launch/install-command`;

/** Reads the public macOS installer command before a pairing code is requested. */
@Injectable({ providedIn: 'root' })
export class PracticalInstallCommandService {
  private readonly http = inject(HttpGenericService);

  /** Returns the command, or null when it is not published or the public endpoint is unavailable. */
  read(): Observable<string | null> {
    return this.http.getText(practicalInstallCommandEndpoint(), { context: skipErrorToast() }).pipe(
      map(command => command.trim() || null),
      catchError(() => of(null)),
    );
  }
}
