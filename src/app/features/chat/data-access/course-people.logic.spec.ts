import { describe, expect, it } from 'vitest';

import type { CohortParticipant } from '../../courses/data-access/cohort-groups.models';
import {
  chatPhase,
  chatRole,
  courseChatPeople,
  courseSnapshot,
  openPeopleRequest,
  rosterPerson,
  visibleAdminPeople,
  visibleCoursePeople,
} from './course-people.logic';

function person(
  value: Omit<CohortParticipant, 'role'> & { role?: string; legajo?: string },
): ReturnType<typeof rosterPerson> {
  return rosterPerson(value as CohortParticipant);
}

describe('course people', () => {
  it('maps platform roles and course phases onto the chat contract', () => {
    expect(chatRole('PROFESSOR')).toBe('PROFESSOR');
    expect(chatRole('TEACHER')).toBe('PROFESSOR');
    expect(chatRole('GESTOR')).toBe('GESTOR');
    expect(chatRole('ADMIN')).toBe('ADMIN');
    expect(chatPhase('ARCHIVED')).toBe('ARCHIVED');
    expect(chatPhase('ACTIVE')).toBe('ACTIVE');
  });

  it('keeps the people the directory allows and filters by name or legajo', () => {
    const roster = [
      person({ userId: 'me', role: 'STUDENT', firstName: 'Yo' })!,
      person({ userId: 'ana', role: 'STUDENT', firstName: 'Ana', legajo: '100' })!,
      person({ userId: 'profe', role: 'TEACHER', firstName: 'Luis' })!,
    ];

    const visible = visibleCoursePeople(
      [
        { kind: 'STUDENT_PAIR', courseId: 'c-1', peerId: 'ana', access: 'OPEN' },
        { kind: 'STUDENT_TEACHER', courseId: 'c-1', peerId: 'profe', access: 'CLOSED' },
        { kind: 'STUDENT_PAIR', courseId: 'c-1', peerId: 'me', access: 'OPEN' },
        { kind: 'STAFF', courseId: 'c-1', peerId: 'hidden', access: 'HIDDEN' },
      ],
      roster,
      'me',
      '100',
    );

    expect(visible.map(person => person.userId)).toEqual(['ana']);
    expect(courseSnapshot('c-1', 'ACTIVE', roster).teacherIds).toEqual(['profe']);
  });

  it('lets two students and the course professor open a chat from the roster', () => {
    const roster = [
      person({ userId: 'bruno', role: 'STUDENT', firstName: 'Bruno' })!,
      person({ userId: 'sofia', role: 'STUDENT', firstName: 'Sofia' })!,
      person({ userId: 'profe', role: 'TEACHER', firstName: 'Luis' })!,
    ];

    const visible = courseChatPeople({ id: 'bruno', role: 'STUDENT' }, roster, [], '');

    expect(visible.map(person => [person.userId, person.kind])).toEqual([
      ['sofia', 'STUDENT_PAIR'],
      ['profe', 'STUDENT_TEACHER'],
    ]);
    expect(
      courseChatPeople({ id: 'profe', role: 'PROFESSOR' }, roster, [], '').map(
        person => person.userId,
      ),
    ).toEqual(['bruno', 'sofia']);
  });

  it('does not expose pending cohort memberships in the chat roster', () => {
    expect(
      rosterPerson({ userId: 'pending', role: 'STUDENT', status: 'PENDING', firstName: 'Pending' }),
    ).toBeNull();
    expect(
      rosterPerson({
        userId: 'student',
        role: 'STUDENT',
        status: 'VALIDATED',
        firstName: 'Student',
      }),
    ).toEqual({
      userId: 'student',
      name: 'Student',
      legajo: null,
      role: 'STUDENT',
    });
  });

  it('lets an admin search anyone and opens that room without a course', () => {
    const people = visibleAdminPeople(
      [
        { id: 'admin', firstNames: 'Ada', lastNames: 'Admin', role: 'ADMIN', legajo: '1' },
        { id: 'stu', firstNames: 'Ana', lastNames: 'Paz', role: 'STUDENT', legajo: '55221' },
      ],
      'admin',
      'paz',
    );

    expect(people).toEqual([
      {
        userId: 'stu',
        name: 'Ana Paz',
        legajo: '55221',
        role: 'STUDENT',
        kind: 'ADMIN_DIRECT',
        access: 'OPEN',
      },
    ]);
    expect(
      openPeopleRequest(
        { id: 'admin', role: 'ADMIN' },
        people[0],
        {
          id: 'c-1',
          phase: 'ACTIVE',
          studentIds: [],
          teacherIds: [],
        },
        '  Consulta de legajo  ',
      ),
    ).toEqual({
      actor: { id: 'admin', role: 'ADMIN' },
      peer: { id: 'stu', role: 'STUDENT' },
      course: null,
      reason: 'Consulta de legajo',
    });
  });
});
