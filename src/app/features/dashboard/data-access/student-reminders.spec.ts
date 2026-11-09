import { describe, expect, it } from 'vitest';

import { studentReminders } from './student-reminders';

const NOW = Date.parse('2026-11-02T12:00:00Z');
const base = { courseId: 'c', courseName: 'Base de Datos' };

describe('studentReminders', () => {
  it('adds no line without data', () => {
    expect(studentReminders(base, NOW)).toEqual([]);
  });

  it('puts the blocking survey first and keeps four lines at most', () => {
    const reminders = studentReminders(
      {
        ...base,
        survey: { subjectName: 'Redes' },
        auction: { endsAt: '2026-11-02T15:00:00Z', lot: { name: 'Cofre' } },
        goals: [{ title: 'Meta', status: 'OPEN', closesAt: '2026-11-03T12:00:00Z' }],
        attendanceFlagged: true,
        position: 1,
      },
      NOW,
    );
    expect(reminders.map(item => item.kind)).toEqual(['survey', 'auction', 'goal', 'attendance']);
  });

  it('ignores what closes too late, what already closed and goals that are not open', () => {
    const reminders = studentReminders(
      {
        ...base,
        auction: { endsAt: '2026-12-01T00:00:00Z' },
        goals: [
          { title: 'Pasada', status: 'OPEN', closesAt: '2026-11-01T00:00:00Z' },
          { title: 'Cerrada', status: 'FUNDED', closesAt: '2026-11-03T00:00:00Z' },
        ],
      },
      NOW,
    );
    expect(reminders).toEqual([]);
  });

  it('rounds the hours left up', () => {
    const [reminder] = studentReminders(
      { ...base, auction: { endsAt: '2026-11-02T14:30:00Z' } },
      NOW,
    );
    expect(reminder.params['hours']).toBe(3);
  });

  it('mentions the ranking only for a top position', () => {
    expect(studentReminders({ ...base, position: 3 }, NOW)).toHaveLength(1);
    expect(studentReminders({ ...base, position: 4 }, NOW)).toEqual([]);
  });
});
<<<<<<< HEAD
=======

describe('studentReminders with an auction end sent without offset', () => {
  it('counts the hours to the UTC deadline', () => {
    // 22:27Z to 02:42:26Z is 4 h 15 min, so 5 whole hours. Read as local (UTC-3) it said 8.
    const reminders = studentReminders(
      {
        ...base,
        auction: { endsAt: '2026-11-07T02:42:26.764754', lot: { name: 'Subasta piola' } },
      },
      Date.parse('2026-11-06T22:27:00Z'),
    );
    expect(reminders).toHaveLength(1);
    expect(reminders[0].params['hours']).toBe(5);
  });
});
>>>>>>> origin/develop
