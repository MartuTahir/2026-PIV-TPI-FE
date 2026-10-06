import { ArcadeTone, GenericSelectOption } from '@2026-p4-fe/ui';

/**
 * Wire contract of the professor's invitation panel, owned by the Courses
 * service (`/api/course/course-cohorts/{id}/invitations/*` and the roster
 * `students` list with its `invitationStatus` filter).
 *
 * Everything is camelCase in TypeScript; the `caseConverterInterceptor`
 * translates the snake_case DTOs of the service on the wire.
 */

/** Where the invitation of a roster entry stands (Courses is the owner). */
export type InvitationStatus =
  | 'NOT_INVITED'
  | 'PENDING_SEND'
  | 'QUEUED'
  | 'SENT'
  | 'FAILED'
  | 'BOUNCED'
  | 'REGISTERED'
  | 'ENROLLED'
  | 'LOCKED'
  | 'SKIPPED';

/** How users-service classified the account behind the invited email. */
export type InvitationKind = 'EXISTING' | 'NEW' | 'RESUME';

/** Roster row with its invitation state, as returned by the students list. */
export interface InvitationRosterEntry {
  id: string;
  studentNumber?: string | null;
  institutionalEmail: string;
  firstName?: string | null;
  lastName?: string | null;
  invitationStatus?: InvitationStatus | null;
  invitationKind?: InvitationKind | null;
  skipReason?: string | null;
  invitedAt?: string | null;
  lastSentAt?: string | null;
  linkExpiresAt?: string | null;
  linkExpired?: boolean | null;
  registeredAt?: string | null;
  bouncedAt?: string | null;
  bounceReason?: string | null;
  sendAttempts?: number | null;
}

/** Spring Page shape of the invitation-annotated roster. */
export interface InvitationRosterPageResponse {
  content: InvitationRosterEntry[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Counters of the panel (`GET .../invitations/summary`). */
export interface InvitationSummary {
  total: number;
  counts: Record<string, number>;
  expiredCount: number;
  registrationAlertDays: number | null;
  unfinishedAfterAlertDays: number;
}

/** One entry of the "did not reach the student" report. */
export interface InvitationReportRow {
  rosterEntryId: string;
  institutionalEmail: string;
  invitationStatus?: InvitationStatus | null;
  reason?: string | null;
  failedAt?: string | null;
  sendAttempts?: number | null;
}

/** Report payload (`GET .../invitations/report`). */
export interface InvitationReport {
  total: number;
  content: InvitationReportRow[];
}

/** Entry of `POST .../invitations/resend` that could not be invited again. */
export interface RejectedInvitation {
  rosterEntryId: string;
  invitationStatus?: InvitationStatus | null;
  reason?: string | null;
}

/** Answer of `POST .../invitations/resend`. */
export interface ResendInvitationsResponse {
  resent: number;
  rejected: RejectedInvitation[];
}

/** Answer of `POST .../invitations/send`. */
export interface SendInvitationsResponse {
  invited: number;
}

/** Human label of every invitation status. `FAILED`/`BOUNCED` read "no entregada" until real bounces exist. */
export const INVITATION_STATUS_LABELS: Readonly<Record<InvitationStatus, string>> = {
  NOT_INVITED: 'Sin invitar',
  PENDING_SEND: 'Pendiente de envío',
  QUEUED: 'En cola',
  SENT: 'Enviada',
  FAILED: 'No entregada',
  BOUNCED: 'No entregada',
  REGISTERED: 'Registrada',
  ENROLLED: 'Matriculada',
  LOCKED: 'Bloqueada',
  SKIPPED: 'Omitida',
};

/** Badge tone used for each invitation status. */
export const INVITATION_STATUS_TONES: Readonly<Record<InvitationStatus, ArcadeTone>> = {
  NOT_INVITED: 'neutral',
  PENDING_SEND: 'gold',
  QUEUED: 'gold',
  SENT: 'cyan',
  FAILED: 'red',
  BOUNCED: 'red',
  REGISTERED: 'green',
  ENROLLED: 'green',
  LOCKED: 'magenta',
  SKIPPED: 'neutral',
};

/** Human label of the account classification answered by users-service. */
export const INVITATION_KIND_LABELS: Readonly<Record<InvitationKind, string>> = {
  NEW: 'Cuenta nueva',
  EXISTING: 'Cuenta existente',
  RESUME: 'Registro pendiente',
};

/** Statuses accepted by `resend`; anything else is rejected by the backend. */
export const RESENDABLE_INVITATION_STATUSES: readonly InvitationStatus[] = [
  'SENT',
  'FAILED',
  'BOUNCED',
  'QUEUED',
  'LOCKED',
];

/** Minutes a queued row may wait before the panel calls it unconfirmed. */
export const STALE_QUEUE_MINUTES = 15;

/** Ordered statuses shown in the filter, `ALL` included first. */
export const INVITATION_STATUS_FILTER_OPTIONS: GenericSelectOption[] = [
  { value: 'ALL', label: 'Todos los estados' },
  ...(
    [
      'NOT_INVITED',
      'PENDING_SEND',
      'QUEUED',
      'SENT',
      'FAILED',
      'BOUNCED',
      'REGISTERED',
      'ENROLLED',
      'LOCKED',
      'SKIPPED',
    ] as InvitationStatus[]
  ).map(status => ({ value: status, label: INVITATION_STATUS_LABELS[status] })),
];

const RELATIVE_TIME = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' });

/** "hace 3 días" / "hace 5 minutos" for an ISO instant, or an empty string. */
export function timeAgo(value: string | null | undefined, now: number = Date.now()): string {
  if (!value) return '';
  const time = Date.parse(value);
  if (Number.isNaN(time)) return '';
  const seconds = Math.round((time - now) / 1000);
  const absolute = Math.abs(seconds);
  if (absolute < 60) return RELATIVE_TIME.format(Math.round(seconds), 'second');
  if (absolute < 3600) return RELATIVE_TIME.format(Math.round(seconds / 60), 'minute');
  if (absolute < 86_400) return RELATIVE_TIME.format(Math.round(seconds / 3600), 'hour');
  return RELATIVE_TIME.format(Math.round(seconds / 86_400), 'day');
}

/** Whether the entry may be invited again, per the backend rule. */
export function canResendInvitation(entry: InvitationRosterEntry): boolean {
  return RESENDABLE_INVITATION_STATUSES.includes(entry.invitationStatus ?? 'NOT_INVITED');
}

/**
 * "Enviado hace X" column. A queued row older than {@link STALE_QUEUE_MINUTES}
 * is shown as "sin confirmación de envío": Notificaciones has not reported a
 * result yet, so the panel cannot claim it was delivered.
 */
export function invitationSentLabel(
  entry: InvitationRosterEntry,
  now: number = Date.now(),
): string {
  const status = entry.invitationStatus;
  const queuedAt = entry.invitedAt ?? entry.lastSentAt;
  if (status === 'QUEUED' || status === 'PENDING_SEND') {
    const queuedTime = queuedAt ? Date.parse(queuedAt) : Number.NaN;
    if (Number.isNaN(queuedTime) || now - queuedTime > STALE_QUEUE_MINUTES * 60_000) {
      return 'Sin confirmación de envío';
    }
  }
  return timeAgo(entry.lastSentAt ?? entry.invitedAt, now) || '—';
}

/** Full name of the entry, or a placeholder when the roster carried no names. */
export function invitationEntryName(entry: InvitationRosterEntry): string {
  const name = `${entry.firstName ?? ''} ${entry.lastName ?? ''}`.trim();
  return name || '—';
}

/** Number of rows in a status, defaulting to zero for missing counters. */
export function statusCount(
  summary: InvitationSummary | undefined,
  status: InvitationStatus,
): number {
  return summary?.counts?.[status] ?? 0;
}
