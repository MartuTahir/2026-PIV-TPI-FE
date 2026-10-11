/**
 * Payload for POST /api/notifications/docente/desafios/{desafioId}/publish (tpi-notifications,
 * Tema 11). Wire format is camelCase, verbatim — the backend is camelCase-native,
 * so requests must be sent with `SKIP_CASE_CONVERSION`.
 */
export interface PublishDesafioRequest {
  /** UUID of the authenticated docente; the caller must match this id or the backend returns 403. */
  docenteId: string;
  /** UUID of the course cohort ("comisión") whose validated students get notified. */
  comisionId: string;
  /** Challenge title, 1-150 chars. */
  title: string;
  /** ISO-8601 instant string. */
  dueDate: string;
  /** Docente's personalized notification text, sanitized to plain text, max 300 chars. */
  customNotificationText?: string;
  /** UUIDs of the students to notify; the backend requires at least one. */
  studentUserIds: string[];
}

/** Response returned by the publish endpoint on success (200 OK). */
export interface PublishDesafioResponse {
  eventId: string;
  notifiedCount: number;
}
