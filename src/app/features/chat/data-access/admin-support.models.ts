import { ConversationOffer, DirectoryPerson } from './chat.models';

/**
 * One account of the platform directory, as `GET /api/users` returns it
 * (users-service, snake_case on the wire; the interceptor turns it camelCase).
 */
export interface DirectoryUser {
  readonly id: string;
  readonly firstNames: string;
  readonly lastNames: string;
  readonly email: string;
  readonly role: string;
  readonly legajo?: string;
}

/**
 * Body of `POST /api/notifications/chat/conversations` for an admin support room.
 *
 * The support flow has its own payload so the student-teacher opening stays
 * untouched: `reason` (max 100 chars) is only meaningful for `ADMIN_DIRECT`.
 */
export interface OpenSupportConversationRequest {
  readonly actor: DirectoryPerson;
  readonly offer: ConversationOffer;
  readonly reason: string;
}
