import { consecutiveCourseRows } from '../../../ranking/domain/ranking.rules';
import { anonymousAlias } from '../../../ranking/domain/anonymous-alias';
import type { LangCode } from '../../../../core/i18n/i18n.models';
import type { RankingView } from '../../../ranking/data-access/ranking.models';

export interface MenuStanding {
  position: number;
  label: string;
  points: number | null;
  own: boolean;
  sourceIndex?: number;
  /** The source cannot identify which tied anonymous row belongs to the student. */
  detachedOwn?: boolean;
}

/** Use the full page's course order and anonymity; identify only the signed-in student's row. */
export function menuRankingRows(
  view: RankingView,
  courseId = '',
  lang: LangCode = 'es',
): MenuStanding[] {
  const points = (row: { xpTotal: number; avgScore?: number | null }): number | null =>
    view.rankingOrder === 'SCORE' ? (row.avgScore ?? null) : row.xpTotal;
  if (view.role === 'TEACHER') {
    return consecutiveCourseRows(view.rows, view.totalEnrolled)
      .slice(0, 10)
      .map(({ row, place, sourceIndex }) => ({
        position: place,
        sourceIndex,
        label: (row.name + ' ' + row.lastName).trim(),
        points: points(row),
        own: false,
      }));
  }
  if (view.list?.length) {
    const ordered = consecutiveCourseRows(view.list, view.totalEnrolled);
    let ownIndex = view.me?.studentId
      ? view.list.findIndex(row => 'studentId' in row && row.studentId === view.me?.studentId)
      : -1;
    // A position is a safe fallback only when exactly one anonymous row has it.
    if (ownIndex < 0 && view.me) {
      const matches = view.list
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => row.position === view.me?.position);
      if (matches.length === 1 && !('studentId' in matches[0].row && matches[0].row.studentId))
        ownIndex = matches[0].index;
    }
    const selected = ordered.slice(0, 10);
    const ownEntry = ordered.find(entry => entry.sourceIndex === ownIndex);
    if (ownEntry && ownEntry.place > 10) selected.push(ownEntry);
    const rows: MenuStanding[] = selected.map(({ row, place, sourceIndex }) => ({
      position: place,
      sourceIndex,
      points: points(row),
      own: sourceIndex === ownIndex,
      label:
        sourceIndex === ownIndex && view.me
          ? (view.me.name + ' ' + view.me.lastName).trim()
          : ((courseId ? anonymousAlias(courseId, sourceIndex + 1, lang) : null) ??
            ('pseudonym' in row ? row.pseudonym : '#' + place)),
    }));
    if (view.me && ownIndex < 0)
      rows.push({
        position: view.me.position,
        points: points(view.me),
        label: (view.me.name + ' ' + view.me.lastName).trim(),
        own: true,
        detachedOwn: true,
      });
    return rows;
  }
  // Merge the complete role-filtered list with the podium without inventing missing positions.
  const aliases = new Map(
    (view.list ?? []).map((row, index) => [
      row.position,
      courseId ? anonymousAlias(courseId, index + 1, lang) : null,
    ]),
  );
  const anonymous = new Map(view.top3.map(row => [row.position, row]));
  const standings = new Map<number, MenuStanding>();
  for (const row of view.list ?? []) {
    if (row.position <= 10)
      standings.set(row.position, {
        position: row.position,
        label:
          aliases.get(row.position) ?? anonymous.get(row.position)?.pseudonym ?? '#' + row.position,
        points: points(row),
        own: false,
      });
  }
  for (const row of view.top3)
    standings.set(row.position, {
      position: row.position,
      label:
        aliases.get(row.position) ??
        (courseId ? anonymousAlias(courseId, row.position, lang) : null) ??
        (row.pseudonym || '#' + row.position),
      points: points(row),
      own: false,
    });
  const rows: MenuStanding[] = [...standings.values()].sort((a, b) => a.position - b.position);
  if (view.me) {
    const own = {
      position: view.me.position,
      label: `${view.me.name} ${view.me.lastName}`.trim(),
      points: points(view.me),
      own: true,
    };
    const index = rows.findIndex(row => row.position === own.position);
    if (index >= 0) rows[index] = own;
    else rows.push(own);
  }
  return rows;
}
