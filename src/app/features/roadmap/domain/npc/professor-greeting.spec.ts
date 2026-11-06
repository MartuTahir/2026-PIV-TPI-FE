import { describe, expect, it } from 'vitest';

import type { I18nPort } from '../../../../core/i18n';
import {
  customProfessorLines,
  defaultProfessorGreeting,
  isDefaultProfessorGreeting,
  localizedProfessorLines,
} from './professor-greeting';

/** Port that renders the Spanish dictionary, like a student reading in Spanish. */
const spanish = {
  t: (key: string, params?: Record<string, string | number>) =>
    key === 'courses.harbor.hud.defaultGreetingWithName'
      ? `Hola, soy ${params?.['name']}`
      : key === 'courses.harbor.hud.defaultGreeting'
        ? '¡Hola!'
        : key,
} as unknown as I18nPort;

describe('professor greeting', () => {
  it('recognises the default greeting stored in any language', () => {
    expect(isDefaultProfessorGreeting('Hello, I am Marta')).toBe(true);
    expect(isDefaultProfessorGreeting('Olá, eu sou Marta')).toBe(true);
    expect(isDefaultProfessorGreeting('Hola, soy Marta')).toBe(true);
    expect(isDefaultProfessorGreeting('Hello!')).toBe(true);
    expect(isDefaultProfessorGreeting('¡Hola!')).toBe(true);
    expect(isDefaultProfessorGreeting('Hola, ¿repasaste la unidad 2?')).toBe(false);
  });

  it('shows a default stored in English in the active language', () => {
    expect(localizedProfessorLines(spanish, ['Hello, I am Marta'], 'Marta')).toEqual([
      'Hola, soy Marta',
    ]);
  });

  it('keeps the lines the professor wrote', () => {
    const lines = ['Hello, I am Marta', 'Repasen recursión'];
    expect(customProfessorLines(lines)).toEqual(['Repasen recursión']);
    expect(localizedProfessorLines(spanish, lines, 'Marta')).toEqual([
      'Hola, soy Marta',
      'Repasen recursión',
    ]);
  });

  it('falls back to the default greeting with or without a name', () => {
    expect(localizedProfessorLines(spanish, [], '')).toEqual(['¡Hola!']);
    expect(defaultProfessorGreeting(spanish, ' Marta ')).toBe('Hola, soy Marta');
  });
});
