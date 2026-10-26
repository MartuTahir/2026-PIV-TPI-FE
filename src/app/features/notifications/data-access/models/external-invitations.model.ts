import type { ExternalGroupView } from '../external-groups.model';

/** Course group a student is invited to; each one is answered on its own. */
export type ExternalInvitationChannel = 'TELEGRAM' | 'DISCORD';

/** An invite to a course group the student has not answered yet. */
export interface ExternalInvitation {
  readonly courseId: string;
  readonly courseName: string | null;
  readonly channel: ExternalInvitationChannel;
  readonly inviteUrl: string;
  readonly invitedAt: string | null;
}

/** Answer to accepting an invite: the link to open. */
export interface ExternalInvitationAccepted {
  readonly inviteUrl: string;
}

/** A course the professor teaches, with the state of its groups. */
export interface ManagedCourse {
  readonly courseId: string;
  readonly course_id?: string;
  readonly courseName: string | null;
  readonly course_name?: string | null;
  readonly groups: ExternalGroupView;
}

/** Stable key of one invitation in a list. */
export function invitationKey(invitation: ExternalInvitation): string {
  return `${invitation.courseId}:${invitation.channel}`;
}
