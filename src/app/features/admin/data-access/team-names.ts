/**
 * Name of each team (Tema) of the platform as the Backoffice screens show it, keyed by its code
 * (`sourceTeam`). One map for every screen (the data monitor, the report builder, the home), so a
 * team is never named two ways. Internal codes (T03, Tema 03) never reach the screen.
 */
export const TEAM_NAMES: Readonly<Partial<Record<string, string>>> = {
  T01: 'Usuarios',
  T02: 'Cursos',
  T03: 'Desafíos',
  T05: 'Prácticos',
  T07: 'Evaluación con IA',
  T08: 'Banco',
  T10: 'Roadmap',
  T12: 'Backoffice',
};

/**
 * Name of a team, or undefined for a code with no name yet. Only the map's own entries count, so a
 * code named like a prototype member (`toString`) has none.
 */
export function knownTeamName(code: string): string | undefined {
  return Object.hasOwn(TEAM_NAMES, code) ? TEAM_NAMES[code] : undefined;
}

/** Name of a team, or its code as the backend sent it when it has no name yet. */
export function teamName(code: string): string {
  return knownTeamName(code) ?? code;
}
