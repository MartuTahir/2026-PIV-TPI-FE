import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';
import { AttemptResult } from '../../data-access/student-attempt.models';
import { AttemptSummaryComponent, formatDuration } from './attempt-summary.component';

describe('AttemptSummaryComponent', () => {
  const graded: AttemptResult = {
    attemptId: 'a1',
    status: 'GRADED',
    submitted: true,
    correction: 'IMMEDIATE',
    grade: 75,
    submittedAt: null,
    items: [{ itemVersionId: 1, pointsObtained: 75, pointsPossible: 100 }],
    manuallyAdjusted: false,
  };
  let fixture: ComponentFixture<AttemptSummaryComponent>;

  const render = (inputs: Record<string, unknown>): HTMLElement => {
    fixture = TestBed.createComponent(AttemptSummaryComponent);
    fixture.componentRef.setInput('total', 4);
    fixture.componentRef.setInput('answered', 3);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideFakeI18n()] }));

  it('formats the time as m:ss and h:mm:ss', () => {
    expect(formatDuration(247_000)).toBe('4:07');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });

  it('shows the score, the time and the coins once settled', () => {
    const host = render({
      result: graded,
      elapsedMs: 247_000,
      reward: {
        kind: 'settled',
        coins: 10,
        lives: 0,
        adjusted: false,
        passed: true,
        verdict: 'passed',
      },
    });

    const text = host.textContent ?? '';
    expect(text).toContain('75,00');
    expect(text).toContain('4:07');
    expect(text).toContain('+10');
  });

  it('says "En corrección" instead of a score while a professor corrects', () => {
    const host = render({ result: { ...graded, status: 'UNDER_REVIEW', grade: null } });

    expect(host.querySelector('.stat-score')?.textContent).toContain(
      'attemptResult.summary.inReview',
    );
  });

  it('hides the time when it is unknown', () => {
    const host = render({ result: graded, elapsedMs: null });

    expect(host.textContent).not.toContain('attemptResult.summary.time');
  });

  it('asks to see the answers and to leave', () => {
    const host = render({ result: graded, backTo: 'roadmap' });
    const events: string[] = [];
    fixture.componentInstance.viewAnswers.subscribe(() => events.push('answers'));
    fixture.componentInstance.back.subscribe(() => events.push('back'));

    host.querySelectorAll<HTMLElement>('.actions generic-button').forEach(b => b.click());

    expect(events).toEqual(['answers', 'back']);
    expect(host.textContent).toContain('attemptResult.summary.backToRoadmap');
  });

  it('tells passed or failed from the settlement, only once graded and settled', () => {
    const settled = (passed: boolean): AttemptSettlementStep => ({
      kind: 'settled',
      coins: 0,
      lives: 0,
      xp: 20,
      adjusted: false,
      passed,
      verdict: passed ? 'passed' : 'failed',
    });

    expect(
      render({ result: graded, reward: settled(true) }).querySelector('.verdict')?.textContent,
    ).toContain('verdict.passed.title');
    expect(
      render({ result: graded, reward: settled(false) }).querySelector('.verdict')?.textContent,
    ).toContain('verdict.failed.title');
    expect(render({ result: graded, reward: null }).querySelector('.verdict')).toBeNull();
  });

  it('tells the verdict from Motor even when the ledger gave no movements', () => {
    const verdict = (kind: 'nothing' | 'timeout', value: 'passed' | 'failed' | 'unknown') =>
      render({ result: graded, reward: { kind, verdict: value } }).querySelector('.verdict')
        ?.textContent;

    expect(verdict('nothing', 'passed')).toContain('verdict.passed.title');
    expect(verdict('timeout', 'failed')).toContain('verdict.failed.title');
  });

  it('does not tell failed when the verdict is unknown or Motor did not answer', () => {
    expect(
      render({ result: graded, reward: { kind: 'nothing', verdict: 'unknown' } }).querySelector(
        '.verdict',
      ),
    ).toBeNull();
    expect(
      render({ result: graded, reward: { kind: 'timeout' } }).querySelector('.verdict'),
    ).toBeNull();
  });

  it('shows no data, not zero coins, when the settlement timed out', () => {
    const coins = (reward: AttemptSettlementStep) =>
      render({ result: graded, reward }).querySelector('.stat-coins')?.textContent ?? '';

    expect(coins({ kind: 'timeout' })).toContain('attemptResult.summary.noData');
    expect(coins({ kind: 'nothing', verdict: 'passed' })).not.toContain('noData');
    expect(coins({ kind: 'nothing', verdict: 'passed' })).toContain('0');
  });

  it('shows the experience, the correct questions and one map cell per question', () => {
    const host = render({
      result: {
        ...graded,
        items: [
          { itemVersionId: 1, pointsObtained: 50, pointsPossible: 50 },
          { itemVersionId: 2, pointsObtained: 0, pointsPossible: 50 },
        ],
      },
      reward: {
        kind: 'settled',
        coins: 5,
        lives: 0,
        xp: 20,
        adjusted: false,
        passed: true,
        verdict: 'passed',
      },
    });

    expect(host.textContent).toContain('+20');
    expect(host.querySelector('.stats')?.textContent).toContain('(50 %)');
    expect(host.querySelectorAll('.map-cell')).toHaveLength(2);
    expect(host.querySelector('.map-cell.outcome-correct')).not.toBeNull();
    expect(host.querySelector('.map-cell.outcome-incorrect')).not.toBeNull();
  });

  it('joins the time and its limit in one card, with the share used', () => {
    const host = render({ result: graded, elapsedMs: 300_000, limitMs: 900_000 });

    expect(host.textContent).toContain('5:00');
    expect(host.textContent).toContain('attemptResult.summary.ofLimit');
    expect(host.querySelectorAll('.stat dt')).toBeDefined();
    expect(host.querySelector('.meter')?.getAttribute('aria-valuenow')).toBe('33');
  });
});
