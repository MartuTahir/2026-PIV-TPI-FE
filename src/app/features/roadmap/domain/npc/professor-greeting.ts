// What a course professor says in the 3D world. The default greeting used to be saved to the
// backend already translated ("Hello, I am Marta"), so a student reading in another language got
// the professor's line in the language the professor had when saving. Those stored defaults are
// recognised here and translated again into the active language.

import type { I18nPort } from '../../../../core/i18n';

/**
 * The default greetings as every dictionary (es, en, pt) renders them, with or without the
 * professor's name. Kept in sync with `courses.harbor.hud.defaultGreeting*` only to recognise
 * lines stored by older versions: what is shown always comes from the dictionary.
 */
// i18n-exempt: patterns that recognise stored legacy text, never displayed
const DEFAULT_GREETING = /^\s*(¡?hola!?|hello!?|olá!?)\s*$/i;
// i18n-exempt: patterns that recognise stored legacy text, never displayed
const DEFAULT_GREETING_WITH_NAME = /^\s*(hola, soy|hello, i am|olá, eu sou)\s+.+$/i;

/** Whether a stored line is just the default greeting, in any supported language. */
export function isDefaultProfessorGreeting(line: string): boolean {
  return DEFAULT_GREETING.test(line) || DEFAULT_GREETING_WITH_NAME.test(line);
}

/** The default greeting in the active language. */
export function defaultProfessorGreeting(i18n: I18nPort, professorName?: string | null): string {
  const name = professorName?.trim();
  return name
    ? i18n.t('courses.harbor.hud.defaultGreetingWithName', { name })
    : i18n.t('courses.harbor.hud.defaultGreeting');
}

/** The lines the professor wrote, without blanks nor stored default greetings. */
export function customProfessorLines(dialogues: readonly string[] | null | undefined): string[] {
  return (dialogues ?? []).filter(d => d.trim() !== '' && !isDefaultProfessorGreeting(d));
}

/**
 * The lines to show (or edit), with every stored default greeting translated into the active
 * language. Empty input gives just the default greeting.
 */
export function localizedProfessorLines(
  i18n: I18nPort,
  dialogues: readonly string[] | null | undefined,
  professorName?: string | null,
): string[] {
  const lines = (dialogues ?? [])
    .filter(d => d.trim() !== '')
    .map(d => (isDefaultProfessorGreeting(d) ? defaultProfessorGreeting(i18n, professorName) : d));
  return lines.length > 0 ? [...new Set(lines)] : [defaultProfessorGreeting(i18n, professorName)];
}
