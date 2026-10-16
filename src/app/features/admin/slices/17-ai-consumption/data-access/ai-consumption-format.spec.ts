import { describe, expect, it } from 'vitest';

import {
  CONSUMPTION_UUID_VISIBLE,
  abbreviateUuid,
  courseLabelOf,
  isProfessorSentinel,
  moneyOf,
} from './ai-consumption-format';

describe('courseLabelOf', () => {
  const COURSE_ID = '0776184b-0143-4e4b-bce9-f641ef660a16';
  const names = new Map([
    [COURSE_ID, 'Programación IV'],
    ['c1', 'Paradigmas de Programación'],
  ]);

  it('returns the resolved course name when present in the names map', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf(COURSE_ID, names)).toBe('Programación IV');
    expect(courseLabelOf('c1', names)).toBe('Paradigmas de Programación');
  });

  it('falls back to abbreviated uuid when not in the names map', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf(COURSE_ID)).toBe('0776184b…');
    expect(courseLabelOf(COURSE_ID, new Map())).toBe('0776184b…');
  });

  it('keeps short ids unchanged when not in names map', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf('abc', new Map())).toBe('abc');
  });

  it('returns Todos los cursos for the ALL sentinel (case-insensitive and trimmed)', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf('ALL')).toBe('Todos los cursos');
    expect(courseLabelOf('all', names)).toBe('Todos los cursos');
    expect(courseLabelOf('  All  ')).toBe('Todos los cursos');
  });

  it('returns empty string for empty or whitespace id', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf('')).toBe('');
    expect(courseLabelOf('   ')).toBe('');
  });

  it('trims whitespace before looking up name', () => {
    // GIVEN / WHEN / THEN
    expect(courseLabelOf(`  ${COURSE_ID}  `, names)).toBe('Programación IV');
  });
});

describe('moneyOf', () => {
  it('formats usd money with the given locale', () => {
    // GIVEN / WHEN / THEN
    const formattedEs = moneyOf('1234.5000', 'es-AR');
    expect(formattedEs).toContain('1.234,50');
  });
});

describe('isProfessorSentinel', () => {
  it('identifies 0.0000 as the professor sentinel', () => {
    // GIVEN / WHEN / THEN
    expect(isProfessorSentinel('0.0000')).toBe(true);
    expect(isProfessorSentinel('0.0001')).toBe(false);
  });
});

describe('abbreviateUuid', () => {
  it('uses CONSUMPTION_UUID_VISIBLE by default', () => {
    // GIVEN / WHEN / THEN
    const id = '0776184b-0143-4e4b-bce9-f641ef660a16';
    expect(abbreviateUuid(id)).toBe(`${id.slice(0, CONSUMPTION_UUID_VISIBLE)}…`);
  });
});
