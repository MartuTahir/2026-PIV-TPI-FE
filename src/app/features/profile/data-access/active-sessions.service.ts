import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { ActiveSession } from './active-sessions.models';

/** Reads and mutates active sessions through users-service's snake_case wire contract. */
@Injectable({ providedIn: 'root' })
export class ActiveSessionsService {
  private readonly httpService = inject(HttpGenericService);

  /** Loads active sessions through the signal-based query API. */
  activeSessionsResource(): HttpResourceRef<ActiveSession[] | undefined> {
    return this.httpService.resource<ActiveSession[]>(() => API.sessions);
  }

  /** Closes one session other than the current one. */
  closeSession(sessionId: string): Observable<void> {
    return this.httpService.delete<void>(API.session(sessionId));
  }

  /** Closes every session except the one making the request. */
  closeOtherSessions(): Observable<void> {
    return this.httpService.delete<void>(API.sessions);
  }
}
