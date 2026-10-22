import { describe, expect, it } from 'vitest';
import { defaultAvatar } from '../../roadmap/data-access/avatar/avatar.models';
import { RankingRow } from '../data-access/ranking.models';
import {
  activeCutoffs,
  inRiskRegularity,
  isCandidatePromotion,
  positionGap,
  promotionChecklist,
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

describe('zone cutoffs (RF-RNK-09)', () => {
  it('the cutoffs are activated only with 10 or more enrolled', () => {
    expect(activeCutoffs(9)).toBe(false);
    expect(activeCutoffs(10)).toBe(true);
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
