import { HttpContext, type HttpResourceRef } from '@angular/common/http';
import { Injectable, type Signal, inject } from '@angular/core';

import type { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import type {
  ExternalInvitation,
  ExternalInvitationAccepted,
  ExternalInvitationChannel,
  ManagedCourse,
} from '../models/external-invitations.model';

/** Invitation fields stay snake_case, like the rest of the external groups contract. */
const INVITATIONS_REQUEST_OPTIONS = {
  context: new HttpContext().set(SKIP_CASE_CONVERSION, true),
};

const INVITATIONS_PATH = '/notifications/external-invitations';

/**
 * Invitation centre: the invites of the course groups a student has not answered, and the
 * courses whose groups a professor manages. Paths live under `/api/notifications/external-invitations`.
 */
@Injectable({ providedIn: 'root' })
export class ExternalInvitationsService {
  private readonly http = inject(HttpGenericService);

  /** Pending invitations of the caller; nothing is asked while `enabled` is false. */
  pending(enabled: Signal<boolean>): HttpResourceRef<readonly ExternalInvitation[] | undefined> {
    return this.http.resource<readonly ExternalInvitation[]>(() =>
      enabled()
        ? { url: INVITATIONS_PATH, context: INVITATIONS_REQUEST_OPTIONS.context }
        : undefined,
    );
  }

  /** Courses the caller teaches, with their groups; nothing is asked while `enabled` is false. */
  managedCourses(enabled: Signal<boolean>): HttpResourceRef<readonly ManagedCourse[] | undefined> {
    return this.http.resource<readonly ManagedCourse[]>(() =>
      enabled()
        ? { url: `${INVITATIONS_PATH}/courses`, context: INVITATIONS_REQUEST_OPTIONS.context }
        : undefined,
    );
  }

  /** Accepts the invite of a course group; answers with the link to open. */
  accept(
    courseId: string,
    channel: ExternalInvitationChannel,
  ): Observable<ExternalInvitationAccepted> {
    return this.http.post<ExternalInvitationAccepted, Record<string, never>>(
      `${INVITATIONS_PATH}/${encodeURIComponent(courseId)}/${channel.toLowerCase()}/accept`,
      {},
      INVITATIONS_REQUEST_OPTIONS,
    );
  }

  /** Declines the invite of a course group. */
  decline(courseId: string, channel: ExternalInvitationChannel): Observable<void> {
    return this.http.post<void, Record<string, never>>(
      `${INVITATIONS_PATH}/${encodeURIComponent(courseId)}/${channel.toLowerCase()}/decline`,
      {},
      INVITATIONS_REQUEST_OPTIONS,
    );
  }
}
