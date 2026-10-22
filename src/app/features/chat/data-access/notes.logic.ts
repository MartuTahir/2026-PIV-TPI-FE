import { HttpErrorResponse } from '@angular/common/http';

import { ApiError } from '../../../core/models/problem-details.model';
import { EphemeralNote, NoteIdentity, NotePerson, NotesSnapshot, NoteTile } from './notes.models';

export const NOTES_PEER_LIMIT = 20;
export const NOTES_TEXT_LIMIT = 80;

export function reconcileNotes(
  current: NotesSnapshot,
  incoming: readonly EphemeralNote[],
  readRevision: number,
  ownerId: string,
): NotesSnapshot {
  const notes =
    readRevision < current.ownRevision
      ? [
          ...current.notes.filter(note => note.authorId === ownerId),
          ...incoming.filter(note => note.authorId !== ownerId),
        ]
      : incoming;
  return { notes, ownRevision: current.ownRevision };
}

export function liveNotes(notes: readonly EphemeralNote[], now: number): readonly EphemeralNote[] {
  return notes.filter(note => Date.parse(note.expiresAt) > now);
}

export function isNoteUuid(value: string | null | undefined): value is string {
  return !!value && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
}

/** Candidate hints only. Users independently authorizes every requested person. */
export function noteCandidates(people: readonly NotePerson[], ownerId: string): readonly string[] {
  return [
    ...new Set(
      people
        .filter(
          person =>
            person.userId.toLowerCase() !== ownerId.toLowerCase() &&
            isNoteUuid(person.userId) &&
            (person.role === 'STUDENT' || person.role === 'PROFESSOR'),
        )
        .map(person => person.userId.toLowerCase()),
    ),
  ];
}

export function noteTiles(
  notes: readonly EphemeralNote[],
  owner: NoteIdentity,
  people: readonly NotePerson[],
  unknownName: string,
): readonly NoteTile[] {
  return [
    {
      authorId: owner.id,
      name: `${owner.firstName} ${owner.lastName}`.trim() || unknownName,
      avatarUrl: owner.avatarUrl?.trim() ? owner.avatarUrl.trim() : undefined,
      own: true,
      note: notes.find(note => note.authorId === owner.id) ?? null,
    },
    ...notes
      .filter(note => note.authorId !== owner.id)
      .map(note => {
        const name = people.find(person => person.userId === note.authorId)?.name.trim();
        return {
          authorId: note.authorId,
          name: name && name !== note.authorId ? name : unknownName,
          own: false,
          note,
        };
      }),
  ];
}

export function notesProblemKey(error: unknown): string {
  const problem: unknown =
    error instanceof ApiError
      ? error.problem
      : error instanceof HttpErrorResponse
        ? error.error
        : null;
  const type =
    problem && typeof problem === 'object' && 'type' in problem && typeof problem.type === 'string'
      ? problem.type.split('/').pop()
      : null;
  let key: string;
  switch (type) {
    case 'notes-unavailable':
    case 'service-unavailable':
      key = 'unavailable';
      break;
    case 'too-many-attempts':
      key = 'rateLimited';
      break;
    case 'access-denied':
    case 'invalid-audience':
      key = 'forbidden';
      break;
    case 'validation':
    case 'validation-failed':
      key = 'validation';
      break;
    case 'pending-account':
    case 'password-change-required':
    case 'onboarding-pending':
    case 'terms-pending':
    case 'not-authenticated':
    case 'session-closed':
    case 'session-superseded':
      key = 'account';
      break;
    default:
      key = 'generic';
  }
  return `chat.notes.errors.${key}`;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function noteLength(text: string): number {
  return [...graphemes.segment(text.trim())].length;
}

/** Client guidance mirrors the backend; the backend remains authoritative. */
export function validNoteText(text: string): boolean {
  return (
    text.length <= 4096 &&
    noteLength(text) <= NOTES_TEXT_LIMIT &&
    /[^\s\p{Cf}\p{Cc}]/u.test(text) &&
    !/<\s*[/!?a-zA-Z][^>]*>/u.test(text) &&
    !/[\p{Cc}\p{Cs}]/u.test(text.trim())
  );
}
