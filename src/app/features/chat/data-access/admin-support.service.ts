import { computed, inject, Injectable } from '@angular/core';

import { Observable, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { HttpGenericService } from '../../../core/http';
import { Conversation, ConversationOffer, DirectoryPerson } from './chat.models';
import { DirectoryUser, OpenSupportConversationRequest } from './admin-support.models';

/** Platform directory of users-service, routed by the Gateway under `/api/users`. */
const DIRECTORY_ENDPOINT = '/users';

/** Chat conversations endpoint (get-or-create). */
const CONVERSATIONS_ENDPOINT = '/notifications/chat/conversations';

/**
 * Data access for the admin support console (HU3/5 T08).
 *
 * The global directory is read from users-service (`GET /api/users`) because the
 * chat-side admin search endpoint does not exist yet; the list is filtered in
 * the client. Opening the room uses the shared conversations endpoint with a
 * support-specific payload that carries the `reason`.
 */
@Injectable({ providedIn: 'root' })
export class AdminSupportService {
  private readonly http = inject(HttpGenericService);
  private readonly auth = inject(AuthService);

  /** The full platform directory; the console filters it in the client. */
  readonly directory = this.http.resource<DirectoryUser[]>(() => ({ url: DIRECTORY_ENDPOINT }));

  readonly adminId = computed(() => this.auth.currentUser()?.id ?? null);

  /** Opens (get-or-create) the support room between the admin and one user. */
  openSupportConversation(recipientId: string, reason: string): Observable<Conversation> {
    const adminId = this.adminId();
    if (!adminId) {
      return throwError(() => new Error('No authenticated admin'));
    }

    const actor: DirectoryPerson = { id: adminId, role: 'ADMIN' };
    const offer: ConversationOffer = {
      kind: 'ADMIN_DIRECT',
      courseId: null,
      peerId: recipientId,
      access: 'OPEN',
    };
    const request: OpenSupportConversationRequest = { actor, offer, reason };
    return this.http.post<Conversation, OpenSupportConversationRequest>(
      CONVERSATIONS_ENDPOINT,
      request,
    );
  }
}
