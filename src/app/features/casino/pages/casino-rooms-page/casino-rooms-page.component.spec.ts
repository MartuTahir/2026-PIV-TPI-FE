import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoRoomsPageComponent } from './casino-rooms-page.component';

const BASE = '/api/market/courses/COURSE_1/casino';
const ROOMS = `${BASE}/rooms?page=0&size=12`;
const MANAGE_ROOMS = `${BASE}/manage/rooms?page=0&size=12`;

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
    fixture = TestBed.createComponent(CasinoRoomsPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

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

  it('shows the staff every room with its status, detail/edit actions, the bank and the summary', async () => {
    const host = mount(true);

    http.expectOne(MANAGE_ROOMS).flush(
      page([
        {
          room_id: 7,
          game: 'ROULETTE',
          name: 'Ruleta',
          status: 'DRAFT',
          config: ROULETTE_CONFIG,
        },
      ]),
    );
    http.expectOne(`${BASE}/manage/bank`).flush({
      bank_budget: 5000,
      bank_balance: 4870,
      bank_reserved: 35,
      bank_available: 4835,
      refill_period: 'WEEK',
      max_net_win_day: 200,
    });
    http.expectOne(`${BASE}/manage/summary`).flush({
      total_buy_ins: 400,
      total_payouts: 425,
      net_issuance: 25,
      session_count: 12,
      round_count: 90,
    });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Borrador');
    expect(text).toContain('Banca del curso');
    expect(text).toContain('4.835 monedas');
    expect(text).toContain('Cada lunes, hasta el presupuesto');
    // A cap the teacher left out reads as no cap, not as zero.
    expect(text).toContain('Sin límite');
    expect(text).toContain('Resumen del casino');
    expect(text).toContain('25 monedas');
    expect(text).toContain('90');
    expect(host.querySelector('a[href="/game-rooms/COURSE_1/rooms/7"]')?.textContent).toContain(
      'Ver detalle',
    );
    expect(
      host.querySelector('a[href="/game-rooms/COURSE_1/rooms/7/edit"]')?.textContent,
    ).toContain('Editar');
  });

  it('tells the staff the course has no rooms and no bank yet', async () => {
    const host = mount(true);

    http.expectOne(MANAGE_ROOMS).flush(page([]));
    http
      .expectOne(`${BASE}/manage/bank`)
      .flush({ type: 'casino-bank-not-configured', status: 409 }, { status: 409, statusText: '' });
    http.expectOne(`${BASE}/manage/summary`).flush({}, { status: 500, statusText: 'Server Error' });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Este curso todavía no tiene salas');
    expect(text).toContain('Este curso todavía no tiene banca');
    expect(text).toContain('No pudimos cargar el resumen');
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
    http.expectOne(`${BASE}/manage/summary`).flush({}, { status: 403, statusText: 'Forbidden' });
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

  it('lets the staff start a room, set the bank up and top it up', async () => {
    const host = mount(true);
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
    http.expectOne(`${BASE}/manage/summary`).flush({});
    await settle();

    const create = Array.from(host.querySelectorAll('a')).find(link =>
      link.textContent.includes('Crear sala'),
    );
    expect(create?.getAttribute('href')).toBe('/game-rooms/COURSE_1/rooms/new');

    press('Configurar banca');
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
