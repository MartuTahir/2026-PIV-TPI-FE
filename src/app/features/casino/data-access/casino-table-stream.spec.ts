import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENT_SOURCE_FACTORY } from '../../marketplace/data-access/order-status-stream.service';
import { BlackjackTable, TrucoTable } from './casino-play.models';
import { casinoTableStream } from './casino-table-stream';

class FakeEventSource {
  readyState = 1;
  closed = false;
  onerror: ((event: Event) => void) | null = null;
  private readonly listeners = new Map<string, ((event: Event) => void)[]>();

  constructor(readonly url: string) {}

  addEventListener(type: string, listener: (event: Event) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  emit(type: string, data: unknown): void {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    const event = new MessageEvent(type, { data: payload });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  fail(readyState = 2): void {
    this.readyState = readyState;
    this.onerror?.(new Event('error'));
  }

  close(): void {
    this.closed = true;
    this.readyState = 2;
  }
}

describe('casinoTableStream', () => {
  let sources: FakeEventSource[];

  beforeEach(() => {
    sources = [];
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: EVENT_SOURCE_FACTORY,
          useValue: (url: string): EventSource => {
            const fake = new FakeEventSource(url);
            sources.push(fake);
            return fake as unknown as EventSource;
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('parses named table events as camelCase and preserves wire return key', () => {
    const values: BlackjackTable[] = [];
    const sub = runInInjectionContext(TestBed.inject(Injector), () =>
      casinoTableStream<BlackjackTable>('/api/market/courses/C1/casino/tables/5/stream'),
    ).subscribe(value => values.push(value));

    expect(sources).toHaveLength(1);
    expect(sources[0].url).toBe('/api/market/courses/C1/casino/tables/5/stream');

    sources[0].emit('table', {
      table_id: 5,
      room_id: 2,
      phase: 'WAITING',
      phase_deadline: null,
      version: 3,
      seats: [{ seat_no: 1, student_id: 'stu-1', leaving: false }],
      round: null,
      legal_actions: [],
      last_round: {
        round_id: 10,
        settled_at: '2026-11-20T01:00:00Z',
        dealer_cards: ['AS', 'TD'],
        dealer_total: 21,
        seats: [
          {
            seat_no: 1,
            student_id: 'stu-1',
            abandoned: false,
            voided: false,
            insurance: 0,
            insurance_return: 0,
            total_stake: 10,
            total_return: 20,
            net: 10,
            hands: [{ cards: ['KH', 'QC'], bet: 10, outcome: 'WIN', return: 20 }],
          },
        ],
      },
    });

    expect(values).toHaveLength(1);
    expect(values[0].tableId).toBe(5);
    expect(values[0].seats[0].seatNo).toBe(1);
    expect(values[0].lastRound?.seats[0].hands[0].return).toBe(20);

    sub.unsubscribe();
    expect(sources[0].closed).toBe(true);
  });

  it('reconnects when the server closes an active stream after receiving snapshots', () => {
    const values: BlackjackTable[] = [];
    const sub = runInInjectionContext(TestBed.inject(Injector), () =>
      casinoTableStream<BlackjackTable>('/stream', { reconnectDelayMs: 200 }),
    ).subscribe(value => values.push(value));

    sources[0].emit('table', {
      table_id: 1,
      room_id: 1,
      phase: 'WAITING',
      phase_deadline: null,
      version: 1,
      seats: [{ seat_no: 1, student_id: 'stu-1', leaving: false }],
      round: null,
      legal_actions: [],
      last_round: null,
    });
    sources[0].fail(2);

    expect(sources[0].closed).toBe(true);
    expect(sources).toHaveLength(1);

    vi.advanceTimersByTime(200);
    expect(sources).toHaveLength(2);

    sources[1].emit('table', {
      table_id: 1,
      room_id: 1,
      phase: 'BETTING',
      phase_deadline: '2026-11-20T01:01:00Z',
      version: 2,
      seats: [{ seat_no: 1, student_id: 'stu-1', leaving: false }],
      round: null,
      legal_actions: [],
      last_round: null,
    });
    expect(values).toHaveLength(2);
    expect(values[1].version).toBe(2);

    sub.unsubscribe();
    expect(sources[1].closed).toBe(true);
  });

  it('completes without reconnecting when a truco match is finished', () => {
    const values: TrucoTable[] = [];
    let completed = false;

    runInInjectionContext(TestBed.inject(Injector), () =>
      casinoTableStream<TrucoTable>('/truco/stream'),
    ).subscribe({
      next: value => values.push(value),
      complete: () => {
        completed = true;
      },
    });

    sources[0].emit('table', {
      table_id: 7,
      room_id: 3,
      phase: 'PLAYING',
      phase_deadline: null,
      version: 9,
      invite_code: 'AB12CD34',
      seats: [],
      my_seat: 1,
      match: {
        hand_no: 4,
        score: [15, 10],
        mano_seat: 1,
        current_seat: null,
        pending_call: null,
        truco_value: 2,
        table_cards: [],
        envido_result: null,
        my_cards: [],
        legal_actions: [],
        finished: true,
        winner_team: 0,
      },
    });

    expect(values).toHaveLength(1);
    expect(completed).toBe(true);
    expect(sources[0].closed).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(sources).toHaveLength(1);
  });

  it('errors when the connection closes before receiving any table event', () => {
    let error: unknown;

    runInInjectionContext(TestBed.inject(Injector), () =>
      casinoTableStream<BlackjackTable>('/missing/stream'),
    ).subscribe({
      error: err => {
        error = err;
      },
    });

    sources[0].fail(2);
    expect(error).toBeInstanceOf(Error);
    expect(sources[0].closed).toBe(true);
  });
});
