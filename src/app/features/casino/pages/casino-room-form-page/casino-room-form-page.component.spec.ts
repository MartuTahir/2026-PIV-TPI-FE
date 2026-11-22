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

const BLACKJACK_CONFIG = {
  min_buy_in: 10,
  max_buy_in: 100,
  max_cash_out: 300,
  min_bet: 1,
  max_bet: 10,
  seats: 5,
  blackjack_payout: 'THREE_TO_TWO',
  allow_double: true,
  allow_split: true,
  allow_insurance: true,
  dealer_hits_soft_17: false,
  decks: 4,
  betting_window_seconds: 20,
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

const BANK = {
  bank_budget: 4200,
  bank_balance: 4200,
  bank_reserved: 0,
  bank_available: 4200,
  refill_period: 'WEEK',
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

function savedRoom(version: number, game = 'TRUCO', config: object = TRUCO_CONFIG): object {
  return {
    room_id: 9,
    game,
    name: 'Truco de a dos',
    status: 'DRAFT',
    sessions_per_day: 3,
    turn_timeout_seconds: 30,
    idle_timeout_seconds: 600,
    config,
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

  /** A new room of the easy roulette, with the bank answered; the editor is on the game step. */
  async function createRoulette(bank: object | 'missing' = BANK): Promise<HTMLElement> {
    const host = mount(true);
    http
      .expectOne(`${BASE}/templates?game=ROULETTE`)
      .flush([
        template('ROULETTE', 'EASY', ROULETTE_CONFIG),
        template('ROULETTE', 'HARD', { ...ROULETTE_CONFIG, min_buy_in: 50, max_buy_in: 1000 }),
      ]);
    const bankRequest = http.expectOne(`${BASE}/bank`);
    if (bank === 'missing') {
      bankRequest.flush(
        { type: 'casino-bank-not-configured', status: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    } else {
      bankRequest.flush(bank);
    }
    await settle();
    return host;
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

  function leave(input: HTMLInputElement): void {
    input.dispatchEvent(new Event('blur'));
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  /** "Siguiente", or the final action on the last step. */
  async function next(host: HTMLElement): Promise<void> {
    host.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  async function nextTimes(host: HTMLElement, times: number): Promise<void> {
    for (let index = 0; index < times; index++) await next(host);
  }

  function paneTitle(host: HTMLElement): string {
    return host.querySelector('.pane-title')?.textContent.trim() ?? '';
  }

  function footer(host: HTMLElement): string[] {
    return Array.from(host.querySelectorAll('.actions generic-button')).map(button =>
      button.textContent.trim(),
    );
  }

  function pickCard(host: HTMLElement, title: string): void {
    const card = Array.from(
      host.querySelectorAll<HTMLLabelElement>('generic-option-cards label'),
    ).find(label => label.textContent.includes(title));
    const radio = card?.querySelector('input');
    if (!radio) throw new Error('No card ' + title);
    radio.click();
  }

  function press(host: HTMLElement, text: string): void {
    Array.from(host.querySelectorAll('button'))
      .find(button => button.textContent.trim() === text)
      ?.click();
  }

  afterEach(() => http.verify());

  it('creates a draft through the five steps, without a turn time for the roulette', async () => {
    const host = await createRoulette();

    expect(paneTitle(host)).toContain('¿Qué sala querés abrir?');
    expect(footer(host)).toEqual(['Cancelar', 'Siguiente: sala']);
    await next(host);

    expect(paneTitle(host)).toContain('Datos de la sala');
    expect(field(host, 'Nombre de la sala').value).toBe('ROULETTE EASY');
    type(field(host, 'Nombre de la sala'), 'Ruleta del viernes');
    await next(host);

    expect(paneTitle(host)).toContain('Cuánto entra y cuánto sale');
    expect(field(host, 'Entrada mínima').value).toBe('10');
    await next(host);

    expect(paneTitle(host)).toContain('Reglas de la ruleta');
    expect(host.textContent).not.toContain('Tiempo por turno');
    await next(host);

    expect(paneTitle(host)).toContain('Revisá la sala');
    expect(footer(host)).toEqual(['Volver a reglas', 'Crear sala']);
    expect(host.textContent).toContain('Ruleta del viernes');
    await next(host);

    const request = http.expectOne(`${BASE}/rooms`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      game: 'ROULETTE',
      template: 'EASY',
      name: 'Ruleta del viernes',
      opens_at: null,
      closes_at: null,
      sessions_per_day: 3,
      idle_timeout_seconds: 600,
      config: ROULETTE_CONFIG,
    });
    request.flush({ room_id: 21, game: 'ROULETTE', name: 'Ruleta del viernes', status: 'DRAFT' });
    await settle();

    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1/rooms/21');
  });

  it('fills the editor again from the template picked, and keeps the step', async () => {
    const host = await createRoulette();

    pickCard(host, 'Difícil');
    await settle();
    await nextTimes(host, 2);

    expect(field(host, 'Entrada mínima').value).toBe('50');
  });

  it('loads the templates of the picked game and shows its own steps', async () => {
    const host = await createRoulette();

    pickCard(host, 'Truco');
    // The templates of the new game are in flight: waiting for stability would wait for them.
    TestBed.tick();
    http.expectOne(`${BASE}/templates?game=TRUCO`).flush([template('TRUCO', 'EASY', TRUCO_CONFIG)]);
    await settle();

    expect(paneTitle(host)).toContain('¿Qué sala querés abrir?');
    await nextTimes(host, 2);
    expect(paneTitle(host)).toContain('Cuánto se juega');
    expect(field(host, 'Apuesta por jugador').value).toBe('10');
    expect(host.textContent).not.toContain('Entrada mínima');
    // No bank note: the bank does not play truco.
    expect(host.textContent).not.toContain('presupuesto de la banca');
    // The preview reads the numbers as tpi-market settles them.
    expect(host.textContent).toContain('Sin comisión: la banca no gana ni pierde.');

    await next(host);
    const text = host.textContent ?? '';
    expect(text).toContain('Reglas del truco');
    expect(text).toContain('Con flor');
    expect(text).toContain('1 contra 1');
    expect(text).toContain('Tiempo por turno');
  });

  it('stops "Siguiente" on a step with errors: shows them all, focuses the first, asks nothing', async () => {
    const host = await createRoulette();
    await next(host);

    type(field(host, 'Nombre de la sala'), '   ');
    type(field(host, 'Sesiones por día'), '0');
    await next(host);
    await new Promise(resolve => requestAnimationFrame(resolve));

    expect(paneTitle(host)).toContain('Datos de la sala');
    const text = host.textContent ?? '';
    expect(text).toContain('Completá este campo.');
    expect(text).toContain('Tiene que estar entre 1 y 20.');
    expect(text).toContain('Revisá los campos marcados antes de seguir.');
    expect(document.activeElement).toBe(field(host, 'Nombre de la sala'));
    http.expectNone(`${BASE}/rooms`);
  });

  it('shows an error once the field is left, not while it is first typed', async () => {
    const host = await createRoulette();
    await nextTimes(host, 2);

    const maxBuyIn = field(host, 'Entrada máxima');
    type(maxBuyIn, '5');
    await settle();
    expect(host.textContent).not.toContain('No puede ser menor que el mínimo.');

    leave(maxBuyIn);
    await settle();
    expect(host.textContent).toContain('No puede ser menor que el mínimo.');

    // The error follows the field it depends on at once.
    type(field(host, 'Entrada mínima'), '5');
    await settle();
    expect(host.textContent).not.toContain('No puede ser menor que el mínimo.');
  });

  it('jumps from the stepper only through valid steps', async () => {
    const host = await createRoulette();
    await nextTimes(host, 3);
    expect(paneTitle(host)).toContain('Reglas de la ruleta');

    // Back to the room, break it, and try to jump to the review.
    press(host, 'Volver a monedas');
    await settle();
    press(host, 'Volver a sala');
    await settle();
    type(field(host, 'Nombre de la sala'), '');
    host.querySelectorAll<HTMLButtonElement>('generic-stepper button')[4]?.click();
    await settle();

    expect(paneTitle(host)).toContain('Datos de la sala');
    expect(host.textContent).toContain('Completá este campo.');
  });

  it('warns while typing when the bank budget would not cover a round, as the backend checks it', async () => {
    const host = await createRoulette();
    await nextTimes(host, 2);

    // 10 per spin × 35 = 350, under the 4.200 of the budget.
    expect(host.textContent).toContain('Una ronda puede pagar hasta 350 monedas');
    expect(host.textContent).toContain('lo cubre');

    type(field(host, 'Apuesta máxima por giro'), '200');
    await settle();
    // 200 × 35 = 7.000.
    expect(host.textContent).toContain('Una ronda puede pagar hasta 7.000 monedas');
    expect(host.textContent).toContain('así no vas a poder publicarla');
  });

  it('asks to set the bank up when the course has none, without blocking the draft', async () => {
    const host = await createRoulette('missing');
    await nextTimes(host, 2);

    expect(host.textContent).toContain('El curso todavía no tiene banca');
    await nextTimes(host, 3);
    http
      .expectOne(`${BASE}/rooms`)
      .flush({ room_id: 3, game: 'ROULETTE', name: 'x', status: 'DRAFT' });
    await settle();
  });

  it('shows the turn time for the blackjack', async () => {
    const host = await createRoulette();
    pickCard(host, 'Blackjack');
    TestBed.tick();
    http
      .expectOne(`${BASE}/templates?game=BLACKJACK`)
      .flush([template('BLACKJACK', 'EASY', BLACKJACK_CONFIG)]);
    await settle();
    await nextTimes(host, 3);

    expect(paneTitle(host)).toContain('Reglas del blackjack');
    expect(field(host, 'Tiempo por turno').value).toBe('60');
    expect(field(host, 'Tiempo para apostar').value).toBe('20');
  });

  it('refuses a number above the maximum and a name above 150 characters while typing', async () => {
    const host = await createRoulette();
    await next(host);

    expect(field(host, 'Nombre de la sala').maxLength).toBe(150);
    const sessions = field(host, 'Sesiones por día');
    type(sessions, '2');
    sessions.setSelectionRange(1, 1);
    const event = new InputEvent('beforeinput', {
      data: '1',
      inputType: 'insertText',
      bubbles: true,
      cancelable: true,
    });
    sessions.dispatchEvent(event);
    // 21 would pass the 20 sessions a day.
    expect(event.defaultPrevented).toBe(true);
  });

  it('edits from the room step, with the game fixed, and survives a version conflict', async () => {
    const host = mount(true, '9');
    http.expectOne(`${BASE}/rooms/9`).flush(savedRoom(4));
    http.expectOne(`${BASE}/bank`).flush(BANK);
    await settle();

    expect(paneTitle(host)).toContain('Datos de la sala');
    expect(footer(host)[0]).toBe('Cancelar');
    await next(host);
    type(field(host, 'Apuesta por jugador'), '40');
    await nextTimes(host, 2);
    expect(footer(host)[1]).toBe('Guardar cambios');
    await next(host);

    const first = http.expectOne(`${BASE}/rooms/9`);
    expect(first.request.method).toBe('PUT');
    expect(first.request.body).toMatchObject({
      name: 'Truco de a dos',
      version: 4,
      turn_timeout_seconds: 30,
      config: { ...TRUCO_CONFIG, stake: 40 },
    });
    expect(first.request.body).not.toHaveProperty('game');
    first.flush(
      { type: 'https://tpi/problems/casino-version-conflict', status: 409 },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();

    expect(host.textContent).toContain('Otra persona cambió la sala');
    press(host, 'Recargar la sala');
    TestBed.tick();
    http.expectOne(`${BASE}/rooms/9`).flush({ ...savedRoom(5), name: 'Renombrada por otro' });
    await settle();

    // Only the version is taken: what was typed stays.
    expect(host.textContent).not.toContain('Otra persona cambió la sala');
    await next(host);
    const second = http.expectOne(`${BASE}/rooms/9`);
    expect(second.request.body).toMatchObject({ version: 5, config: { stake: 40 } });
    second.flush(savedRoom(6));
    await settle();
    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1/rooms/9');
  });

  it('keeps the saved turn time of a roulette on an edit, though it is not shown', async () => {
    const host = mount(true, '9');
    http.expectOne(`${BASE}/rooms/9`).flush(savedRoom(4, 'ROULETTE', ROULETTE_CONFIG));
    http.expectOne(`${BASE}/bank`).flush(BANK);
    await settle();
    await nextTimes(host, 2);

    expect(host.textContent).not.toContain('Tiempo por turno');
    await nextTimes(host, 2);
    const request = http.expectOne(`${BASE}/rooms/9`);
    expect(request.request.body).toMatchObject({ turn_timeout_seconds: 30 });
    request.flush(savedRoom(5, 'ROULETTE', ROULETTE_CONFIG));
    await settle();
  });

  it('takes the teacher to the field the backend rejected, in the words of the screen', async () => {
    const host = mount(true, '9');
    http.expectOne(`${BASE}/rooms/9`).flush(savedRoom(4));
    http.expectOne(`${BASE}/bank`).flush(BANK);
    await settle();
    await nextTimes(host, 4);

    http.expectOne(`${BASE}/rooms/9`).flush(
      {
        type: 'validation-error',
        detail: 'La comisión de la mesa va de 0 a 50%.',
        errors: [{ field: 'config.commission_percent', message: 'x', code: 'VALIDATION' }],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();

    expect(paneTitle(host)).toContain('Cuánto se juega');
    const text = host.textContent ?? '';
    expect(text).toContain('Revisá «Comisión de la mesa»: el valor no es válido.');
    expect(text).toContain('El servidor no aceptó este valor: revisalo.');
    expect(text).not.toContain('va de 0 a 50%');

    // The error of the field goes as soon as its value changes.
    type(field(host, 'Comisión de la mesa'), '1');
    await settle();
    expect(host.textContent).not.toContain('El servidor no aceptó este valor');
  });

  it('cancels from the first step back to the rooms', async () => {
    const host = await createRoulette();
    press(host, 'Cancelar');
    await settle();

    expect(navigate).toHaveBeenCalledWith('/game-rooms/COURSE_1');
  });

  it('shows a student no form and asks nothing', () => {
    const host = mount(false);

    expect(host.textContent).toContain('No tenés acceso a las salas de este curso');
    expect(host.querySelector('form')).toBeNull();
    http.expectNone(() => true);
  });
});
