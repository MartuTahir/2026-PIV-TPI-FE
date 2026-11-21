import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { RoomBankState } from '../../data-access/casino-room-list';
import { CasinoRoom } from '../../data-access/casino.models';
import { CasinoRoomCardComponent } from './casino-room-card.component';

const OPEN_ROULETTE: CasinoRoom = {
  roomId: 7,
  name: 'Ruleta fácil',
  game: 'ROULETTE',
  openNow: true,
  opensAt: '18:00:00',
  closesAt: '23:00:00',
  sessionsPerDay: 3,
  config: {
    minBuyIn: 10,
    maxBuyIn: 100,
    maxCashOut: 1000,
    minBet: 1,
    maxBetPerSpin: 10,
    maxBetByType: {},
    payoutByType: { STRAIGHT: 35 },
  },
};

const CLOSED_BLACKJACK: CasinoRoom = {
  roomId: 8,
  name: 'Blackjack nocturno',
  game: 'BLACKJACK',
  openNow: false,
  opensAt: '23:30:00',
  closesAt: '23:55:00',
  config: {
    minBuyIn: 20,
    maxBuyIn: 300,
    maxCashOut: 600,
    minBet: 5,
    maxBet: 30,
    seats: 5,
    blackjackPayout: 'THREE_TO_TWO',
    allowDouble: true,
    allowSplit: true,
    allowInsurance: false,
    dealerHitsSoft_17: true,
    decks: 6,
    bettingWindowSeconds: 15,
  },
};

const STAFF_TRUCO: CasinoRoom = {
  roomId: 9,
  name: 'Truco de a cuatro',
  game: 'TRUCO',
  status: 'DRAFT',
  config: {
    mode: 'TWO_VS_TWO',
    points: 30,
    withFlor: false,
    stake: 25,
    commissionPercent: 5,
    waitSeconds: 300,
    disconnectToleranceSeconds: 90,
  },
};

describe('CasinoRoomCardComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    // 20:00 in Argentina.
    vi.setSystemTime(new Date('2026-11-20T23:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  function mountFixture(inputs: {
    room: CasinoRoom;
    link?: string;
    playLink?: string | null;
    staff?: boolean;
  }): ComponentFixture<CasinoRoomCardComponent> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(CasinoRoomCardComponent);
    fixture.componentRef.setInput('room', inputs.room);
    fixture.componentRef.setInput('link', inputs.link ?? '/game-rooms/c1/rooms/7');
    if (inputs.playLink !== undefined) fixture.componentRef.setInput('playLink', inputs.playLink);
    if (inputs.staff !== undefined) fixture.componentRef.setInput('staff', inputs.staff);
    fixture.detectChanges();
    return fixture;
  }

  function mount(inputs: Parameters<typeof mountFixture>[0]): HTMLElement {
    return mountFixture(inputs).nativeElement as HTMLElement;
  }

  it('enables Play and flips the badge once the room opening time passes on screen', () => {
    const fixture = mountFixture({
      room: { ...CLOSED_BLACKJACK, opensAt: '20:01:00', closesAt: '23:55:00' },
      playLink: '/game-rooms/c1/rooms/8/play',
    });
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Cerrada · abre a las 20:01');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).toBeNull();

    vi.advanceTimersByTime(60_000);
    fixture.detectChanges();

    expect(host.textContent).toContain('Abierta');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).not.toBeNull();
  });

  it('shows game artwork, 2 key facts, Abierta status, Play primary and Rules secondary for an open student room', () => {
    const host = mount({
      room: OPEN_ROULETTE,
      link: '/game-rooms/c1/rooms/7',
      playLink: '/game-rooms/c1/rooms/7/play',
      staff: false,
    });

    expect(host.querySelector('.emblem')?.getAttribute('data-game')).toBe('ROULETTE');
    expect(host.querySelector('svg')).not.toBeNull();
    expect(host.querySelectorAll('.fact')).toHaveLength(2);
    expect(host.textContent).toContain('Ruleta fácil');
    expect(host.textContent).toContain('Abierta');
    expect(host.textContent).toContain('De 10 a 100 monedas');
    expect(host.textContent).toContain('De 1 a 10 fichas');
    expect(host.textContent).not.toContain('Retiro máximo');

    const play = host.querySelector('a[aria-label="Jugar en Ruleta fácil"]');
    const rules = host.querySelector('a[aria-label="Ver reglas de Ruleta fácil"]');
    expect(play?.getAttribute('href')).toBe('/game-rooms/c1/rooms/7/play');
    expect(play?.textContent).toContain('Jugar');
    expect(rules?.getAttribute('href')).toBe('/game-rooms/c1/rooms/7');
    expect(rules?.textContent).toContain('Reglas');
  });

  it('disables Play with the opening time when a student room is closed', () => {
    const host = mount({
      room: CLOSED_BLACKJACK,
      link: '/game-rooms/c1/rooms/8',
      playLink: '/game-rooms/c1/rooms/8/play',
      staff: false,
    });

    expect(host.querySelector('.emblem')?.getAttribute('data-game')).toBe('BLACKJACK');
    expect(host.textContent).toContain('Cerrada · abre a las 23:30');
    const disabledButton = host.querySelector<HTMLButtonElement>('generic-button button');
    expect(disabledButton?.disabled).toBe(true);
    expect(disabledButton?.textContent).toContain('Abre a las 23:30');
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8/play"]')).toBeNull();
    expect(host.querySelector('a[href="/game-rooms/c1/rooms/8"]')?.textContent).toContain('Reglas');
  });

  describe('staff card', () => {
    const PUBLISHED_ROULETTE: CasinoRoom = {
      ...OPEN_ROULETTE,
      openNow: undefined,
      status: 'PUBLISHED',
      playersNow: 3,
      openTables: 0,
    };
    const PAUSED_BLACKJACK: CasinoRoom = {
      ...CLOSED_BLACKJACK,
      openNow: undefined,
      status: 'PAUSED',
      playersNow: 0,
      openTables: 0,
    };

    function mountStaff(
      room: CasinoRoom,
      extra: { bankState?: RoomBankState | null; busy?: boolean } = {},
    ): ComponentFixture<CasinoRoomCardComponent> {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), provideSpanishI18n()],
      });
      const fixture = TestBed.createComponent(CasinoRoomCardComponent);
      fixture.componentRef.setInput('room', room);
      fixture.componentRef.setInput('link', `/game-rooms/c1/rooms/${room.roomId}`);
      fixture.componentRef.setInput('staff', true);
      if (extra.bankState !== undefined)
        fixture.componentRef.setInput('bankState', extra.bankState);
      if (extra.busy !== undefined) fixture.componentRef.setInput('busy', extra.busy);
      fixture.detectChanges();
      return fixture;
    }

    const host = (fixture: ComponentFixture<CasinoRoomCardComponent>): HTMLElement =>
      fixture.nativeElement as HTMLElement;

    it('opens the detail from the name, a link stretched over the whole card', () => {
      const fixture = mountStaff(STAFF_TRUCO);
      const link = host(fixture).querySelector<HTMLAnchorElement>('a.room-link');
      expect(link?.getAttribute('href')).toBe('/game-rooms/c1/rooms/9');
      expect(link?.querySelector('h3')?.textContent).toContain('Truco de a cuatro');
      expect(host(fixture).textContent).toContain('Borrador');
      expect(host(fixture).textContent).toContain('2 contra 2 · A 30 puntos');
      expect(host(fixture).textContent).not.toContain('Jugar');
    });

    it('puts the detail, editing and, in red, deleting a draft in the menu; Publicar stays in view', () => {
      const fixture = mountStaff(STAFF_TRUCO);
      expect(fixture.componentInstance.menuItems()).toEqual([
        { id: 'viewDetail', label: 'Ver detalle' },
        { id: 'edit', label: 'Editar' },
        { id: 'delete', label: 'Eliminar', danger: true },
      ]);
      const button = host(fixture).querySelector('.staff-actions generic-button');
      expect(button?.textContent).toContain('Publicar');
    });

    it('offers pausing a published room in the menu and no button below', () => {
      const fixture = mountStaff(PUBLISHED_ROULETTE);
      expect(fixture.componentInstance.menuItems().map(item => item.id)).toEqual([
        'viewDetail',
        'edit',
        'pause',
      ]);
      expect(host(fixture).querySelector('.staff-actions')).toBeNull();
      expect(host(fixture).querySelector('generic-card')?.getAttribute('data-status')).toBe(
        'PUBLISHED',
      );
    });

    it('offers publishing a paused room again, and deleting it from the menu', () => {
      const fixture = mountStaff(PAUSED_BLACKJACK);
      expect(host(fixture).querySelector('.staff-actions')?.textContent).toContain(
        'Volver a publicar',
      );
      expect(fixture.componentInstance.menuItems()[2]).toEqual({
        id: 'delete',
        label: 'Eliminar',
        danger: true,
      });
    });

    it('emits the room of each pick and command', () => {
      const fixture = mountStaff(STAFF_TRUCO);
      const card = fixture.componentInstance;
      const seen: string[] = [];
      card.viewDetail.subscribe(room => seen.push(`detail:${room.roomId}`));
      card.edit.subscribe(room => seen.push(`edit:${room.roomId}`));
      card.commandRequest.subscribe(({ room, command }) => seen.push(`${command}:${room.roomId}`));

      for (const item of card.menuItems()) card.pick(item);
      host(fixture).querySelector<HTMLButtonElement>('.staff-actions button')?.click();

      expect(seen).toEqual(['detail:9', 'edit:9', 'delete:9', 'publish:9']);
    });

    it('asks nothing while another change of the list is running', () => {
      const fixture = mountStaff(STAFF_TRUCO, { busy: true });
      const seen: string[] = [];
      fixture.componentInstance.commandRequest.subscribe(({ command }) => seen.push(command));
      fixture.componentInstance.pick({ id: 'delete', label: 'Eliminar' });
      expect(seen).toEqual([]);
    });

    it('reads the schedule, the sessions per day and who is playing', () => {
      const fixture = mountStaff({ ...PUBLISHED_ROULETTE, playersNow: 3 });
      const text = host(fixture).textContent ?? '';
      expect(text).toContain('De 18:00 a 23:00 · 3 sesiones por día');
      expect(text).toContain('3 alumnos jugando');
      expect(host(fixture).querySelector('.meta-line.is-live')).not.toBeNull();
    });

    it('says how many tables are open and when nobody is playing; a draft says nothing', () => {
      const tables = mountStaff({ ...PAUSED_BLACKJACK, playersNow: 1, openTables: 2 });
      expect(host(tables).textContent).toContain('1 alumno jugando en 2 mesas');
      TestBed.resetTestingModule();
      const nobody = mountStaff({ ...PAUSED_BLACKJACK, opensAt: null, closesAt: null });
      expect(host(nobody).textContent).toContain('Nadie jugando');
      expect(host(nobody).textContent).toContain('Todo el día');
      TestBed.resetTestingModule();
      const draft = mountStaff({ ...STAFF_TRUCO, playersNow: 0 });
      expect(host(draft).textContent).not.toContain('jugando');
    });

    it('tells the bank in a badge and paints a draft the bank keeps from publishing in amber', () => {
      const over = mountStaff({ ...PAUSED_BLACKJACK, status: 'DRAFT' }, { bankState: 'over' });
      expect(host(over).textContent).toContain('La banca no alcanza');
      expect(host(over).querySelector('generic-card')?.getAttribute('data-status')).toBe('DRAFT');
      TestBed.resetTestingModule();
      const short = mountStaff(PUBLISHED_ROULETTE, { bankState: 'short' });
      expect(host(short).textContent).toContain('Banca corta');
      TestBed.resetTestingModule();
      const missing = mountStaff(STAFF_TRUCO, { bankState: 'missing' });
      expect(host(missing).textContent).toContain('Falta la banca');
    });
  });
});
