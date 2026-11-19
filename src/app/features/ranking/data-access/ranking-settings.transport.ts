import type { RankingOrder } from './ranking.models';

export type RankingField = 'NAME' | 'LEVEL' | 'XP' | 'BADGES' | 'PERCENTILE' | 'STATE';

export interface RankingSettings {
  visibility: 'COMPACT' | 'FULL';
  order: RankingOrder;
  compactHiddenFields: RankingField[];
  fullHiddenFields: RankingField[];
}

/** The HTTP interceptor has already converted the backend's snake_case response. */
export function normalizeRankingSettings(
  settings: Partial<RankingSettings> & Pick<RankingSettings, 'visibility' | 'order'>,
): RankingSettings {
  return {
    visibility: settings.visibility,
    order: settings.order,
    compactHiddenFields: settings.compactHiddenFields ?? [],
    fullHiddenFields: settings.fullHiddenFields ?? [],
  };
}

export function sameRankingSettings(left: RankingSettings, right: RankingSettings): boolean {
  const sameFields = (a: RankingField[], b: RankingField[]) =>
    a.length === b.length && a.every(field => b.includes(field));
  return (
    left.visibility === right.visibility &&
    left.order === right.order &&
    sameFields(left.compactHiddenFields, right.compactHiddenFields) &&
    sameFields(left.fullHiddenFields, right.fullHiddenFields)
  );
}
