import { describe, expect, it } from 'vitest';
import { defaultAvatar } from '../../roadmap/data-access/avatar/avatar.models';
import { RankingRow } from '../data-access/ranking.models';
import {
  activeCutoffs,
  inRiskRegularity,
  isCandidatePromotion,
  positionGap,
  promotionChecklist,
  sortCohort,
  percentileOf,
  zoneOf,
} from './ranking.rules';

function row(over: Partial<RankingRow>): RankingRow {
  return {
    studentId: 'x',
    position: 0,
    name: 'N',
    lastName: 'A',
    fileNumber: '0',
    avatar: defaultAvatar('unspecified'),
    xpTotal: 1000,
    nodeLevel: 5,
    percentile: 0,
    zone: 'none',
    badges: 0,
    lives: 3,
    coins: 0,
    lostLives: 0,
    completedExercises: 0,
    mandatoryPassedPct: 100,
    ...over,
  };
}

describe('sortCohort', () => {
  it('sorts by XP descending and numbers the positions', () => {
    const r = sortCohort([
      row({ studentId: 'b', xpTotal: 500 }),
      row({ studentId: 'a', xpTotal: 900 }),
      row({ studentId: 'c', xpTotal: 100 }),
    ]);
    expect(r.map(f => f.studentId)).toEqual(['a', 'b', 'c']);
    expect(r.map(f => f.position)).toEqual([1, 2, 3]);
  });

  it('applies the RF-RNK-11 tiebreak cascade: +badges, −lost lives, +exercises', () => {
    const base = { xpTotal: 1000 };
    const byBadges = sortCohort([
      row({ studentId: 'pocas', ...base, badges: 2 }),
      row({ studentId: 'muchas', ...base, badges: 6 }),
    ]);
    expect(byBadges[0].studentId).toBe('muchas');

    const byLives = sortCohort([
      row({ studentId: 'perdio', ...base, badges: 3, lostLives: 2 }),
      row({ studentId: 'intacto', ...base, badges: 3, lostLives: 0 }),
    ]);
    expect(byLives[0].studentId).toBe('intacto');

    const byExercises = sortCohort([
      row({
        studentId: 'menos',
        ...base,
        badges: 3,
        lostLives: 1,
        completedExercises: 10,
      }),
      row({
        studentId: 'mas',
        ...base,
        badges: 3,
        lostLives: 1,
        completedExercises: 30,
      }),
    ]);
    expect(byExercises[0].studentId).toBe('mas');
  });

  it('then puts first who reached that XP first, to the second; never earned XP goes last', () => {
    const tied = { xpTotal: 1000, badges: 3, lostLives: 1, completedExercises: 10 };
    const r = sortCohort([
      row({ studentId: 'nunca', ...tied, xpReachedAt: null }),
      row({ studentId: 'tarde', ...tied, xpReachedAt: '2026-10-20T14:03:28.200Z' }),
      row({ studentId: 'antes', ...tied, xpReachedAt: '2026-10-20T14:03:27.900Z' }),
    ]);
    expect(r.map(x => x.studentId)).toEqual(['antes', 'tarde', 'nunca']);

    const sameSecond = sortCohort([
      row({ studentId: 'a', ...tied, xpReachedAt: '2026-10-20T14:03:27.900Z' }),
      row({ studentId: 'b', ...tied, xpReachedAt: '2026-10-20T14:03:27.100Z' }),
    ]);
    expect(sameSecond.map(x => x.studentId)).toEqual(['a', 'b']);
  });

  it('does not mutate the input array', () => {
    const entry = [row({ xpTotal: 1 }), row({ xpTotal: 2 })];
    const copy = [...entry];
    sortCohort(entry);
    expect(entry).toEqual(copy);
  });

  describe('in SCORE mode (T-45.11)', () => {
    it('sorts by avgScore descending and sends nulls to the end', () => {
      const r = sortCohort(
        [
          row({ studentId: 'no-grade', xpTotal: 9999, avgScore: null }),
          row({ studentId: 'mid', xpTotal: 100, avgScore: 75.5 }),
          row({ studentId: 'top', xpTotal: 50, avgScore: 98.0 }),
          row({ studentId: 'low', xpTotal: 500, avgScore: 40.0 }),
        ],
        'SCORE',
      );
      expect(r.map(f => f.studentId)).toEqual(['top', 'mid', 'low', 'no-grade']);
      expect(r.map(f => f.position)).toEqual([1, 2, 3, 4]);
    });

    it('tiebreaks in SCORE mode using the RF-RNK-11 cascade without XP', () => {
      const r = sortCohort(
        [
          row({
            studentId: 'more-xp-less-badges',
            xpTotal: 5000,
            avgScore: 90,
            badges: 1,
            lostLives: 0,
            completedExercises: 10,
          }),
          row({
            studentId: 'less-xp-more-badges',
            xpTotal: 100,
            avgScore: 90,
            badges: 4,
            lostLives: 0,
            completedExercises: 10,
          }),
        ],
        'SCORE',
      );
      expect(r[0].studentId).toBe('less-xp-more-badges');
    });

    it('does not break a full tie by who reached their XP first', () => {
      const tied = { avgScore: 90, badges: 3, lostLives: 1, completedExercises: 10 };
      const r = sortCohort(
        [
          row({ studentId: 'later', ...tied, xpReachedAt: '2026-10-20T14:03:28.000Z' }),
          row({ studentId: 'earlier', ...tied, xpReachedAt: '2026-10-20T14:00:00.000Z' }),
        ],
        'SCORE',
      );
      expect(r.map(f => f.studentId)).toEqual(['later', 'earlier']);
    });
  });
});

describe('percentiles and zones (RF-RNK-09)', () => {
  it('the cutoffs are activated only with 10 or more enrolled', () => {
    expect(activeCutoffs(9)).toBe(false);
    expect(activeCutoffs(10)).toBe(true);
  });

  it('with fewer than 10 enrolled no position has a zone', () => {
    expect(zoneOf(1, 9)).toBe('none');
    expect(zoneOf(9, 9)).toBe('none');
  });

  it('with 12 enrolled it marks P90 on top and P10 at the bottom', () => {
    expect(zoneOf(1, 12)).toBe('p90');
    expect(zoneOf(6, 12)).toBe('none');
    expect(zoneOf(12, 12)).toBe('p10');
  });

  it('percentile decreasing by position', () => {
    expect(percentileOf(1, 12)).toBe(100);
    expect(percentileOf(12, 12)).toBe(8);
  });
});

describe('promotion candidate / regularity risk', () => {
  it('candidate = P90 + 0 lost lives + 100% mandatory (RF-RNK-05)', () => {
    expect(isCandidatePromotion(row({ zone: 'p90', lostLives: 0, mandatoryPassedPct: 100 }))).toBe(
      true,
    );
    expect(isCandidatePromotion(row({ zone: 'p90', lostLives: 1, mandatoryPassedPct: 100 }))).toBe(
      false,
    );
    expect(isCandidatePromotion(row({ zone: 'none', lostLives: 0, mandatoryPassedPct: 100 }))).toBe(
      false,
    );
  });

  it('risk = P10 + unfinished mandatory items (RF-RNK-06)', () => {
    expect(inRiskRegularity(row({ zone: 'p10', mandatoryPassedPct: 70 }))).toBe(true);
    expect(inRiskRegularity(row({ zone: 'p10', mandatoryPassedPct: 100 }))).toBe(false);
    expect(inRiskRegularity(row({ zone: 'none', mandatoryPassedPct: 40 }))).toBe(false);
  });
});

describe('positionGap (XP to the position above)', () => {
  const rows = [
    { position: 1, xpTotal: 900 },
    { position: 2, xpTotal: 700 },
    { position: 3, xpTotal: 700 },
  ];

  it('says the first place has nobody above', () => {
    expect(positionGap(rows[0], rows)).toEqual({ kind: 'top' });
  });

  it('gives the XP missing to reach the position above', () => {
    expect(positionGap(rows[1], rows)).toEqual({ kind: 'behind', position: 1, xp: 200 });
  });

  it('marks a tie on XP with the position above', () => {
    expect(positionGap(rows[2], rows)).toEqual({ kind: 'tied', position: 2 });
  });

  it('returns null when the row above is not in the list', () => {
    expect(positionGap({ position: 5, xpTotal: 10 }, rows)).toBeNull();
  });

  describe('in SCORE mode (T-45.11)', () => {
    const scoreRows = [
      { position: 1, xpTotal: 100, avgScore: 95.0 },
      { position: 2, xpTotal: 500, avgScore: 90.5 },
      { position: 3, xpTotal: 200, avgScore: 90.5 },
      { position: 4, xpTotal: 900, avgScore: null },
      { position: 5, xpTotal: 800, avgScore: null },
    ];

    it('gives top for position 1', () => {
      expect(positionGap(scoreRows[0], scoreRows, 'SCORE')).toEqual({ kind: 'top' });
    });

    it('gives score difference to position above', () => {
      expect(positionGap(scoreRows[1], scoreRows, 'SCORE')).toEqual({
        kind: 'behind',
        position: 1,
        score: 4.5,
      });
    });

    it('detects tie on score with position above', () => {
      expect(positionGap(scoreRows[2], scoreRows, 'SCORE')).toEqual({
        kind: 'tied',
        position: 2,
      });
    });

    it('shows score difference when row has null score and position above has a score', () => {
      expect(positionGap(scoreRows[3], scoreRows, 'SCORE')).toEqual({
        kind: 'behind',
        position: 3,
        score: 90.5,
      });
    });

    it('detects tie when both row and position above have null score', () => {
      expect(positionGap(scoreRows[4], scoreRows, 'SCORE')).toEqual({
        kind: 'tied',
        position: 4,
      });
    });
  });
});

describe('promotionChecklist (RF-RNK-05 one condition at a time)', () => {
  it('meets every condition of a promotion candidate', () => {
    expect(promotionChecklist({ zone: 'p90', lostLives: 0, mandatoryPassedPct: 100 }, 24)).toEqual({
      zone: 'ok',
      lostLives: 'ok',
      mandatory: 'ok',
    });
  });

  it('shows what is missing', () => {
    expect(promotionChecklist({ zone: 'none', lostLives: 2, mandatoryPassedPct: 80 }, 24)).toEqual({
      zone: 'pending',
      lostLives: 'pending',
      mandatory: 'pending',
    });
  });

  it('leaves the zone unknown while the cohort has fewer than 10 enrolled', () => {
    expect(
      promotionChecklist({ zone: 'none', lostLives: 0, mandatoryPassedPct: 100 }, 7).zone,
    ).toBe('unknown');
  });

  it('leaves lost lives unknown when the source did not bring them', () => {
    expect(
      promotionChecklist({ zone: 'p90', lostLives: null, mandatoryPassedPct: 100 }, 24).lostLives,
    ).toBe('unknown');
  });
});
