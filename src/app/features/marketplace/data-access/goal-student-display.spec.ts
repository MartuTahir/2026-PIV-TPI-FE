import { describe, expect, it } from 'vitest';

import { GoalStudentView } from './course-goals-student.models';
import {
  allowanceBlockReason,
  formatGoalDate,
  goalOutcomeText,
  hasContributed,
  remainingTimeText,
  studentGoalTab,
} from './goal-student-display';

describe('studentGoalTab', () => {
  it.each(['OPEN', 'SETTLING', 'FORFEITING'] as const)('keeps %s under the open tab', status => {
    expect(studentGoalTab(status)).toBe('inProgress');
  });

  it.each(['FUNDED', 'FAILED', 'CANCELLED'] as const)('moves %s to the finished tab', status => {
    expect(studentGoalTab(status)).toBe('finished');
  });
});

describe('remainingTimeText', () => {
  it('returns null when there is no time left', () => {
    expect(remainingTimeText(0)).toBeNull();
    expect(remainingTimeText(-5)).toBeNull();
  });

  it('counts whole days from two days on', () => {
    expect(remainingTimeText(3 * 86400 + 100)).toEqual({
      key: 'marketplace.goals.student.remaining.days',
      params: { count: 3 },
    });
  });

  it('says one day between 24 and 48 hours', () => {
    expect(remainingTimeText(86400 + 3600)?.key).toBe('marketplace.goals.student.remaining.oneDay');
  });

  it('counts hours under a day and says less than an hour below it', () => {
    expect(remainingTimeText(5 * 3600 + 59)).toEqual({
      key: 'marketplace.goals.student.remaining.hours',
      params: { count: 5 },
    });
    expect(remainingTimeText(1800)?.key).toBe('marketplace.goals.student.remaining.lessThanHour');
  });
});

describe('formatGoalDate', () => {
  it('keeps an unparseable value as is', () => {
    expect(formatGoalDate('not-a-date', 'es-AR')).toBe('not-a-date');
  });

  it('formats a zoneless date', () => {
    expect(formatGoalDate('2026-11-20T12:00:00', 'es-AR')).toContain('2026');
  });
});

describe('hasContributed', () => {
  it('is false without a contribution', () => {
    expect(hasContributed(null)).toBe(false);
    expect(
      hasContributed({ confirmedAmount: 0, pendingAmount: 0, status: null, remainingAllowance: 5 }),
    ).toBe(false);
  });

  it('is false when the first contribution was rejected', () => {
    expect(
      hasContributed({
        confirmedAmount: 0,
        pendingAmount: 0,
        status: 'REJECTED',
        remainingAllowance: 5,
      }),
    ).toBe(false);
  });

  it('is true for returned or charged contributions', () => {
    expect(
      hasContributed({
        confirmedAmount: 0,
        pendingAmount: 0,
        status: 'RELEASED',
        remainingAllowance: 0,
      }),
    ).toBe(true);
    expect(
      hasContributed({
        confirmedAmount: 40,
        pendingAmount: 0,
        status: 'CHARGED',
        remainingAllowance: 0,
      }),
    ).toBe(true);
  });
});

const openGoal: GoalStudentView = {
  goalId: 1,
  title: 'Meta',
  status: 'OPEN',
  benefitType: 'ITEM',
  contributionMode: 'FREE',
  onFailure: 'REFUND',
  targetAmount: 100,
  confirmedAmount: 40,
  progressPercent: 40,
  contributorsCount: 2,
  closesAt: '2026-11-20T12:00:00',
  remainingSeconds: 3600,
  myContribution: { confirmedAmount: 0, pendingAmount: 0, status: null, remainingAllowance: 60 },
};

const contributor = {
  confirmedAmount: 30,
  pendingAmount: 0,
  status: 'CHARGED' as const,
  remainingAllowance: 0,
};

describe('goalOutcomeText', () => {
  const key = 'marketplace.goals.student.detail.terminal';

  it('has nothing to say while the goal is open', () => {
    expect(goalOutcomeText(openGoal)).toBeNull();
  });

  it('tells contributors and non contributors apart on a funded item goal', () => {
    const funded = { ...openGoal, status: 'FUNDED' as const };
    expect(goalOutcomeText({ ...funded, myContribution: contributor })?.descriptionKey).toBe(
      `${key}.fundedItemContributor`,
    );
    expect(goalOutcomeText(funded)?.descriptionKey).toBe(`${key}.fundedItemNonContributor`);
  });

  it('names the external benefit', () => {
    const outcome = goalOutcomeText({
      ...openGoal,
      status: 'FUNDED',
      benefitType: 'EXTERNAL',
      externalBenefit: { title: 'Punto extra' },
    });
    expect(outcome).toMatchObject({
      tone: 'success',
      descriptionKey: `${key}.fundedExternal`,
      params: { title: 'Punto extra' },
    });
  });

  it('follows the failure policy and the student participation', () => {
    const failed = { ...openGoal, status: 'FAILED' as const };
    expect(goalOutcomeText(failed)?.descriptionKey).toBe(`${key}.failedRefundGeneric`);
    expect(
      goalOutcomeText({ ...failed, onFailure: 'FORFEIT', myContribution: contributor })
        ?.descriptionKey,
    ).toBe(`${key}.failedForfeitContributor`);
  });

  it('covers settling, forfeiting and cancelled goals', () => {
    expect(goalOutcomeText({ ...openGoal, status: 'SETTLING' })?.tone).toBe('info');
    expect(goalOutcomeText({ ...openGoal, status: 'FORFEITING' })?.tone).toBe('warning');
    expect(goalOutcomeText({ ...openGoal, status: 'CANCELLED' })?.descriptionKey).toBe(
      `${key}.cancelledGeneric`,
    );
  });
});

describe('allowanceBlockReason', () => {
  const blocked = (patch: Partial<GoalStudentView>): GoalStudentView => ({
    ...openGoal,
    ...patch,
    myContribution: { ...openGoal.myContribution, remainingAllowance: 0, ...patch.myContribution },
  });

  it('is null while the student can contribute or the goal is not open', () => {
    expect(allowanceBlockReason(openGoal)).toBeNull();
    expect(allowanceBlockReason(blocked({ status: 'FUNDED' }))).toBeNull();
  });

  it('detects a paid fixed quota', () => {
    expect(
      allowanceBlockReason(
        blocked({ contributionMode: 'FIXED', myContribution: { ...contributor, status: 'HELD' } }),
      ),
    ).toBe('fixedPaid');
  });

  it('detects the per-student cap', () => {
    expect(
      allowanceBlockReason(
        blocked({ maxPerStudent: 30, myContribution: { ...contributor, status: 'HELD' } }),
      ),
    ).toBe('maxReached');
  });

  it('otherwise blames the contributions in flight that already cover the goal', () => {
    expect(allowanceBlockReason(blocked({}))).toBe('goalCommitted');
  });
});
