/**
 * Chat room returned by `GET /api/chat/rooms` (tpi-notifications chat module).
 * Wire format is camelCase-native.
 */
export interface ChatRoom {
  id: string;
  name: string;
}

/**
 * Payload accepted by `POST /api/chat/messages`.
 * `blocked` is filled by the backend after moderation.
 */
export interface ChatMessageDto {
  roomId: string;
  authorId: string;
  body: string;
  blocked: boolean;
}

/** Client payload for sending a message. Moderation is decided by the backend. */
export interface SendChatMessageRequest {
  roomId: string;
  authorId: string;
  body: string;
}
