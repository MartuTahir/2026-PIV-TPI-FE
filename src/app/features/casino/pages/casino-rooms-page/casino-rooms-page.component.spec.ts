import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GenericTimeChart } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { StaffEconomyService } from '../../../accounting/data-access/staff-economy.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoBankSummaryComponent } from '../../ui/casino-bank-summary/casino-bank-summary.component';
import { CasinoTimeChartStub } from '../../ui/casino-bank-summary/casino-time-chart.testing';
import { CasinoRoomCardComponent } from '../../ui/casino-room-card/casino-room-card.component';
import { CasinoRoomsPageComponent } from './casino-rooms-page.component';

const BASE = '/api/market/courses/COURSE_1/casino';
const ROOMS = `${BASE}/rooms?page=0&size=12`;
const MANAGE_ROOMS = `${BASE}/manage/rooms?page=0&size=12`;
const LIVE = `${BASE}/manage/live`;
const BANK = {
  bank_budget: 5000,
  bank_balance: 4870,
  bank_reserved: 35,
  bank_available: 4835,
  refill_period: 'WEEK',
  max_net_win_day: 200,
};
const NOBODY = { players_now: 0, rooms_with_players: 0, open_tables: 0 };
// Friday 20 November 2026, 14:20 in Argentina: this week runs from Monday 16.
const NOW = new Date('2026-11-20T17:20:00Z');
const WEEK = `from=2026-11-16&to=2026-11-20`;
const SUMMARY = `${BASE}/manage/summary?${WEEK}`;
const HISTORY = `${BASE}/manage/bank/balance-history?${WEEK}&granularity=DAY`;
const WEEK_SUMMARY = {
  total_buy_ins: 6830,
  total_payouts: 7210,
  net_issuance: 380,
  session_count: 96,
  round_count: 1184,
  top_winners: [
    { student_id: 's1', net_chips: 420 },
    { student_id: 's-gone', net_chips: 260 },
  ],
  top_losers: [{ student_id: 's2', net_chips: -380 }],
};
const WEEK_POINTS = [
  { period_start: '2026-11-16T03:00:00Z', at: '2026-11-17T03:00:00Z', balance: 5000 },
  { period_start: '2026-11-17T03:00:00Z', at: '2026-11-18T03:00:00Z', balance: 4810 },
  { period_start: '2026-11-20T03:00:00Z', at: '2026-11-20T17:20:00Z', balance: 4835 },
];

const ROULETTE_CONFIG = {
  min_buy_in: 10,
  max_buy_in: 100,
  max_cash_out: 300,
  min_bet: 1,
  max_bet_per_spin: 10,
  max_bet_by_type: {},
  payout_by_type: { STRAIGHT: 35 },
};

function page(content: object[]): object {
  return {
    content,
    page: { size: 12, number: 0, total_elements: content.length, total_pages: 1 },
  };
}

describe('CasinoRoomsPageComponent', () => {
  let fixture: ComponentFixture<CasinoRoomsPageComponent>;
  let http: HttpTestingController;
  let openTab: string | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  function mount(staff: boolean, tab?: string): HTMLElement {
    openTab = tab;
    TestBed.overrideComponent(CasinoBankSummaryComponent, {
      remove: { imports: [GenericTimeChart] },
      add: { imports: [CasinoTimeChartStub] },
    });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => staff } },
        {
          provide: StaffEconomyService,
          useValue: {
            rosterResource: (): unknown => ({
              value: signal([
                { userId: 's1', name: 'Lucía Ferreyra' },
                { userId: 's2', name: 'Bruno Paz' },
              ]),
              hasValue: (): boolean => true,
              error: signal(undefined),
              isLoading: signal(false),
              reload: (): boolean => true,
            }),
          },
        },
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
    fixture = TestBed.createComponent(CasinoRoomsPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    if (tab) fixture.componentRef.setInput('tab', tab);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** The reads of the staff page; the bank tab also reads the summary and the balance of the week. */
  function flushStaff(
    rooms: object[],
    bank: { body: object; status?: number } = { body: BANK },
    live: object = NOBODY,
    summary: { body: object; status?: number } = { body: WEEK_SUMMARY },
  ): void {
    http.expectOne(MANAGE_ROOMS).flush(page(rooms));
    http
      .expectOne(`${BASE}/manage/bank`)
      .flush(bank.body, bank.status ? { status: bank.status, statusText: '' } : undefined);
    http.expectOne(LIVE).flush(live);
    if (openTab !== 'bank') return;
    http
      .expectOne(SUMMARY)
      .flush(summary.body, summary.status ? { status: summary.status, statusText: '' } : undefined);
    http.expectOne(HISTORY).flush(WEEK_POINTS);
  }

  const button = (text: string): HTMLButtonElement | undefined =>
    Array.from(document.querySelectorAll('button')).find(item => item.textContent.trim() === text);

  const roomCard = (): CasinoRoomCardComponent =>
    fixture.debugElement.query(By.directive(CasinoRoomCardComponent))
      .componentInstance as CasinoRoomCardComponent;

  afterEach(() => http.verify());

  it('announces the back link in Spanish without English prefix', async () => {
    const host = mount(false);
    http.expectOne(ROOMS).flush(page([]));
    await settle();

    const backLink = host.querySelector('generic-page-header a.back');
    expect(backLink?.getAttribute('aria-label')).toBe('Volver a Todos los cursos');
    expect(backLink?.getAttribute('aria-label')).not.toContain('Back to');
  });

  it('shows a student open and closed visual cards with Play and Rules, and never asks for the bank', async () => {
    const host = mount(false);
    expect(host.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Cargando las salas',
    );

    http.expectOne(ROOMS).flush(
      page([
        {
          room_id: 7,
          game: 'ROULETTE',
          name: 'Ruleta de los viernes',
          open_now: true,
          sessions_per_day: 3,
          config: ROULETTE_CONFIG,
        },
        {
          room_id: 8,
          game: 'ROULETTE',
          name: 'Ruleta nocturna',
          open_now: false,
          opens_at: '23:30:00',
          closes_at: '23:55:00',
          config: ROULETTE_CONFIG,
        },
      ]),
    );
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Programación IV');
    expect(text).toContain('Ruleta de los viernes');
    expect(text).toContain('Abierta');
    expect(text).toContain('De 10 a 100 monedas');
    expect(text).toContain('Cerrada · abre a las 23:30');
    expect(text).toContain('Abre a las 23:30');
    expect(text).not.toContain('Banca del curso');

    const play = host.querySelector('a[aria-label="Jugar en Ruleta de los viernes"]');
    expect(play?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/7/play');
    const rules = host.querySelector('a[aria-label="Ver reglas de Ruleta de los viernes"]');
    expect(rules?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/7');
    expect(host.querySelector('a[href="/game-rooms/COURSE_1/rooms/8/play"]')).toBeNull();
  });

  it('shows the staff the rooms tab: who is playing, the bank line and every room', async () => {
    const host = mount(true);

    flushStaff(
      [
        {
          room_id: 7,
          game: 'ROULETTE',
          name: 'Ruleta',
          status: 'PUBLISHED',
          players_now: 3,
          open_tables: 0,
          config: ROULETTE_CONFIG,
        },
      ],
      { body: BANK },
      { players_now: 9, rooms_with_players: 4, open_tables: 3 },
    );
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('9 alumnos jugando ahora en 4 salas');
    expect(text).toContain('Banca: 4.835 disponibles de 5.000');
    expect(text).toContain('Publicada');
    expect(text).toContain('3 alumnos jugando');
    expect(text).toContain('1 sala');
    // The bank and the summary in full live in the other tab.
    expect(text).not.toContain('Resumen del casino');
    expect(host.querySelector('a.room-link')?.getAttribute('href')).toBe(
      '/game-rooms/COURSE_1/rooms/7',
    );
    const newRoom = Array.from(host.querySelectorAll('a')).find(link =>
      link.textContent.includes('Nueva sala'),
    );
    expect(newRoom?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/new');
  });

  it('links each tab, and opens the bank, its movement this week and the students with ?tab=bank', async () => {
    const host = mount(true, 'bank');
    flushStaff([]);
    await settle();

    const tabs = Array.from(host.querySelectorAll('generic-nav-tabs a'));
    expect(tabs.map(tab => tab.textContent.trim())).toEqual(['Salas', 'Banca y resumen']);
    expect(tabs[0].getAttribute('href')).toBe('/');
    expect(tabs[1].getAttribute('href')).toBe('/?tab=bank');

    const text = host.textContent ?? '';
    expect(text).toContain('Banca del curso');
    expect(text).toContain('Se recarga los lunes');
    expect(text).toContain('4.835');
    expect(text).toContain('Ganar hasta 200 por día');
    expect(text).toContain('Saldo de la banca esta semana: de 5.000 a 4.835 monedas');
    expect(text).toContain('7.210');
    expect(text).toContain('+380');
    expect(text).toContain('12 rondas por sesión');
    expect(text).toContain('Esta semana, los alumnos se llevaron 380 monedas más');
    expect(text).toContain('Lucía Ferreyra');
    expect(text).toContain('Alumno sin nombre');
    expect(text).toContain('Bruno Paz');
    expect(text).not.toContain('Buscar salas por nombre');
  });

  it('asks the summary and the balance of another period, hour by hour for today', async () => {
    const host = mount(true, 'bank');
    flushStaff([]);
    await settle();

    fixture.componentInstance.period.set('today');
    TestBed.tick();
    http.expectOne(`${BASE}/manage/summary?from=2026-11-20&to=2026-11-20`).flush(WEEK_SUMMARY);
    http
      .expectOne(
        `${BASE}/manage/bank/balance-history?from=2026-11-20&to=2026-11-20&granularity=HOUR`,
      )
      .flush([]);
    await settle();
    expect(host.textContent).toContain('La banca no tuvo movimientos en este período.');

    fixture.componentInstance.period.set('course');
    TestBed.tick();
    http.expectOne(`${BASE}/manage/summary`).flush(WEEK_SUMMARY);
    http.expectOne(`${BASE}/manage/bank/balance-history?granularity=DAY`).flush(WEEK_POINTS);
    await settle();
    expect(host.textContent).toContain('En todo el curso, los alumnos se llevaron');
  });

  it('says nobody is playing, and warns when the bank no longer covers a published room', async () => {
    const host = mount(true);
    flushStaff(
      [
        // One spin can pay 10 × 35 = 350 coins.
        {
          room_id: 7,
          game: 'ROULETTE',
          name: 'Ruleta',
          status: 'PUBLISHED',
          config: ROULETTE_CONFIG,
        },
        {
          room_id: 8,
          game: 'ROULETTE',
          name: 'Borrador',
          status: 'DRAFT',
          config: ROULETTE_CONFIG,
        },
      ],
      { body: { ...BANK, bank_available: 100 } },
    );
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Nadie está jugando ahora');
    expect(text).toContain('La banca se está quedando corta');
    expect(text).toContain('la sala «Ruleta» necesita más');
    expect(text).not.toContain('«Borrador»');
    expect(text).toContain('Banca corta');
    expect(text).toContain('Se está quedando corta');
  });

  it('tells the staff the course has no rooms and no bank yet', async () => {
    const host = mount(true);
    flushStaff([], { body: { type: 'casino-bank-not-configured', status: 409 }, status: 409 });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Este curso todavía no tiene salas');
    expect(text).toContain('Banca sin configurar');
    expect(text).toContain('No se pueden publicar salas de ruleta ni de blackjack.');
    expect(text).toContain('Crear la primera sala');
  });

  it('tells the bank tab when the course has no bank and the summary fails', async () => {
    const host = mount(true, 'bank');
    flushStaff(
      [],
      { body: { type: 'casino-bank-not-configured', status: 409 }, status: 409 },
      NOBODY,
      { body: {}, status: 500 },
    );
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Este curso todavía no tiene banca');
    expect(text).toContain('No pudimos cargar el resumen');
  });

  it('searches on Enter and filters by game and status on the server, from the first page', async () => {
    const host = mount(true);
    flushStaff([]);
    await settle();

    fixture.componentInstance.searchQuery.set('  ruleta ');
    host
      .querySelector('generic-search-field')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    TestBed.tick();
    http.expectOne(`${BASE}/manage/rooms?page=0&size=12&search=ruleta`).flush(page([]));
    await settle();
    expect(host.textContent).toContain('Ninguna sala coincide con «ruleta»');

    fixture.componentInstance.gameFilter.set('BLACKJACK');
    fixture.componentInstance.statusFilter.set('PAUSED');
    TestBed.tick();
    http
      .expectOne(`${BASE}/manage/rooms?page=0&size=12&search=ruleta&game=BLACKJACK&status=PAUSED`)
      .flush(page([]));
    await settle();

    button('Limpiar filtros')?.click();
    TestBed.tick();
    http.expectOne(MANAGE_ROOMS).flush(page([]));
    await settle();
    expect(host.textContent).toContain('Este curso todavía no tiene salas');
  });

  it('asks before pausing a room, then refreshes the list and who is playing', async () => {
    mount(true);
    flushStaff([
      {
        room_id: 7,
        game: 'ROULETTE',
        name: 'Ruleta',
        status: 'PUBLISHED',
        config: ROULETTE_CONFIG,
      },
    ]);
    await settle();

    roomCard().pick({ id: 'pause', label: 'Pausar' });
    await settle();
    expect(document.body.textContent).toContain('¿Pausar la sala?');
    http.expectNone(`${BASE}/manage/rooms/7/pause`);

    button('Pausar')?.click();
    TestBed.tick();
    const pause = http.expectOne(`${BASE}/manage/rooms/7/pause`);
    expect(pause.request.method).toBe('POST');
    pause.flush({ room_id: 7, game: 'ROULETTE', name: 'Ruleta', status: 'PAUSED' });
    TestBed.tick();
    http.expectOne(MANAGE_ROOMS).flush(page([]));
    http.expectOne(LIVE).flush(NOBODY);
    await settle();
  });

  it('sends nothing when the confirmation is cancelled', async () => {
    mount(true);
    flushStaff([
      {
        room_id: 8,
        game: 'ROULETTE',
        name: 'Borrador',
        status: 'DRAFT',
        config: ROULETTE_CONFIG,
      },
    ]);
    await settle();

    roomCard().pick({ id: 'delete', label: 'Eliminar' });
    await settle();
    expect(document.body.textContent).toContain('¿Eliminar la sala «Borrador»?');
    button('Cancelar')?.click();
    await settle();
    http.expectNone(`${BASE}/manage/rooms/8`);
  });

  it('tells a student there are no published rooms', async () => {
    const host = mount(false);

    http.expectOne(ROOMS).flush(page([]));
    await settle();

    expect(host.textContent).toContain('No hay salas publicadas');
  });

  it('shows only the access error when the course refuses the person', async () => {
    const host = mount(true);

    http.expectOne(MANAGE_ROOMS).flush({}, { status: 403, statusText: 'Forbidden' });
    http.expectOne(`${BASE}/manage/bank`).flush({}, { status: 403, statusText: 'Forbidden' });
    http.expectOne(LIVE).flush({}, { status: 403, statusText: 'Forbidden' });
    await settle();

    const text = host.textContent ?? '';
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(text).toContain('No tenés acceso a las salas de este curso');
    expect(text).not.toContain('Reintentar');
    expect(text).not.toContain('Banca del curso');
  });

  it('offers a retry when the rooms cannot be reached', async () => {
    const host = mount(false);

    http.expectOne(ROOMS).error(new ProgressEvent('error'));
    await settle();

    expect(host.textContent).toContain('No pudimos cargar la Sala de Juegos');
    const retry = Array.from(host.querySelectorAll('button')).find(button =>
      button.textContent.includes('Reintentar'),
    );
    retry?.click();
    // The retry is in flight: waiting for stability here would wait for its answer.
    TestBed.tick();

    http.expectOne(ROOMS).flush(page([]));
    await settle();
    expect(host.textContent).toContain('No hay salas publicadas');
  });

  it('says the casino is not available when the rooms list answers 404', async () => {
    const host = mount(false);

    http.expectOne(ROOMS).flush({}, { status: 404, statusText: 'Not Found' });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('El casino no está disponible en este curso');
    expect(text).not.toContain('No encontramos esta sala');
    expect(text).toContain('Reintentar');
  });

  it('shows a student no staff action at all', async () => {
    const host = mount(false);

    http.expectOne(ROOMS).flush(page([]));
    await settle();

    const text = host.textContent ?? '';
    expect(text).not.toContain('Crear sala');
    expect(text).not.toContain('Configurar banca');
    expect(host.querySelector('app-casino-bank-drawer')).toBeNull();
  });

  it('lets the staff set the bank up and top it up from the bank tab', async () => {
    mount(true, 'bank');
    const bank = {
      bank_budget: 5000,
      bank_balance: 4000,
      bank_reserved: 0,
      bank_available: 4000,
      refill_period: 'COHORT',
      max_net_win_day: 200,
    };
    const press = (text: string): void =>
      Array.from(document.querySelectorAll('button'))
        .find(button => button.textContent.trim() === text)
        ?.click();
    const field = (label: string): HTMLInputElement => {
      const input = Array.from(document.querySelectorAll('generic-input'))
        .find(item => item.querySelector('label')?.textContent.includes(label))
        ?.querySelector('input');
      if (!input) throw new Error('No field labelled ' + label);
      return input;
    };
    const send = async (): Promise<void> => {
      document
        .querySelector('app-casino-bank-drawer form, generic-drawer form, form.body')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };

    http.expectOne(MANAGE_ROOMS).flush(page([]));
    http.expectOne(`${BASE}/manage/bank`).flush(bank);
    http.expectOne(LIVE).flush(NOBODY);
    http.expectOne(SUMMARY).flush(WEEK_SUMMARY);
    http.expectOne(HISTORY).flush(WEEK_POINTS);
    await settle();

    press('Configurar');
    await settle();
    expect(field('Presupuesto').value).toBe('5000');
    field('Presupuesto').value = '8000';
    field('Presupuesto').dispatchEvent(new Event('input'));
    await send();

    const config = http.expectOne(`${BASE}/manage/bank`);
    expect(config.request.method).toBe('PUT');
    expect(JSON.parse(JSON.stringify(config.request.body))).toEqual({
      bank_budget: 8000,
      refill_period: 'COHORT',
      max_net_win_day: 200,
    });
    config.flush({ ...bank, bank_budget: 8000 });
    TestBed.tick();
    http.expectOne(`${BASE}/manage/bank`).flush({ ...bank, bank_budget: 8000 });
    // The chart reads the balance again with the new bank.
    http.expectOne(HISTORY).flush(WEEK_POINTS);
    await settle();

    press('Recargar');
    await settle();
    await send();
    // An empty amount never leaves the drawer.
    http.expectNone(`${BASE}/manage/bank/top-ups`);
    field('Monedas a sumar').value = '500';
    field('Monedas a sumar').dispatchEvent(new Event('input'));
    await send();

    const topUp = http.expectOne(`${BASE}/manage/bank/top-ups`);
    expect(topUp.request.body).toEqual({ amount: 500 });
    topUp.flush(
      { type: 'casino-bank-not-configured', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(document.body.textContent).toContain('El curso todavía no tiene banca');
  });
});
