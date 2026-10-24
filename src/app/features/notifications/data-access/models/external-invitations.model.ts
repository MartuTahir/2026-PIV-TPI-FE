import type { ExternalGroupView } from '../external-groups.model';

/** Course group a student is invited to; each one is answered on its own. */
export type ExternalInvitationChannel = 'TELEGRAM' | 'DISCORD';

/** An invite to a course group the student has not answered yet (wire shape, snake_case). */
export interface ExternalInvitation {
  readonly course_id: string;
  readonly course_name: string | null;
  readonly channel: ExternalInvitationChannel;
  readonly invite_url: string;
  readonly invited_at: string | null;
}

/** Answer to accepting an invite: the link to open. */
export interface ExternalInvitationAccepted {
  readonly invite_url: string;
}

/** A course the professor teaches, with the state of its groups. */
export interface ManagedCourse {
  readonly course_id: string;
  readonly course_name: string | null;
  readonly groups: ExternalGroupView;
}

/** Stable key of one invitation in a list. */
export function invitationKey(invitation: ExternalInvitation): string {
  return `${invitation.course_id}:${invitation.channel}`;
}
