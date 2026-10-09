import { CourseAccounting } from './accounting.models';

/**
 * PAR-09 level curve: accumulated XP needed to reach each level (index 0 = level 1),
 * as published in the Backoffice contract (CONTRATO_T10_BACKOFFICE).
 *
 * ponytail: copy of the default curve; read PAR-09 from Backoffice (or the level from
 * Roadmap) once a student is allowed to.
 */
export const LEVEL_CURVE: readonly number[] = [
  0, 500, 1200, 2200, 3500, 5200, 7300, 9800, 13000, 17000,
];

/** Level, XP inside it and XP it spans for an accumulated `totalXp`. */
export function levelFromXp(
  totalXp: number,
): Pick<CourseAccounting, 'totalXp' | 'level' | 'currentXp' | 'levelXp'> {
  const level = Math.max(LEVEL_CURVE.filter(required => totalXp >= required).length, 1);
  const start = LEVEL_CURVE[level - 1];
  const next = LEVEL_CURVE[level];
  const currentXp = Math.max(totalXp - start, 0);
  // The last level has no next threshold: its bar is drawn full.
  return {
    totalXp,
    level,
    currentXp,
    levelXp: next === undefined ? Math.max(currentXp, 1) : next - start,
  };
}
