import { computed, inject, Injectable } from '@angular/core';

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

/** Platform directory of users-service, routed by the Gateway under `/api/users`. */
const DIRECTORY_ENDPOINT = '/users';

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

  /** The full platform directory; the console filters it in the client. */
  readonly directory = this.http.resource<DirectoryUser[]>(() => ({ url: DIRECTORY_ENDPOINT }));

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
