import { ComponentFixture, TestBed } from '@angular/core/testing';
import { it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../core/i18n/i18n-testing';
import { ArcadeFinishSignComponent, COIN_COUNT_MS } from './arcade-finish-sign.component';

describe('ArcadeFinishSignComponent', () => {
  let fixture: ComponentFixture<ArcadeFinishSignComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(ArcadeFinishSignComponent);
    fixture.componentRef.setInput('score', 2);
    fixture.componentRef.setInput('total', 3);
  });

  it.each([false, true])('renders the score and detail action with desert=%s', desert => {
    fixture.componentRef.setInput('themedActions', desert);
    const detail = vi.fn();
    fixture.componentInstance.detail.subscribe(detail);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.finish-score')?.textContent).toContain('2 de 3 correctas');
    expect(host.querySelector('.finish-grade')).toBeNull();

    fixture.componentRef.setInput('grade', '80,00');
    fixture.detectChanges();
    expect(host.querySelector('.finish-grade')?.textContent).toContain('80,00');

    host.querySelector<HTMLButtonElement>('.finish-detail')!.click();
    expect(detail).toHaveBeenCalledTimes(1);
  });

  it('says what is left for the professor, and no score when nothing was graded yet', () => {
    fixture.componentRef.setInput('awaitingReview', true);
    fixture.componentRef.setInput('pendingCount', 2);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.finish-title')?.textContent).toContain('¡Cuestionario entregado!');
    expect(host.querySelector('.finish-review')?.textContent).toContain(
      'Faltan corregir 2 respuestas abiertas',
    );

    fixture.componentRef.setInput('total', 0);
    fixture.detectChanges();
    expect(host.querySelector('.finish-score')).toBeNull();
  });

  it.each([false, true])(
    'puts the secondary way out before the main detail action (desert=%s)',
    desert => {
      fixture.componentRef.setInput('themedActions', desert);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const buttons = Array.from(host.querySelectorAll('.finish-actions button'));

      expect(buttons.map(button => button.className.includes('finish-back'))).toEqual([
        true,
        false,
        false,
      ]);
      expect(buttons[1].classList.contains('finish-summary')).toBe(true);
      expect(buttons[2].classList.contains('finish-detail')).toBe(true);
    },
  );

  it.each([false, true])('offers the summary of the attempt (desert=%s)', desert => {
    fixture.componentRef.setInput('themedActions', desert);
    const summary = vi.fn();
    fixture.componentInstance.summary.subscribe(summary);
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '.finish-summary',
    )!;
    expect(button.textContent).toContain('Ver resumen');
    button.click();
    expect(summary).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])(
    'always offers the way out, the course when it is known, else the home, with desert=%s',
    desert => {
      fixture.componentRef.setInput('themedActions', desert);
      const back = vi.fn();
      fixture.componentInstance.back.subscribe(back);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.finish-back')?.textContent).toContain('Ir al inicio');

      fixture.componentRef.setInput('hasCourse', true);
      fixture.detectChanges();
      expect(host.querySelector('.finish-back')?.textContent).toContain('Volver al curso');
      host.querySelector<HTMLButtonElement>('.finish-back')!.click();

      expect(back).toHaveBeenCalledTimes(1);
    },
  );

  describe('rewards', () => {
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

    it('says the coins are being calculated while Accounting answers', () => {
      fixture.componentRef.setInput('reward', { kind: 'settling' });
      fixture.detectChanges();

      expect(host().querySelector('.finish-reward')?.textContent).toContain(
        'Calculando tus monedas',
      );
    });

    it('counts the coins up to the prize and then shows them, with the coin icon', () => {
      vi.useFakeTimers();
      try {
        fixture.componentRef.setInput('reward', {
          kind: 'settled',
          coins: 50,
          lives: 0,
          adjusted: false,
          passed: true,
        });
        fixture.detectChanges();
        TestBed.tick();
        vi.advanceTimersByTime(COIN_COUNT_MS + 200);
        fixture.detectChanges();

        const chip = host().querySelector('.reward-chip');
        expect(chip?.querySelector('strong')?.textContent?.trim()).toBe('+50');
        expect(chip?.querySelector('generic-icon')).not.toBeNull();
        expect(host().querySelector('.finish-reward')?.textContent).toContain('Recompensas');
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows no coins to a failed or unknown verdict, even with coins in the account', () => {
      fixture.componentRef.setInput('reward', {
        kind: 'settled',
        coins: 50,
        lives: 0,
        adjusted: false,
        passed: false,
      });
      fixture.detectChanges();

      expect(host().querySelector('.reward-chip')).toBeNull();
      expect(host().querySelector('.finish-reward')).toBeNull();
    });

    it('keeps the life lost by a failed attempt without a coins chip', () => {
      fixture.componentRef.setInput('reward', {
        kind: 'settled',
        coins: 0,
        lives: -1,
        adjusted: false,
        passed: false,
      });
      fixture.detectChanges();

      const chips = host().querySelectorAll('.reward-chip');
      expect(chips.length).toBe(1);
      expect(chips[0]?.querySelector('generic-icon')).not.toBeNull();
      expect(chips[0]?.querySelector('strong')?.textContent?.trim()).toBe('-1');
    });

    it('shows nothing about rewards when there are none to tell', () => {
      fixture.componentRef.setInput('reward', { kind: 'nothing' });
      fixture.detectChanges();

      expect(host().querySelector('.finish-reward')).toBeNull();
    });
  });
});
