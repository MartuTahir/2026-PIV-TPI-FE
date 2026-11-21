import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoRoomDetailPageComponent } from './casino-room-detail-page.component';

const BASE = '/api/market/courses/COURSE_1/casino';
const BANK = `${BASE}/manage/bank`;

const ROULETTE = {
  room_id: 9,
  game: 'ROULETTE',
  name: 'Ruleta de los viernes',
  status: 'DRAFT',
  version: 1,
  opens_at: '18:00:00',
  closes_at: '23:00:00',
  sessions_per_day: 3,
  idle_timeout_seconds: 600,
  turn_timeout_seconds: 60,
  config: {
    min_buy_in: 20,
    max_buy_in: 300,
    max_cash_out: 900,
    min_bet: 5,
    max_bet_per_spin: 30,
    max_bet_by_type: { STRAIGHT: 5 },
    payout_by_type: { STRAIGHT: 35, RED: 1 },
  },
};

const bank = (budget: number): object => ({
  bank_budget: budget,
  bank_balance: budget,
  bank_reserved: 0,
  bank_available: budget,
  refill_period: 'WEEK',
});

describe('CasinoRoomDetailPageComponent', () => {
  let fixture: ComponentFixture<CasinoRoomDetailPageComponent>;
  let http: HttpTestingController;

  function mount(staff: boolean): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => staff } },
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
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CasinoRoomDetailPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    fixture.componentRef.setInput('roomId', '9');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  /** Clicks the button whose text is exactly `text`, inside `scope` (the page by default). */
  function press(text: string, scope = 'body'): void {
    Array.from(document.querySelectorAll(`${scope} button`))
      .find(button => button.textContent.trim() === text)
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  const pressInModal = (text: string): void => press(text, 'generic-confirm-modal');

  it('shows a student the published room in second person (voseo) with units and disabled Play when closed', async () => {
    const host = mount(false);
    expect(host.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Cargando la sala',
    );

    http.expectOne(`${BASE}/rooms/9`).flush({
      room_id: 9,
      game: 'TRUCO',
      name: 'Truco de a cuatro',
      open_now: false,
      opens_at: '23:30:00',
      closes_at: '23:55:00',
      sessions_per_day: 3,
      turn_timeout_seconds: 30,
      config: {
        mode: 'TWO_VS_TWO',
        points: 30,
        with_flor: false,
        stake: 25,
        commission_percent: 5,
        wait_seconds: 300,
        disconnect_tolerance_seconds: 90,
      },
    });
    await settle();

    const text = host.textContent ?? '';
    expect(host.querySelector('h1, [role="heading"]')?.textContent).toContain('Truco de a cuatro');
    expect(text).toContain('Programación IV');
    expect(text).toContain('Cerrada · abre a las 23:30');
    expect(text).toContain('Entre alumnos');
    expect(text).toContain('Ponés 25 monedas');
    expect(text).toContain('sumás 23 monedas');
    expect(text).toContain('25 monedas');
    expect(text).toContain('Hasta 3 sesiones');
    expect(text).not.toContain('por alumno');
    expect(text).toContain('2 contra 2');
    expect(text).toContain('A 30 puntos, sin flor');
    expect(text).toContain('5 %');
    expect(text).toContain('5 minutos');
    // Play is disabled with the opening time when the room is closed.
    expect(host.querySelector('a[href="/game-rooms/COURSE_1/rooms/9/play"]')).toBeNull();
    const disabledPlay = host.querySelector<HTMLButtonElement>('.head-actions button');
    expect(disabledPlay?.disabled).toBe(true);
    expect(disabledPlay?.textContent).toContain('Jugar · abre a las 23:30');
    // The bank is a figure for the staff only.
    expect(text).not.toContain('Banca');
    // No raw contract key reaches the screen.
    expect(text).not.toMatch(/with_flor|withFlor|TWO_VS_TWO|commission_percent/);
  });

  it('shows a student roulette detail in voseo with coin units on entry and max cash-out', async () => {
    const host = mount(false);

    http.expectOne(`${BASE}/rooms/9`).flush({ ...ROULETTE, status: undefined, open_now: true });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Abierta');
    expect(text).toContain('Entrás con 20 a 300 monedas y apostás 5 a 30 fichas por giro.');
    expect(text).not.toContain('Un alumno entra');
    expect(text).toContain('20 a 300 monedas');
    expect(text).toContain('900 monedas');
    expect(
      host.querySelector('a[href="/game-rooms/COURSE_1/rooms/9/play"]')?.textContent,
    ).toContain('Jugar');
  });

  it('shows the staff what a round costs the bank and the rules of the game', async () => {
    const host = mount(true);

    http.expectOne(BANK).flush(bank(4200));
    http.expectOne(`${BASE}/manage/rooms/9`).flush({
      room_id: 9,
      game: 'BLACKJACK',
      name: 'Blackjack',
      status: 'PAUSED',
      turn_timeout_seconds: 30,
      config: {
        min_buy_in: 20,
        max_buy_in: 300,
        max_cash_out: 600,
        min_bet: 5,
        max_bet: 30,
        seats: 5,
        blackjack_payout: 'THREE_TO_TWO',
        allow_double: true,
        allow_split: true,
        allow_insurance: false,
        dealer_hits_soft_17: true,
        decks: 6,
        betting_window_seconds: 15,
      },
    });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Pausada');
    expect(text).toContain('La sala está pausada');
    expect(text).toContain('Pago máximo por ronda');
    // 30 × 4 (split and double) × 5 seats.
    expect(text).toContain('600 monedas');
    expect(text).toContain('14 % del presupuesto de la banca');
    expect(text).not.toContain('Supera la banca');
    expect(text).toContain('Reglas de la mesa');
    expect(text).toContain('3 a 2');
    expect(text).toContain('La banca pide con 17 blando');
    expect(text).toContain('Las sesiones que ya están abiertas siguen');
  });

  it('warns before publishing a room the bank cannot pay, as tpi-market would refuse it', async () => {
    const host = mount(true);

    http.expectOne(BANK).flush(bank(500));
    http.expectOne(`${BASE}/manage/rooms/9`).flush(ROULETTE);
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Antes de publicar');
    expect(text).toContain('hacen falta 1.050 monedas y el presupuesto es de 500');
    expect(text).toContain('Supera la banca');
    // The roulette lists its bet types by group, the ones not offered included.
    expect(text).toContain('Tipos de apuesta y pagos');
    expect(text).toContain('35 a 1');
    expect(text).toContain('No se ofrece');
    // A draft has no open session to warn about.
    expect(text).not.toContain('Las sesiones que ya están abiertas');
  });

  it('asks to set the bank up when the course has none', async () => {
    const host = mount(true);

    http
      .expectOne(BANK)
      .flush(
        { type: 'https://tpi/problems/casino-bank-not-configured', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    http.expectOne(`${BASE}/manage/rooms/9`).flush(ROULETTE);
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('El curso todavía no tiene banca');
    // Without a bank there is no payout to compare: the strip shows a game figure.
    expect(text).toContain('Tipos de apuesta');
  });

  it('says the room is gone on a 404, with the way back and no retry', async () => {
    const host = mount(false);

    http
      .expectOne(`${BASE}/rooms/9`)
      .flush({ type: 'casino-room-not-found' }, { status: 404, statusText: 'Not Found' });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('No encontramos esta sala');
    expect(text).not.toContain('Reintentar');
    expect(host.querySelector('[role="alert"] a')?.getAttribute('href')).toBe(
      '/game-rooms/COURSE_1',
    );
  });

  function truco(status: string): object {
    return {
      room_id: 9,
      game: 'TRUCO',
      name: 'Truco',
      status,
      version: 2,
      config: { mode: 'ONE_VS_ONE', points: 15, with_flor: false, stake: 10 },
    };
  }

  it('shows a student the Play action and no staff actions when open', async () => {
    const host = mount(false);

    http.expectOne(`${BASE}/rooms/9`).flush({ ...truco('PUBLISHED'), status: undefined });
    await settle();

    const text = host.textContent ?? '';
    expect(text).not.toContain('Editar');
    expect(text).not.toContain('Publicar');
    expect(text).not.toContain('Eliminar');
    const playLink = Array.from(host.querySelectorAll('a')).find(link =>
      link.textContent.includes('Jugar'),
    );
    expect(playLink?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/9/play');
  });

  it('publishes a draft only after the confirmation, and tells why the publish failed', async () => {
    const host = mount(true);

    http.expectOne(BANK).flush(bank(4200));
    http.expectOne(`${BASE}/manage/rooms/9`).flush(truco('DRAFT'));
    await settle();

    const edit = Array.from(host.querySelectorAll('a')).find(link =>
      link.textContent.includes('Editar sala'),
    );
    expect(edit?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/9/edit');
    expect(host.textContent).not.toContain('Pausar');

    press('Publicar sala');
    await settle();
    http.expectNone(`${BASE}/manage/rooms/9/publish`);
    expect(document.body.textContent).toContain('¿Publicar la sala?');

    // Cancelling sends nothing.
    pressInModal('Cancelar');
    await settle();
    http.expectNone(`${BASE}/manage/rooms/9/publish`);

    press('Publicar sala');
    await settle();
    pressInModal('Publicar');
    const publish = http.expectOne(`${BASE}/manage/rooms/9/publish`);
    expect(publish.request.method).toBe('POST');
    publish.flush(
      { type: 'https://tpi/problems/casino-bank-insufficient', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(host.textContent).toContain('La banca del curso no cubre el pago máximo de esta sala');

    press('Publicar sala');
    await settle();
    pressInModal('Publicar');
    http.expectOne(`${BASE}/manage/rooms/9/publish`).flush(truco('PUBLISHED'));
    TestBed.tick();
    http.expectOne(`${BASE}/manage/rooms/9`).flush(truco('PUBLISHED'));
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Publicada');
    expect(text).toContain('Pausar sala');
    // A published room is paused before it can be deleted.
    expect(text).not.toContain('Eliminar');
    expect(text).not.toContain('La banca del curso no cubre');
  });

  it('pauses a published room after the confirmation', async () => {
    mount(true);
    http.expectOne(BANK).flush(bank(4200));
    http.expectOne(`${BASE}/manage/rooms/9`).flush(truco('PUBLISHED'));
    await settle();

    press('Pausar sala');
    await settle();
    expect(document.body.textContent).toContain('¿Pausar la sala?');
    http.expectNone(`${BASE}/manage/rooms/9/pause`);

    pressInModal('Pausar');
    http.expectOne(`${BASE}/manage/rooms/9/pause`).flush(truco('PAUSED'));
    TestBed.tick();
    http.expectOne(`${BASE}/manage/rooms/9`).flush(truco('PAUSED'));
    await settle();

    expect(document.body.textContent).toContain('Pausada');
  });

  it('deletes a paused room only after the confirmation, then goes back to the list', async () => {
    mount(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.expectOne(BANK).flush(bank(4200));
    http.expectOne(`${BASE}/manage/rooms/9`).flush(truco('PAUSED'));
    await settle();

    press('Eliminar sala');
    await settle();
    http.expectNone(request => request.method === 'DELETE');
    expect(document.body.textContent).toContain('¿Eliminar la sala «Truco»?');

    pressInModal('Eliminar sala');
    const removal = http.expectOne(`${BASE}/manage/rooms/9`);
    expect(removal.request.method).toBe('DELETE');
    removal.flush(null, { status: 204, statusText: 'No Content' });
    await settle();

    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1');
  });
});
