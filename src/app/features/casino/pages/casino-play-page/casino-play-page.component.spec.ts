import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { BlackjackGameComponent } from '../../games/blackjack/blackjack-game.component';
import { RouletteGameComponent } from '../../games/roulette/roulette-game.component';
import { TrucoGameComponent } from '../../games/truco/truco-game.component';
import { CasinoPlayPageComponent } from './casino-play-page.component';

// Same inputs and outputs as the real games, without their tables.
@Component({
  selector: 'app-roulette-game',
  template: 'Mesa de Ruleta en preparación',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class RouletteGameStubComponent {
  readonly courseId = input<string>();
  readonly interrupted = input(false);
  readonly room = input<unknown>();
  readonly session = input<unknown>();
  readonly chipsChange = output<number>();
  readonly sessionChange = output<unknown>();
}

@Component({
  selector: 'app-blackjack-game',
  template: 'Mesa de Blackjack en preparación',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class BlackjackGameStubComponent {
  readonly courseId = input<string>();
  readonly room = input<unknown>();
  readonly session = input<unknown>();
  readonly chipsChange = output<number>();
  readonly sessionChange = output<unknown>();
}

@Component({
  selector: 'app-truco-game',
  template: 'Mesa de Truco en preparación',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TrucoGameStubComponent {
  readonly courseId = input<string>();
  readonly room = input<unknown>();
  readonly session = input<unknown>();
  readonly chipsChange = output<number>();
  readonly sessionChange = output<unknown>();
}

const BASE = '/api/market/courses/COURSE_1/casino';

const ROULETTE_ROOM = {
  room_id: 9,
  game: 'ROULETTE',
  name: 'Ruleta de los viernes',
  open_now: true,
  config: {
    min_buy_in: 20,
    max_buy_in: 200,
    max_cash_out: 600,
    min_bet: 5,
    max_bet_per_spin: 30,
    max_bet_by_type: { STRAIGHT: 5 },
    payout_by_type: { STRAIGHT: 35, RED: 1 },
  },
};

const wireSession = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  session_id: 42,
  external_id: 'ext-1',
  course_id: 'COURSE_1',
  room_id: 9,
  status: 'PENDING_HOLD',
  buy_in: 20,
  chips: 20,
  close_reason: null,
  payout_amount: null,
  last_activity_at: '2026-11-20T01:00:00Z',
  created_at: '2026-11-20T01:00:00Z',
  closed_at: null,
  ...overrides,
});

describe('CasinoPlayPageComponent', () => {
  let fixture: ComponentFixture<CasinoPlayPageComponent>;
  let http: HttpTestingController;

  const refreshWallet = vi.fn();

  /** `walletCoins`: the course balance the topbar reads; null while it is unknown. */
  function mount(walletCoins: number | null = null): HTMLElement {
    refreshWallet.mockClear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AccountingService,
          useValue: {
            userAccounting: {
              hasValue: (): boolean => walletCoins !== null,
              value: (): unknown => ({ courses: [{ courseId: 'COURSE_1', coins: walletCoins }] }),
            },
            refresh: refreshWallet,
          },
        },
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        {
          provide: CoursesService,
          useValue: {
            getMyActiveCohortsResource: (): unknown => ({
              value: signal({ content: [{ id: 'COURSE_1', courseBaseName: 'Programación IV' }] }),
              error: signal(undefined),
              isLoading: signal(false),
              reload: (): boolean => true,
            }),
          },
        },
      ],
    });
    // The games have their own specs: stub them so this one only follows the page flow.
    TestBed.overrideComponent(CasinoPlayPageComponent, {
      remove: { imports: [RouletteGameComponent, BlackjackGameComponent, TrucoGameComponent] },
      add: {
        imports: [RouletteGameStubComponent, BlackjackGameStubComponent, TrucoGameStubComponent],
      },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CasinoPlayPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    fixture.componentRef.setInput('roomId', '9');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function clickButton(label: string, scope = 'body'): void {
    const btn = Array.from(document.querySelectorAll(`${scope} button`)).find(b =>
      b.textContent?.trim().includes(label),
    ) as HTMLButtonElement | undefined;
    btn?.click();
  }

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('walks lobby -> buy chips (PENDING_HOLD) -> ACTIVE -> cash-out -> CLOSED summary', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [],
      page: { size: 20, number: 0, total_elements: 0, total_pages: 0 },
    });
    await settle();
    vi.useFakeTimers();

    expect(host.textContent).toContain('Comprá tus fichas para empezar');
    expect(host.textContent).toContain('1 ficha vale 1 moneda');

    // Buy chips -> 202 PENDING_HOLD
    clickButton('Comprar fichas');
    const openReq = http.expectOne(`${BASE}/rooms/9/sessions`);
    expect(openReq.request.method).toBe('POST');
    expect(openReq.request.body).toEqual({ buy_in: 20 });
    openReq.flush(wireSession({ status: 'PENDING_HOLD' }), {
      status: 202,
      statusText: 'Accepted',
    });
    fixture.detectChanges();

    expect(host.textContent).toContain('Preparando tus fichas');

    // Initial poll at t=0 returns ACTIVE
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'ACTIVE', chips: 20 }));
    fixture.detectChanges();

    expect(host.textContent).toContain('Mesa de Ruleta en preparación');
    expect(host.textContent).toContain('Retirarme');
    // The buy-in debit settled: the wallet is read again.
    expect(refreshWallet).toHaveBeenCalledTimes(1);

    // Cash out via HUD confirm modal
    clickButton('Retirarme');
    fixture.detectChanges();
    expect(document.body.textContent).toContain('¿Querés retirarte de la sala?');

    clickButton('Sí, retirarme', 'generic-confirm-modal');
    const cashOutReq = http.expectOne(`${BASE}/sessions/42/cash-out`);
    expect(cashOutReq.request.method).toBe('POST');
    cashOutReq.flush(
      wireSession({
        status: 'PAYOUT_PENDING',
        chips: 35,
        payout_amount: 35,
        close_reason: 'CASH_OUT',
      }),
    );
    fixture.detectChanges();

    expect(host.textContent).toContain('Resumen de tu sesión');
    expect(host.textContent).toContain('Acreditando monedas');

    // Poll completes to CLOSED
    http.expectOne(`${BASE}/sessions/42`).flush(
      wireSession({
        status: 'CLOSED',
        chips: 0,
        payout_amount: 35,
        close_reason: 'CASH_OUT',
      }),
    );
    fixture.detectChanges();

    expect(host.textContent).toContain('Monedas acreditadas');
    expect(host.textContent).toContain('20 monedas');
    expect(host.textContent).toContain('35 monedas');
    // The cash-out credit settled: the wallet is read again.
    expect(refreshWallet).toHaveBeenCalledTimes(2);
  });

  it('resumes an existing ACTIVE session for the room without showing the lobby', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [wireSession({ session_id: 77, status: 'ACTIVE', buy_in: 50, chips: 80 })],
      page: { size: 20, number: 0, total_elements: 1, total_pages: 1 },
    });
    await settle();

    expect(host.textContent).not.toContain('Comprá tus fichas para empezar');
    expect(host.textContent).toContain('Mesa de Ruleta en preparación');
    expect(host.textContent).toContain('80');
  });

  it('re-reads the session and leaves the table when cash-out finds it already closed', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [wireSession({ status: 'ACTIVE' })],
      page: { size: 20, number: 0, total_elements: 1, total_pages: 1 },
    });
    await settle();
    vi.useFakeTimers();

    clickButton('Retirarme');
    fixture.detectChanges();
    clickButton('Sí, retirarme', 'generic-confirm-modal');
    http.expectOne(`${BASE}/sessions/42/cash-out`).flush(
      {
        type: 'https://aulaquest.utn.edu.ar/errors/casino-session-not-active',
        title: 'casino-session-not-active',
        status: 409,
      },
      { status: 409, statusText: 'Conflict' },
    );
    http
      .expectOne(`${BASE}/sessions/42`)
      .flush(wireSession({ status: 'CLOSED', chips: 0, close_reason: 'CASH_OUT' }));
    fixture.detectChanges();

    expect(host.textContent).toContain('Resumen de tu sesión');
    expect(host.textContent).not.toContain('Retirarme');
  });

  it('shows the clamped buy-in in the exact field once it loses focus', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [],
      page: { size: 20, number: 0, total_elements: 0, total_pages: 0 },
    });
    await settle();

    const input = host.querySelector<HTMLInputElement>('.buy-in-input-row input')!;
    for (const raw of ['200', '9999']) {
      input.value = raw;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(input.value).toBe('200');
  });

  it('shows closed room notice and disables buy-in when openNow is false', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush({ ...ROULETTE_ROOM, open_now: false });
    http.expectOne(`${BASE}/sessions`).flush({
      content: [],
      page: { size: 20, number: 0, total_elements: 0, total_pages: 0 },
    });
    await settle();

    expect(host.textContent).toContain('La sala está cerrada ahora');
    const buyBtn = Array.from(host.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Comprar fichas'),
    )!;
    expect(buyBtn.disabled).toBe(true);
  });

  it('shows rejected buy-in state and allows returning to the lobby', async () => {
    const host = mount();

    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [],
      page: { size: 20, number: 0, total_elements: 0, total_pages: 0 },
    });
    await settle();
    vi.useFakeTimers();

    clickButton('Comprar fichas');
    http.expectOne(`${BASE}/rooms/9/sessions`).flush(wireSession({ status: 'PENDING_HOLD' }));
    http.expectOne(`${BASE}/sessions/42`).flush(wireSession({ status: 'REJECTED' }));
    fixture.detectChanges();

    expect(host.textContent).toContain('No se pudo completar la entrada');

    clickButton('Probar con otro monto');
    fixture.detectChanges();
    expect(host.textContent).toContain('Comprá tus fichas para empezar');
    expect(refreshWallet).toHaveBeenCalledTimes(1);
  });

  async function openLobby(walletCoins: number | null = null): Promise<HTMLElement> {
    const host = mount(walletCoins);
    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [],
      page: { size: 20, number: 0, total_elements: 0, total_pages: 0 },
    });
    await settle();
    return host;
  }

  function typeBuyIn(host: HTMLElement, raw: string): HTMLInputElement {
    const input = host.querySelector<HTMLInputElement>('.buy-in-input-row input')!;
    input.value = raw;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    return input;
  }

  it('shows the course wallet balance and caps the buy-in at it (A6)', async () => {
    const host = await openLobby(80);

    expect(host.textContent).toContain('Tenés 80 monedas en este curso.');
    expect(typeBuyIn(host, '150').value).toBe('80');
    expect(host.textContent).toContain('Ajustamos a 80, lo que tenés en tu billetera.');
  });

  it('treats a balance that is not a number as unknown and keeps the room limits (A6)', async () => {
    const host = await openLobby(Number.NaN);

    expect(host.textContent).not.toContain('Tenés');
    expect(host.textContent).toContain('Permitido: 20 a 200 monedas.');
  });

  it('disables "Comprar fichas" with the reason when the wallet cannot cover the minimum (A6)', async () => {
    const host = await openLobby(5);

    expect(host.textContent).toContain('necesitás al menos 20 monedas');
    const buyBtn = Array.from(host.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Comprar fichas'),
    )!;
    expect(buyBtn.disabled).toBe(true);
  });

  it('says why the exact amount was adjusted to the room limits (A7)', async () => {
    const host = await openLobby();

    expect(typeBuyIn(host, '5').value).toBe('20');
    expect(host.textContent).toContain('Ajustamos a 20, el mínimo de la sala.');
    expect(typeBuyIn(host, '999').value).toBe('200');
    expect(host.textContent).toContain('Ajustamos a 200, el máximo de la sala.');
  });

  it('speaks in coins in the lobby and offers a single way back (A8, A9)', async () => {
    const host = await openLobby();

    expect(host.querySelector('generic-slider')?.textContent).toContain('20 monedas');
    expect(host.textContent).not.toContain('Volver a las salas');
    expect(host.textContent).toContain('Detalle de la sala');
  });

  it('switches the page to the full-height game mode while the table is active (A3)', async () => {
    const host = mount();
    http.expectOne(`${BASE}/rooms/9`).flush(ROULETTE_ROOM);
    http.expectOne(`${BASE}/sessions`).flush({
      content: [wireSession({ status: 'ACTIVE' })],
      page: { size: 20, number: 0, total_elements: 1, total_pages: 1 },
    });
    await settle();

    expect(host.hasAttribute('data-shell-fullbleed')).toBe(true);
    expect(host.querySelector('.game-band app-casino-play-hud')).not.toBeNull();
  });
});
