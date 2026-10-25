import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { Observable, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http';
import {
  Conversation,
  DirectoryPerson,
  OpenConversationRequest,
  ParticipantRole,
} from './chat.models';
import { DirectoryUser } from './admin-support.models';
import { PlatformDirectoryService } from './platform-directory.service';

/** Chat conversations endpoint (get-or-create). */
const CONVERSATIONS_ENDPOINT = '/notifications/chat/conversations';

const PARTICIPANT_ROLES: readonly ParticipantRole[] = ['STUDENT', 'PROFESSOR', 'ADMIN', 'GESTOR'];

/** The chat role of a directory account, or null when the chat does not know it. */
function participantRole(role: string): ParticipantRole | null {
  const normalized = role.trim().toUpperCase();
  return PARTICIPANT_ROLES.find(known => known === normalized) ?? null;
}

/**
 * Data access for the admin support console (HU3/5 T08).
 *
 * The global directory is read from users-service (`GET /api/users`) because the
 * chat-side admin search endpoint does not exist yet; the list is filtered in
 * the client. Opening the room uses the shared conversations endpoint: the backend
 * reads `actor`, `peer` and `course`, and `reason` only for an admin room.
 */
@Injectable({ providedIn: 'root' })
export class AdminSupportService {
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);

  private readonly platformDirectory = inject(PlatformDirectoryService);
  private directoryReads = 0;

  /**
   * The full platform directory, shared with the chat panel; the console filters it in the
   * client. The first read reuses the shared one, and `reload()` always reads again.
   */
  readonly directory = rxResource({
    stream: () => this.platformDirectory.users({ refresh: this.directoryReads++ > 0 }),
  });

  readonly adminId = computed(() => this.auth.currentUser()?.id ?? null);

  /** Opens (get-or-create) the support room between the admin and one user. */
  openSupportConversation(recipient: DirectoryUser, reason: string): Observable<Conversation> {
    const adminId = this.adminId();
    if (!adminId) {
      return throwError(() => new Error('No authenticated admin'));
    }
    const peerRole = participantRole(recipient.role);
    if (!peerRole) {
      return throwError(() => new Error(`Unsupported chat role: ${recipient.role}`));
    }

    const actor: DirectoryPerson = { id: adminId, role: 'ADMIN' };
    const peer: DirectoryPerson = { id: recipient.id, role: peerRole };
    const request: OpenConversationRequest = { actor, peer, course: null, reason };
    return this.http.post<Conversation, OpenConversationRequest>(CONVERSATIONS_ENDPOINT, request);
  }
}
