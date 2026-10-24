import type { HttpResourceRef } from '@angular/common/http';
import { Injectable, type Signal, inject } from '@angular/core';

import type { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import type {
  ExternalInvitation,
  ExternalInvitationAccepted,
  ExternalInvitationChannel,
  ManagedCourse,
} from '../models/external-invitations.model';

const INVITATIONS_PATH = '/notifications/external-invitations';

/**
 * Invitation centre: pending course-group invites for a student, and the courses whose
 * groups a professor manages.
 */
@Injectable({ providedIn: 'root' })
export class ExternalInvitationsService {
  private readonly http = inject(HttpGenericService);

  /** Pending invitations of the caller; nothing is asked while `enabled` is false. */
  pending(enabled: Signal<boolean>): HttpResourceRef<readonly ExternalInvitation[] | undefined> {
    return this.http.resource<readonly ExternalInvitation[]>(() =>
      enabled() ? INVITATIONS_PATH : undefined,
    );
  }

  /** Courses the caller teaches, with their groups; nothing is asked while `enabled` is false. */
  managedCourses(enabled: Signal<boolean>): HttpResourceRef<readonly ManagedCourse[] | undefined> {
    return this.http.resource<readonly ManagedCourse[]>(() =>
      enabled() ? `${INVITATIONS_PATH}/courses` : undefined,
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
    );
  }

  /** Declines the invite of a course group. */
  decline(courseId: string, channel: ExternalInvitationChannel): Observable<void> {
    return this.http.post<void, Record<string, never>>(
      `${INVITATIONS_PATH}/${encodeURIComponent(courseId)}/${channel.toLowerCase()}/decline`,
      {},
    );
  }
}
