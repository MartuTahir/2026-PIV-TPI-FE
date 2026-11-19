import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { CasinoRoomFormPageComponent } from './casino-room-form-page.component';

const BASE = '/api/market/courses/COURSE_1/casino/manage';

const ROULETTE_CONFIG = {
  min_buy_in: 10,
  max_buy_in: 100,
  max_cash_out: 300,
  min_bet: 1,
  max_bet_per_spin: 10,
  max_bet_by_type: { STRAIGHT: 5 },
  payout_by_type: { STRAIGHT: 35, RED: 1 },
};

const TRUCO_CONFIG = {
  mode: 'ONE_VS_ONE',
  points: 15,
  with_flor: false,
  stake: 10,
  commission_percent: 0,
  wait_seconds: 300,
  disconnect_tolerance_seconds: 120,
};

function template(game: string, difficulty: string, config: object): object {
  return {
    template: difficulty,
    game,
    name: `${game} ${difficulty}`,
    sessions_per_day: 3,
    turn_timeout_seconds: 60,
    idle_timeout_seconds: 600,
    config,
  };
}

function savedRoom(version: number): object {
  return {
    room_id: 9,
    game: 'TRUCO',
    name: 'Truco de a dos',
    status: 'DRAFT',
    sessions_per_day: 3,
    turn_timeout_seconds: 30,
    idle_timeout_seconds: 600,
    config: TRUCO_CONFIG,
    version,
  };
}

describe('CasinoRoomFormPageComponent', () => {
  let fixture: ComponentFixture<CasinoRoomFormPageComponent>;
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  function mount(staff: boolean, roomId?: string): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideSpanishI18n(),
        { provide: PermissionsService, useValue: { can: (): boolean => staff } },
        {
          provide: CoursesService,
          useValue: { getMyActiveCohortsResource: (): object => ({ value: () => undefined }) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(CasinoRoomFormPageComponent);
    fixture.componentRef.setInput('courseId', 'COURSE_1');
    if (roomId) fixture.componentRef.setInput('roomId', roomId);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function field(host: HTMLElement, label: string): HTMLInputElement {
    const found = Array.from(host.querySelectorAll('generic-input')).find(input =>
      input.querySelector('label')?.textContent.includes(label),
    );
    const input = found?.querySelector('input');
    if (!input) throw new Error('No field labelled ' + label);
    return input;
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(host: HTMLElement): Promise<void> {
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  function press(host: HTMLElement, text: string): void {
    Array.from(host.querySelectorAll('button'))
      .find(button => button.textContent.trim() === text)
      ?.click();
  }

  afterEach(() => http.verify());

  it('creates a draft from the easy roulette template', async () => {
    const host = mount(true);

    http
      .expectOne(`${BASE}/templates?game=ROULETTE`)
      .flush([
        template('ROULETTE', 'EASY', ROULETTE_CONFIG),
        template('ROULETTE', 'HARD', { ...ROULETTE_CONFIG, min_buy_in: 50, max_buy_in: 1000 }),
      ]);
    await settle();

    expect(field(host, 'Nombre de la sala').value).toBe('ROULETTE EASY');
    expect(field(host, 'Entrada mínima').value).toBe('10');
    type(field(host, 'Nombre de la sala'), 'Ruleta del viernes');
    await submit(host);

    const request = http.expectOne(`${BASE}/rooms`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      game: 'ROULETTE',
      template: 'EASY',
      name: 'Ruleta del viernes',
      opens_at: null,
      closes_at: null,
      sessions_per_day: 3,
      turn_timeout_seconds: 60,
      idle_timeout_seconds: 600,
      config: ROULETTE_CONFIG,
    });
    request.flush({ room_id: 21, game: 'ROULETTE', name: 'Ruleta del viernes', status: 'DRAFT' });
    await settle();

    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1/rooms/21');
  });

  it('loads the templates of the picked game and offers the truco selectors', async () => {
    const host = mount(true);
    http.expectOne(`${BASE}/templates?game=ROULETTE`).flush([]);
    await settle();

    press(host, 'Truco');
    // The templates of the new game are in flight: waiting for stability would wait for them.
    TestBed.tick();
    http.expectOne(`${BASE}/templates?game=TRUCO`).flush([template('TRUCO', 'EASY', TRUCO_CONFIG)]);
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('Con flor');
    expect(text).toContain('Sin flor');
    expect(text).toContain('1 contra 1');
    expect(text).toContain('A 30 puntos');
    expect(field(host, 'Apuesta por jugador').value).toBe('10');
    expect(text).not.toContain('Entrada mínima');
  });

  it('stops an invalid form next to the field, without a request', async () => {
    const host = mount(true);
    http
      .expectOne(`${BASE}/templates?game=ROULETTE`)
      .flush([template('ROULETTE', 'EASY', ROULETTE_CONFIG)]);
    await settle();

    type(field(host, 'Nombre de la sala'), '');
    type(field(host, 'Entrada máxima'), '5');
    await submit(host);

    const text = host.textContent ?? '';
    expect(text).toContain('Completá este campo.');
    expect(text).toContain('No puede ser menor que el mínimo.');
    http.expectNone(`${BASE}/rooms`);
  });

  it('edits with the version read and survives a version conflict without losing the text', async () => {
    const host = mount(true, '9');
    http.expectOne(`${BASE}/rooms/9`).flush(savedRoom(4));
    await settle();

    expect(host.textContent).not.toContain('Plantilla');
    type(field(host, 'Apuesta por jugador'), '40');
    await submit(host);

    const first = http.expectOne(`${BASE}/rooms/9`);
    expect(first.request.method).toBe('PUT');
    expect(first.request.body).toMatchObject({
      name: 'Truco de a dos',
      version: 4,
      config: { ...TRUCO_CONFIG, stake: 40 },
    });
    expect(first.request.body).not.toHaveProperty('game');
    first.flush(
      { type: 'https://tpi/problems/casino-version-conflict', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    expect(host.textContent).toContain('Otra persona cambió la sala');
    expect(field(host, 'Apuesta por jugador').value).toBe('40');

    press(host, 'Recargar la sala');
    TestBed.tick();
    http.expectOne(`${BASE}/rooms/9`).flush({ ...savedRoom(5), name: 'Renombrada por otro' });
    await settle();

    // Only the version is taken: what was typed stays.
    expect(field(host, 'Apuesta por jugador').value).toBe('40');
    expect(host.textContent).not.toContain('Otra persona cambió la sala');
    await submit(host);

    const second = http.expectOne(`${BASE}/rooms/9`);
    expect(second.request.body).toMatchObject({ version: 5, config: { stake: 40 } });
    second.flush(savedRoom(6));
    await settle();
    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1/rooms/9');
  });

  it('tells the business error of the backend in the words of the screen', async () => {
    const host = mount(true, '9');
    http.expectOne(`${BASE}/rooms/9`).flush(savedRoom(4));
    await settle();
    await submit(host);

    http.expectOne(`${BASE}/rooms/9`).flush(
      {
        type: 'validation-error',
        detail: 'La comisión de la mesa va de 0 a 50%.',
        errors: [{ field: 'config.commission_percent', message: 'x', code: 'VALIDATION' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();

    expect(host.textContent).toContain('Revisá «Comisión de la mesa»: el valor no es válido.');
    expect(host.textContent).not.toContain('va de 0 a 50%');
  });

  it('shows a student no form and asks nothing', () => {
    const host = mount(false);

    expect(host.textContent).toContain('No tenés acceso a las salas de este curso');
    expect(host.querySelector('form')).toBeNull();
    http.expectNone(() => true);
  });
});
