import type { CohortParticipant } from '../../courses/data-access/cohort-groups.models';
import { cohortParticipantName } from '../../courses/data-access/cohort-groups.models';
import type {
  ConversationKind,
  ConversationOffer,
  DirectoryCourse,
  DirectoryPerson,
  DirectoryRequest,
  OpenConversationRequest,
  ParticipantRole,
  RoomAccess,
} from './chat.models';

/** One person the course chat can open a direct room with. */
export interface CourseChatPerson {
  readonly userId: string;
  readonly name: string;
  readonly legajo: string | null;
  readonly role: ParticipantRole;
  readonly kind: ConversationKind;
  readonly access: RoomAccess;
}

/** Roster row before the chat directory decides who is reachable. */
export interface RosterPerson {
  readonly userId: string;
  readonly name: string;
  readonly legajo: string | null;
  readonly role: ParticipantRole;
}

/** Maps a platform or roster role onto the four roles the chat service deserializes. */
export function chatRole(role: string | null | undefined): ParticipantRole {
  if (role === 'STUDENT') return 'STUDENT';
  if (role === 'ADMIN') return 'ADMIN';
  if (role === 'GESTOR') return 'GESTOR';
  return 'PROFESSOR';
}

/** Maps a cohort status onto the phase the chat service stores. */
export function chatPhase(status: string | null | undefined): 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' {
  if (status === 'ARCHIVED') return 'ARCHIVED';
  if (status === 'INACTIVE' || status === 'DEACTIVATED') return 'INACTIVE';
  return 'ACTIVE';
}

/**
 * Turns a validated cohort participant into a chat roster row.
 * Pending or otherwise incomplete memberships are not chat participants yet.
 */
export function rosterPerson(participant: CohortParticipant): RosterPerson | null {
  if (participant.status && participant.status !== 'VALIDATED') return null;
  const userId = participant.userId?.trim();
  if (!userId) return null;
  const legajo = readLegajo(participant);
  return {
    userId,
    name: cohortParticipantName(participant),
    legajo,
    role: chatRole(participant.role),
  };
}

/** Course facts the directory and the open call need. The actor is included. */
export function courseSnapshot(
  courseId: string,
  phase: string,
  roster: readonly RosterPerson[],
  actor?: DirectoryPerson,
): DirectoryCourse {
  const studentIds = roster
    .filter(person => person.role === 'STUDENT')
    .map(person => person.userId);
  const teacherIds = roster
    .filter(person => person.role === 'PROFESSOR')
    .map(person => person.userId);
  if (actor?.role === 'STUDENT' && !studentIds.includes(actor.id)) studentIds.push(actor.id);
  if (actor?.role === 'PROFESSOR' && !teacherIds.includes(actor.id)) teacherIds.push(actor.id);
  return { id: courseId, phase, studentIds, teacherIds };
}

/** Directory query for the people already loaded from the course. */
export function directoryRequest(
  actor: DirectoryPerson,
  course: DirectoryCourse,
  roster: readonly RosterPerson[],
): DirectoryRequest {
  return {
    actor,
    people: roster.map(person => ({ id: person.userId, role: person.role })),
    courses: [course],
  };
}

/**
 * Classmates and the professor of this course.
 * A directory offer can hide someone or mark the room read-only. People the directory
 * omits stay visible: two students of the course, and that course's professor, can open a chat.
 */
export function courseChatPeople(
  actor: DirectoryPerson,
  roster: readonly RosterPerson[],
  offers: readonly ConversationOffer[],
  query: string,
): CourseChatPerson[] {
  const needle = query.trim().toLowerCase();
  const offerByPeer = new Map<string, ConversationOffer>();
  for (const offer of offers) {
    if (offer.peerId) offerByPeer.set(offer.peerId, offer);
  }
  const people: CourseChatPerson[] = [];

  for (const person of roster) {
    if (person.userId === actor.id) continue;
    const kind = coursePairKind(actor.role, person.role);
    if (!kind) continue;
    const offer = offerByPeer.get(person.userId);
    if (offer?.access === 'HIDDEN') continue;
    if (!matches(person.name, person.legajo, needle)) continue;
    people.push({
      userId: person.userId,
      name: person.name,
      legajo: person.legajo,
      role: person.role,
      kind: offer?.kind && offer.kind !== 'GROUP' ? offer.kind : kind,
      access: offer?.access ?? 'OPEN',
    });
  }

  return people;
}

function coursePairKind(actor: ParticipantRole, peer: ParticipantRole): ConversationKind | null {
  if (actor === 'STUDENT' && peer === 'STUDENT') return 'STUDENT_PAIR';
  if (
    (actor === 'STUDENT' && peer === 'PROFESSOR') ||
    (actor === 'PROFESSOR' && peer === 'STUDENT')
  ) {
    return 'STUDENT_TEACHER';
  }
  if (actor === 'PROFESSOR' && peer === 'PROFESSOR') return 'STAFF';
  return null;
}

/**
 * People the directory says the actor may see, with the name and legajo from the roster.
 * Hidden offers and the actor themselves stay out. The query matches name or legajo.
 */
export function visibleCoursePeople(
  offers: readonly ConversationOffer[],
  roster: readonly RosterPerson[],
  selfId: string,
  query: string,
): CourseChatPerson[] {
  const byId = new Map(roster.map(person => [person.userId, person]));
  const needle = query.trim().toLowerCase();
  const people: CourseChatPerson[] = [];

  for (const offer of offers) {
    if (!offer.peerId || offer.peerId === selfId || offer.access === 'HIDDEN') continue;
    const person = byId.get(offer.peerId);
    if (!person) continue;
    if (!matches(person.name, person.legajo, needle)) continue;
    people.push({
      userId: person.userId,
      name: person.name,
      legajo: person.legajo,
      role: person.role,
      kind: offer.kind,
      access: offer.access,
    });
  }

  return people;
}

/** Admin directory row, filtered by name or legajo. */
export function visibleAdminPeople(
  users: readonly {
    id: string;
    firstNames: string;
    lastNames: string;
    legajo?: string | null;
    role: string;
  }[],
  selfId: string,
  query: string,
): CourseChatPerson[] {
  const needle = query.trim().toLowerCase();
  return users
    .filter(user => user.id !== selfId)
    .map(user => ({
      userId: user.id,
      name: `${user.firstNames} ${user.lastNames}`.trim() || user.id,
      legajo: blankToNull(user.legajo),
      role: chatRole(user.role),
      kind: 'ADMIN_DIRECT' as const,
      access: 'OPEN' as const,
    }))
    .filter(person => matches(person.name, person.legajo, needle));
}

/** Longest motive the support room accepts. */
const SUPPORT_REASON_MAX = 100;

/**
 * Body that opens the direct room.
 * Admins are not bound to the course and must send a motive of contact.
 */
export function openPeopleRequest(
  actor: DirectoryPerson,
  person: CourseChatPerson,
  course: DirectoryCourse | null,
  reason?: string | null,
): OpenConversationRequest {
  const support = person.kind === 'ADMIN_DIRECT';
  const motive = reason?.trim().slice(0, SUPPORT_REASON_MAX) ?? '';
  return {
    actor,
    peer: { id: person.userId, role: person.role },
    course: support ? null : course,
    reason: support && motive ? motive : null,
  };
}

function matches(name: string, legajo: string | null, needle: string): boolean {
  if (!needle) return true;
  return name.toLowerCase().includes(needle) || (legajo ?? '').toLowerCase().includes(needle);
}

function readLegajo(participant: CohortParticipant): string | null {
  const record = participant as CohortParticipant & { legajo?: string | null };
  return blankToNull(record.legajo);
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed;
}
