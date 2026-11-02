import { ComponentFixture, TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n, spanishI18n } from '../../../../../core/i18n/i18n-testing';
import {
  AttemptSettlementDetails,
  AttemptSettlementStep,
} from '../../data-access/attempt-settlement.service';

import { AttemptRewardComponent } from './attempt-reward.component';

const i18n = spanishI18n();

/** The summary data that goes with every settled or unchanged answer. */
const details = (overrides: Partial<AttemptSettlementDetails> = {}): AttemptSettlementDetails => ({
  facts: { verdict: 'passed', attemptNumber: 1, submittedAt: null, durationSeconds: null },
  lifeOutcome: 'unchanged',
  items: [],
  itemsUnavailable: false,
  livesNow: 3,
  maxLives: 3,
  ...overrides,
});

describe('AttemptRewardComponent', () => {
  let fixture: ComponentFixture<AttemptRewardComponent>;

  const show = (step: AttemptSettlementStep | null): HTMLElement => {
    fixture.componentRef.setInput('step', step);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const region = (): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector('section');

  const text = (host: HTMLElement): string => host.textContent?.replace(/\s+/g, ' ').trim() ?? '';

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

  it('marks the region busy while the movements are awaited and idle once it answers', () => {
    show({ kind: 'settling' });
    expect(region()?.getAttribute('aria-busy')).toBe('true');
    expect(region()?.textContent).toContain(i18n.t('attemptResult.reward.settling'));

    show({ kind: 'timeout' });
    expect(region()?.getAttribute('aria-busy')).toBe('false');
    expect(region()?.textContent).toContain(i18n.t('attemptResult.reward.timeout'));
  });

  it('says nothing could be confirmed when Accounting has no such account', () => {
    show({ kind: 'timeout', reason: 'unconfirmed' });

    expect(region()?.textContent).toContain(i18n.t('attemptResult.reward.unconfirmed'));
    expect(region()?.textContent).not.toContain(i18n.t('attemptResult.reward.timeout'));
  });

  it('says the coins could not be read instead of an amount, and keeps the rest', () => {
    const el = show({
      kind: 'settled',
      coins: 0,
      lives: -1,
      xp: 0,
      adjusted: false,
      ...details({ lifeOutcome: 'lost', coinsUnavailable: true }),
    });

    expect(el.querySelector('.amount-coins')).toBeNull();
    expect(el.querySelector('.coins .hint')?.textContent?.trim()).toBe(
      i18n.t('attemptResult.reward.coins.unavailable'),
    );
    expect(text(el)).toContain(i18n.t('attemptResult.reward.lives.lost'));
  });

  it('says the reward waits for the professor when the correction is manual', () => {
    show({ kind: 'pending-manual' });

    expect(region()?.textContent).toContain(i18n.t('attemptResult.reward.pendingManual'));
    expect(region()?.querySelector('.lines')).toBeNull();
  });

  describe('a passed attempt', () => {
    it('shows only the coins and XP earned with an explicit sign, and the lives unchanged', () => {
      const el = show({
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        ...details(),
      });

      expect(el.querySelector('.amount-coins')?.textContent?.trim()).toBe('+50');
      expect(el.querySelector('.amount-xp')?.textContent?.trim()).toBe('+12');
      // A gain is the number alone, under its label ("Monedas ganadas", "XP adquirido").
      expect(el.querySelector('.coins .hint')).toBeNull();
      expect(el.querySelector('.xp .hint')).toBeNull();
      expect(el.querySelector('.coins .res-k')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.coinsLabel'),
      );
      expect(el.querySelector('.xp .res-k')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.xpLabel'),
      );
      expect(el.querySelector('generic-progress')).not.toBeNull();
      expect(text(el)).toContain(i18n.t('attemptResult.reward.lives.unchanged'));
      expect(text(el)).not.toContain(i18n.t('attemptResult.reward.adjusted'));
    });

    it('lists the item that was consumed, with its name', () => {
      const el = show({
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        ...details({
          items: [
            {
              instanceId: 'i-1',
              type: 'BOOST_XP',
              name: 'Elixir de XP',
              maxCharges: 1,
              remainingUses: 0,
              outcome: 'consumed',
            },
          ],
        }),
      });

      expect(text(el)).toContain('Elixir de XP');
      expect(text(el)).toContain(i18n.t('attemptResult.reward.items.consumed'));
    });

    it('tells an item that only lost a charge how many are left', () => {
      const el = show({
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        ...details({
          items: [
            {
              instanceId: 'i-2',
              type: 'SHIELD',
              name: 'Escudo de roble',
              maxCharges: 3,
              remainingUses: 2,
              outcome: 'charge',
            },
          ],
        }),
      });

      expect(text(el)).toContain(i18n.t('attemptResult.reward.items.charge', { left: 2, max: 3 }));
    });
  });

  describe('a failed attempt', () => {
    const failed = (overrides: Partial<AttemptSettlementDetails> = {}): AttemptSettlementDetails =>
      details({
        facts: { verdict: 'failed', attemptNumber: 1, submittedAt: null, durationSeconds: null },
        ...overrides,
      });

    it('says in words that no coins and no XP were earned, never a lone 0', () => {
      const el = show({ kind: 'nothing', ...failed({ lifeOutcome: 'unknown' }) });

      expect(el.querySelector('.amount-coins')).toBeNull();
      expect(el.querySelector('.amount-xp')).toBeNull();
      expect(el.querySelector('.coins .hint')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.coins.none'),
      );
      expect(el.querySelector('.xp .hint')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.xp.none'),
      );
      // The icon and the label stay, so the line keeps its place.
      expect(el.querySelector('.coins .res-ico')).not.toBeNull();
      expect(el.querySelector('.coins .res-k')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.coinsLabel'),
      );
    });

    it('never shows a negative amount: a lower net says no coins were earned', () => {
      const el = show({
        kind: 'settled',
        coins: -10,
        lives: 0,
        xp: 0,
        adjusted: true,
        ...failed({ lifeOutcome: 'unknown' }),
      });

      expect(el.querySelector('.amount-coins')).toBeNull();
      expect(el.querySelector('.coins .hint')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.coins.none'),
      );
      // The rectification that lowered it is told by the adjustment note.
      expect(text(el)).toContain(i18n.t('attemptResult.reward.adjusted'));
    });

    it('announces the life lost, with the debit', () => {
      const el = show({
        kind: 'settled',
        coins: 0,
        lives: -1,
        xp: 0,
        adjusted: false,
        ...failed({ lifeOutcome: 'lost', livesNow: 2 }),
      });

      // The hearts show how many are left; the small sentence says one was lost.
      expect(el.querySelector('generic-progress')).not.toBeNull();
      expect(text(el)).toContain(i18n.t('attemptResult.reward.lives.lost'));
    });

    it('falls back to a sentence when the most lives are unknown', () => {
      const el = show({
        kind: 'nothing',
        ...failed({ lifeOutcome: 'unknown', livesNow: 2, maxLives: null }),
      });

      expect(el.querySelector('generic-progress')).toBeNull();
      expect(el.querySelector('.lives .res-num')?.textContent?.trim()).toBe('2');
    });

    it('announces the shield protected the life, and lists the shield', () => {
      const el = show({
        kind: 'nothing',
        ...failed({
          lifeOutcome: 'shielded',
          items: [
            {
              instanceId: 'i-3',
              type: 'SHIELD',
              name: 'Escudo de roble',
              maxCharges: 1,
              remainingUses: 0,
              outcome: 'consumed',
            },
          ],
        }),
      });

      // The lives say nothing changed; the shield is the one that says it protected the life.
      expect(el.querySelector('.lives .hint')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.lives.unchanged'),
      );
      expect(el.querySelector('.item .hint')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.lives.shielded'),
      );
      expect(text(el)).toContain('Escudo de roble');
    });

    it('says the life could not be confirmed and that no item was consumed', () => {
      const el = show({ kind: 'nothing', ...failed({ lifeOutcome: 'unknown' }) });

      expect(text(el)).toContain(i18n.t('attemptResult.reward.lives.unknown'));
      expect(text(el)).toContain(i18n.t('attemptResult.reward.items.none'));
    });

    it('does not guess the lives when they could not be told', () => {
      const el = show({
        kind: 'nothing',
        ...failed({ lifeOutcome: 'unknown', itemsUnavailable: true }),
      });

      expect(text(el)).toContain(i18n.t('attemptResult.reward.lives.unknown'));
      expect(text(el)).toContain(i18n.t('attemptResult.reward.items.unavailable'));
    });
  });

  describe('headings', () => {
    const settled = (): AttemptSettlementStep => ({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
      ...details({
        items: [
          {
            instanceId: 'i-1',
            type: 'BOOST_XP',
            name: 'Elixir de XP',
            maxCharges: 1,
            remainingUses: 0,
            outcome: 'consumed',
          },
        ],
      }),
    });

    const levels = (el: HTMLElement): string[] =>
      [...el.querySelectorAll('h2, h3, h4, h5, h6')].map(heading => heading.tagName);

    it('has a single h3, for the items, inside the result card', () => {
      const el = show(settled());

      expect(levels(el)).toEqual(['H3']);
      expect(el.querySelector('h3')?.textContent?.trim()).toBe(
        i18n.t('attemptResult.reward.items.heading'),
      );
    });

    it('lists the resources as terms and values, and the items as a list', () => {
      const el = show(settled());

      const resources = el.querySelector('dl.resources');
      expect(
        [...(resources?.querySelectorAll('dt') ?? [])].map(term => term.textContent?.trim()),
      ).toEqual([
        i18n.t('attemptResult.reward.livesLabel'),
        i18n.t('attemptResult.reward.coinsLabel'),
        i18n.t('attemptResult.reward.xpLabel'),
      ]);
      expect(resources?.querySelectorAll('dd').length).toBeGreaterThanOrEqual(3);
      const items = [...el.querySelectorAll('ul.items > li .item-name')];
      expect(items.map(name => name.textContent?.trim())).toEqual(['Elixir de XP']);
    });

    it('opens with a hidden h2 when it stands without the result card', () => {
      fixture.componentRef.setInput('standalone', true);
      const el = show(settled());

      const first = el.querySelector('h2');
      expect(levels(el)[0]).toBe('H2');
      expect(first?.classList).toContain('tpi-sr-only');
      expect(first?.textContent?.trim()).toBe(i18n.t('attemptResult.reward.title'));
    });
  });

  it('flags the grade change adjustment', () => {
    const el = show({
      kind: 'settled',
      coins: 30,
      lives: 0,
      xp: 0,
      adjusted: true,
      ...details(),
    });

    expect(text(el)).toContain(i18n.t('attemptResult.reward.adjusted'));
  });
});
