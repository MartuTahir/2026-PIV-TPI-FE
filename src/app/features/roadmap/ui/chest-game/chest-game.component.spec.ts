import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CHEST_GAME } from '../../data-access/chest-game/chest-game.port';
import { MockChestGame, type ChestGame } from '../../domain/chest-game';
import { AssetCacheService } from '../../engine/asset-cache.service';
import { ChestGameComponent } from './chest-game.component';

describe('ChestGameComponent', () => {
  let fixture: ComponentFixture<ChestGameComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AssetCacheService, useValue: { load: vi.fn() } },
        { provide: CHEST_GAME, useClass: MockChestGame },
      ],
    });
    fixture = TestBed.createComponent(ChestGameComponent);
    fixture.componentRef.setInput('courseId', 'course-a');
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('shows 28 cards for inspection with rule and begin button', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.chest-card')).toHaveLength(28);
    expect(root.textContent).toContain('+2 monedas');
    expect(root.querySelector('[data-action="begin"]')).not.toBeNull();
  });

  it('covers every symbol after shuffling and dealing, without announcing hidden cards', async () => {
    vi.useFakeTimers();
    try {
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-action="begin"]')!
        .click();
      await vi.runAllTimersAsync();
      fixture.detectChanges();

      const cards = [
        ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.chest-card',
        ),
      ];
      expect(cards).toHaveLength(28);
      expect(cards.every(card => !card.disabled)).toBe(true);
      expect(cards[0].getAttribute('aria-label')).toBe('Carta 1, boca abajo');
      expect(cards[0].querySelector('.chest-card-front')?.getAttribute('aria-hidden')).toBe('true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('reveals symbol on first pick and waits for second pick', async () => {
    vi.useFakeTimers();
    try {
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-action="begin"]')!
        .click();
      await vi.runAllTimersAsync();
      fixture.detectChanges();

      const cards = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.chest-card',
      );
      cards[0].click();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();

      expect(cards[0].getAttribute('aria-label')).not.toBe('Carta 1, boca abajo');
      expect(cards[0].disabled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders confirmed reward banner when game is won', async () => {
    const stubGame: ChestGame = {
      open: vi.fn().mockResolvedValue({
        attempt_id: 'att-1',
        cards: Array.from({ length: 28 }, (_, i) => ({ id: `c-${i}`, symbol: 'kotlin' })),
      }),
      begin: vi.fn().mockResolvedValue({ card_count: 28 }),
      pick: vi
        .fn()
        .mockResolvedValueOnce({
          state: 'FIRST',
          symbol: 'kotlin',
          reward: { status: 'NONE', amount: 0 },
        })
        .mockResolvedValueOnce({
          state: 'WON',
          symbol: 'kotlin',
          reward: { status: 'CONFIRMED', amount: 2, balance_after: 10 },
        }),
      getAttempt: vi.fn(),
      getStatus: vi.fn(),
      close: vi.fn(),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AssetCacheService, useValue: { load: vi.fn() } },
        { provide: CHEST_GAME, useValue: stubGame },
      ],
    });
    const wonFixture = TestBed.createComponent(ChestGameComponent);
    wonFixture.componentRef.setInput('courseId', 'course-a');
    let wonEmitted = false;
    wonFixture.componentInstance.won.subscribe(() => {
      wonEmitted = true;
    });
    await wonFixture.whenStable();
    wonFixture.detectChanges();

    vi.useFakeTimers();
    try {
      const root = wonFixture.nativeElement as HTMLElement;
      root.querySelector<HTMLButtonElement>('[data-action="begin"]')!.click();
      await vi.runAllTimersAsync();
      wonFixture.detectChanges();

      const cards = root.querySelectorAll<HTMLButtonElement>('.chest-card');
      cards[0].click();
      await vi.advanceTimersByTimeAsync(0);
      wonFixture.detectChanges();

      cards[1].click();
      await vi.runAllTimersAsync();
      wonFixture.detectChanges();

      expect(wonEmitted).toBe(true);
      expect(root.textContent).toContain('¡Encontraste una pareja!');
      expect(root.textContent).toContain('Se acreditaron 2 monedas a tu cuenta. Saldo actual: 10.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('handles pending reward and polls until confirmed', async () => {
    const stubGame: ChestGame = {
      open: vi.fn().mockResolvedValue({
        attempt_id: 'att-pending',
        cards: Array.from({ length: 28 }, (_, i) => ({ id: `c-${i}`, symbol: 'kotlin' })),
      }),
      begin: vi.fn().mockResolvedValue({ card_count: 28 }),
      pick: vi
        .fn()
        .mockResolvedValueOnce({
          state: 'FIRST',
          symbol: 'kotlin',
          reward: { status: 'NONE', amount: 0 },
        })
        .mockResolvedValueOnce({
          state: 'WON',
          symbol: 'kotlin',
          reward: { status: 'PENDING', amount: 2 },
        }),
      getAttempt: vi.fn().mockResolvedValue({
        state: 'WON',
        reward: { status: 'CONFIRMED', amount: 2, balance_after: 12 },
      }),
      getStatus: vi.fn(),
      close: vi.fn(),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AssetCacheService, useValue: { load: vi.fn() } },
        { provide: CHEST_GAME, useValue: stubGame },
      ],
    });
    const pendingFixture = TestBed.createComponent(ChestGameComponent);
    pendingFixture.componentRef.setInput('courseId', 'course-a');
    await pendingFixture.whenStable();
    pendingFixture.detectChanges();

    vi.useFakeTimers();
    try {
      const root = pendingFixture.nativeElement as HTMLElement;
      root.querySelector<HTMLButtonElement>('[data-action="begin"]')!.click();
      await vi.runAllTimersAsync();
      pendingFixture.detectChanges();

      const cards = root.querySelectorAll<HTMLButtonElement>('.chest-card');
      cards[0].click();
      await vi.advanceTimersByTimeAsync(0);
      pendingFixture.detectChanges();

      cards[1].click();
      // Wait for pick revealing animation
      await vi.advanceTimersByTimeAsync(700);
      pendingFixture.detectChanges();

      // At this point status is PENDING
      expect(root.textContent).toContain('Acreditando tus monedas en tu cuenta…');

      // Now advance timer to trigger pollReward interval
      await vi.advanceTimersByTimeAsync(1600);
      pendingFixture.detectChanges();

      expect(stubGame.getAttempt).toHaveBeenCalledWith('course-a', 'att-pending');
      expect(root.textContent).toContain('Se acreditaron 2 monedas a tu cuenta. Saldo actual: 12.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not render credited coins when reward amount is null on PENDING or FAILED states', async () => {
    const stubGame: ChestGame = {
      open: vi.fn().mockResolvedValue({
        attempt_id: 'att-failed',
        cards: Array.from({ length: 28 }, (_, i) => ({ id: `c-${i}`, symbol: 'kotlin' })),
      }),
      begin: vi.fn().mockResolvedValue({ card_count: 28 }),
      pick: vi
        .fn()
        .mockResolvedValueOnce({
          state: 'FIRST',
          symbol: 'kotlin',
          reward: { status: 'NONE', amount: null },
        })
        .mockResolvedValueOnce({
          state: 'WON',
          symbol: 'kotlin',
          reward: { status: 'PENDING', amount: null },
        }),
      getAttempt: vi.fn().mockResolvedValue({
        state: 'WON',
        reward: { status: 'FAILED', amount: null },
      }),
      getStatus: vi.fn(),
      close: vi.fn(),
    };

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AssetCacheService, useValue: { load: vi.fn() } },
        { provide: CHEST_GAME, useValue: stubGame },
      ],
    });
    const failedFixture = TestBed.createComponent(ChestGameComponent);
    failedFixture.componentRef.setInput('courseId', 'course-a');
    await failedFixture.whenStable();
    failedFixture.detectChanges();

    vi.useFakeTimers();
    try {
      const root = failedFixture.nativeElement as HTMLElement;
      root.querySelector<HTMLButtonElement>('[data-action="begin"]')!.click();
      await vi.runAllTimersAsync();
      failedFixture.detectChanges();

      const cards = root.querySelectorAll<HTMLButtonElement>('.chest-card');
      cards[0].click();
      await vi.advanceTimersByTimeAsync(0);
      failedFixture.detectChanges();

      cards[1].click();
      await vi.advanceTimersByTimeAsync(700);
      failedFixture.detectChanges();

      expect(root.textContent).toContain('Acreditando tus monedas en tu cuenta…');
      expect(root.textContent).not.toContain('Se acreditaron');

      await vi.advanceTimersByTimeAsync(1600);
      failedFixture.detectChanges();

      expect(root.textContent).not.toContain('Se acreditaron');
    } finally {
      vi.useRealTimers();
    }
  });
});
