import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import { AttemptSettlementStep } from '../../data-access/attempt-settlement.service';

import { AttemptRewardComponent } from './attempt-reward.component';

const i18n = spanishI18n();

describe('AttemptRewardComponent', () => {
  let fixture: ComponentFixture<AttemptRewardComponent>;

  const show = (step: AttemptSettlementStep | null): HTMLElement => {
    fixture.componentRef.setInput('step', step);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const region = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('section');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(AttemptRewardComponent);
  });

  it('renders nothing without a step', () => {
    show(null);

    expect(region()).toBeNull();
  });

  it('announces the correction politely and marks it busy while it runs', () => {
    show({ kind: 'correcting' });

    expect(region()?.getAttribute('aria-live')).toBe('polite');
    expect(region()?.getAttribute('aria-busy')).toBe('true');
    expect(region()?.textContent).toContain(i18n.t('attemptResult.reward.correcting'));
  });

  it('shows the coins earned by a passed attempt with an explicit sign', () => {
    const el = show({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
      passed: true,
      verdict: 'passed',
    });

    expect(region()?.getAttribute('aria-busy')).toBe('false');
    expect(el.querySelector('.chip-coins strong')?.textContent?.trim()).toBe('+50');
    expect(el.querySelector('.chip-lives')).toBeNull();
    expect(el.querySelector('.chip-xp strong')?.textContent?.trim()).toBe('+12');
    expect(el.textContent).not.toContain(i18n.t('attemptResult.reward.adjusted'));
  });

  it('shows the life lost by a failed attempt as a debit', () => {
    const el = show({
      kind: 'settled',
      coins: 0,
      lives: -1,
      adjusted: false,
      passed: false,
      verdict: 'failed',
    });

    expect(el.querySelector('.chip-coins')).toBeNull();
    const lives = el.querySelector('.chip-lives');
    expect(lives?.classList.contains('is-debit')).toBe(true);
    expect(lives?.querySelector('strong')?.textContent?.trim()).toBe('-1');
  });

  it('shows the grade change note when the movement is a reversal', () => {
    const el = show({
      kind: 'settled',
      coins: -20,
      lives: 0,
      adjusted: true,
      passed: true,
      verdict: 'passed',
    });

    expect(el.textContent).toContain(i18n.t('attemptResult.reward.adjusted'));
    expect(el.querySelector('.chip-coins')?.classList.contains('is-debit')).toBe(true);
  });

  it.each([
    [{ kind: 'nothing', verdict: 'passed' }, 'attemptResult.reward.nothing'],
    [{ kind: 'pending-manual' }, 'attemptResult.reward.pendingManual'],
    [{ kind: 'timeout' }, 'attemptResult.reward.timeout'],
  ] as const)('explains the %s state in text and without any chip', (step, key) => {
    const el = show(step);

    expect(el.textContent).toContain(i18n.t(key));
    expect(el.querySelector('.chips')).toBeNull();
  });
});
