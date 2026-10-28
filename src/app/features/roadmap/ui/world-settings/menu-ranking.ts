import { anonymousAlias } from '../../../ranking/domain/anonymous-alias';
import type { LangCode } from '../../../../core/i18n/i18n.models';
import type { RankingView } from '../../../ranking/data-access/ranking.models';

export interface MenuStanding {
  position: number;
  label: string;
  points: number | null;
  own: boolean;
  sourceIndex?: number;
}

/** Keep the server's positions and anonymity; only the signed-in student's own row is identified. */
export function menuRankingRows(
  view: RankingView,
  courseId = '',
  lang: LangCode = 'es',
): MenuStanding[] {
  const points = (row: { xpTotal: number; avgScore?: number | null }): number | null =>
    view.rankingOrder === 'SCORE' ? (row.avgScore ?? null) : row.xpTotal;
  if (view.role === 'TEACHER') {
    return view.rows
      .filter(row => row.position <= 10)
      .slice(0, 10)
      .map(row => ({
        position: row.position,
        label: `${row.name} ${row.lastName}`.trim(),
        points: points(row),
        own: false,
      }));
  }
  // The full page numbers tied backend positions consecutively in list order.
  if (view.list?.length) {
    const ownIndex = view.list.findIndex(
      row => 'studentId' in row && !!row.studentId && row.studentId === view.me?.studentId,
    );
    const realRows = view.list.slice(0, 10).map((row, index): MenuStanding => ({
      position: index + 1,
      sourceIndex: index,
      points: points(row),
      own: index === ownIndex,
      label:
        index === ownIndex && view.me
          ? (view.me.name + ' ' + view.me.lastName).trim()
          : ((courseId ? anonymousAlias(courseId, index + 1, lang) : null) ??
            ('pseudonym' in row ? row.pseudonym : '#' + (index + 1))),
    }));
    if (view.me && ownIndex >= 10)
      realRows.push({
        position: ownIndex + 1,
        sourceIndex: ownIndex,
        points: points(view.me),
        own: true,
        label: (view.me.name + ' ' + view.me.lastName).trim(),
      });
    if (view.me && ownIndex < 0) {
      const index = realRows.findIndex(row => row.position === view.me?.position);
      if (index >= 0)
        realRows[index] = {
          ...realRows[index],
          own: true,
          label: (view.me.name + ' ' + view.me.lastName).trim(),
        };
    }
    return realRows;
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
