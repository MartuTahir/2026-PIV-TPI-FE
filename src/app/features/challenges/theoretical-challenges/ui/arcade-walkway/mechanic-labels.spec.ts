import { StudentQuestion } from '../../data-access/student-attempt.models';

import { MECHANIC_HINTS, MECHANIC_LABELS, mechanicOf } from './mechanic-labels';

describe('mechanic labels (HU74)', () => {
  const question = (type: string, payload: unknown): StudentQuestion => ({
    itemVersionId: 1,
    statement: '¿?',
    type,
    points: 0,
    payload,
  });

  it('names a true or false as doors (HU74 mechanics)', () => {
    expect(mechanicOf(question('TRUE_FALSE', {}))).toBe('DOORS');
    expect(MECHANIC_LABELS[mechanicOf(question('TRUE_FALSE', {}))]).toBe('Puertas');
  });

  it('names a missing word as the bridge', () => {
    const payload = { text: '___ y ___', gaps: [{ options: ['x'] }, { options: ['y', 'z'] }] };

    expect(mechanicOf(question('MISSING_WORD', payload))).toBe('BRIDGE');
    expect(MECHANIC_LABELS.BRIDGE).toBe('Puente');
  });

  it('names an ordering as the scrolls', () => {
    expect(mechanicOf(question('ORDERING', { items: ['a', 'b', 'c'] }))).toBe('SCROLLS');
    expect(MECHANIC_LABELS.SCROLLS).toBe('Pergaminos');
  });

  it('names a cloze as the blanks, and a calculated question as the calculator or the doors', () => {
    const cloze = {
      text: 'a ___ b ___',
      blanks: [
        { type: 'NUMERIC', payload: {} },
        { type: 'TRUE_FALSE', payload: {} },
      ],
    };

    expect(mechanicOf(question('CLOZE', cloze))).toBe('CLOZE');
    expect(MECHANIC_LABELS.CLOZE).toBe('Huecos');
    expect(mechanicOf(question('CALCULATED', { values: { b: 7 } }))).toBe('CALCULATOR');
    expect(mechanicOf(question('CALCULATED_SIMPLE', { values: { x: 4 } }))).toBe('CALCULATOR');
    expect(MECHANIC_LABELS[mechanicOf(question('CALCULATED', { values: {} }))]).toBe('Calculadora');
    expect(
      MECHANIC_LABELS[
        mechanicOf(question('CALCULATED_MULTIPLE_CHOICE', { values: {}, options: [1, 2] }))
      ],
    ).toBe('Puertas');
  });

  it('names a matching as the delivery', () => {
    expect(mechanicOf(question('MATCHING', { left: ['a', 'b'], right: ['x', 'y'] }))).toBe(
      'DELIVERY',
    );
    expect(MECHANIC_LABELS.DELIVERY).toBe('Reparto');
  });

  it('names a short answer as the typewriter', () => {
    expect(mechanicOf(question('SHORT_ANSWER', {}))).toBe('TYPEWRITER');
    expect(MECHANIC_LABELS.TYPEWRITER).toBe('Máquina de escribir');
  });

  it('names a numeric answer as the calculator', () => {
    expect(mechanicOf(question('NUMERIC', {}))).toBe('CALCULATOR');
    expect(MECHANIC_LABELS.CALCULATOR).toBe('Calculadora');
  });

  it('names an open answer as the lectern', () => {
    expect(mechanicOf(question('OPEN_ANSWER', {}))).toBe('LECTERN');
    expect(MECHANIC_LABELS.LECTERN).toBe('Atril');
  });

  it('keeps the dialog for a multiple choice with several correct answers', () => {
    const payload = { options: ['a', 'b'], multipleAnswers: true };

    expect(mechanicOf(question('MULTIPLE_CHOICE', payload))).toBe('DIALOG');
    expect(MECHANIC_LABELS.DIALOG).toBe('Diálogo');
  });

  it('explains every mechanic in its hint, the dialog included', () => {
    for (const key of Object.keys(MECHANIC_LABELS) as (keyof typeof MECHANIC_LABELS)[]) {
      expect(MECHANIC_HINTS[key]).toContain(MECHANIC_LABELS[key]);
    }
    expect(MECHANIC_HINTS.DIALOG).toContain('no entra en ninguna mecánica');
  });
});
