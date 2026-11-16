import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CasinoRoomDetailPageComponent } from './casino-room-detail-page.component';

const BASE = '/api/market/courses/COURSE_1/casino';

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

  it('shows a student the published room with its configuration in plain language', async () => {
    const host = mount(false);
    expect(host.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Cargando la sala',
    );

    http.expectOne(`${BASE}/rooms/9`).flush({
      room_id: 9,
      game: 'TRUCO',
      name: 'Truco de a cuatro',
      open_now: false,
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
    expect(host.querySelector('generic-page-header')?.textContent).toContain('Truco de a cuatro');
    expect(text).toContain('Cerrada ahora');
    expect(text).toContain('2 contra 2');
    expect(text).toContain('A 30 puntos');
    expect(text).toContain('25 monedas');
    expect(text).toContain('5 %');
    expect(text).toContain('5 minutos');
    // No raw contract key reaches the screen.
    expect(text).not.toMatch(/with_flor|withFlor|TWO_VS_TWO|commission_percent/);
  });

  it('reads the room of the staff from the management route, in any status', async () => {
    const host = mount(true);

    http.expectOne(`${BASE}/manage/rooms/9`).flush({
      room_id: 9,
      game: 'BLACKJACK',
      name: 'Blackjack',
      status: 'PAUSED',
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
    expect(text).toContain('3 a 2');
    expect(text).toContain('La banca pide con 17 blando');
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
});
