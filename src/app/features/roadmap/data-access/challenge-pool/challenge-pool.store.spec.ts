import { TestBed } from '@angular/core/testing';

import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { ChallengePoolDataPort } from './challenge-pool-data.port';
import type { ChallengePoolItem, ChallengePoolType } from './challenge-pool.models';
import { ChallengePoolStore } from './challenge-pool.store';

const PRACTICAL_ITEM: ChallengePoolItem = {
  challengeId: 'ch-prac',
  type: 'PRACTICAL',
  title: 'Práctica',
  difficulty: 'MEDIUM',
  authorId: 'a-1',
};

const THEORETICAL_ITEM: ChallengePoolItem = {
  challengeId: 'ch-teo',
  type: 'THEORETICAL',
  title: 'Quiz',
  difficulty: 'BASIC',
  authorId: 'a-1',
};

class FakeChallengePoolPort extends ChallengePoolDataPort {
  readonly calls: ChallengePoolType[] = [];
  private readonly handlers = new Map<ChallengePoolType, Observable<ChallengePoolItem[]>>();

  set(type: ChallengePoolType, source: Observable<ChallengePoolItem[]>): void {
    this.handlers.set(type, source);
  }

  override listChallengePool(
    _courseCohortId: string,
    type: ChallengePoolType,
  ): Observable<ChallengePoolItem[]> {
    this.calls.push(type);
    return this.handlers.get(type) ?? of([]);
  }
}

describe('ChallengePoolStore', () => {
  let store: ChallengePoolStore;
  let port: FakeChallengePoolPort;

  beforeEach(() => {
    port = new FakeChallengePoolPort();
    TestBed.configureTestingModule({
      providers: [ChallengePoolStore, { provide: ChallengePoolDataPort, useValue: port }],
    });
    store = TestBed.inject(ChallengePoolStore);
  });

  it('reads both modalities and exposes ready choices', () => {
    port.set('PRACTICAL', of([PRACTICAL_ITEM]));
    port.set('THEORETICAL', of([THEORETICAL_ITEM]));

    store.load('c-1');

    expect(store.choicesOf('c-1', 'PRACTICAL')).toEqual({
      status: 'ready',
      challenges: [PRACTICAL_ITEM],
    });
    expect(store.choicesOf('c-1', 'THEORETICAL').challenges).toEqual([THEORETICAL_ITEM]);
    expect(store.catalog('c-1').PRACTICAL.status).toBe('ready');
  });

  it('reads an empty catalog as the empty state', () => {
    port.set('PRACTICAL', of([]));
    port.set('THEORETICAL', of([]));

    store.load('c-1');

    expect(store.choicesOf('c-1', 'PRACTICAL')).toEqual({ status: 'empty', challenges: [] });
  });

  it('reports a failure and retries on the next load', () => {
    port.set(
      'PRACTICAL',
      throwError(() => new Error('boom')),
    );
    port.set('THEORETICAL', of([]));

    store.load('c-1');
    expect(store.choicesOf('c-1', 'PRACTICAL').status).toBe('error');

    port.set('PRACTICAL', of([PRACTICAL_ITEM]));
    store.load('c-1');

    expect(store.choicesOf('c-1', 'PRACTICAL').status).toBe('ready');
  });

  it('does not re-read a modality already loaded for the same course', () => {
    port.set('PRACTICAL', of([PRACTICAL_ITEM]));
    port.set('THEORETICAL', of([THEORETICAL_ITEM]));

    store.load('c-1');
    store.load('c-1');

    expect(port.calls.filter(call => call === 'PRACTICAL')).toHaveLength(1);
    expect(port.calls.filter(call => call === 'THEORETICAL')).toHaveLength(1);
  });

  it('forgets the previous course and reads the new one', () => {
    port.set('PRACTICAL', of([PRACTICAL_ITEM]));
    port.set('THEORETICAL', of([THEORETICAL_ITEM]));

    store.load('c-1');
    store.load('c-2');

    expect(store.choicesOf('c-1', 'PRACTICAL')).toEqual({ status: 'loading', challenges: [] });
    expect(port.calls).toEqual(['PRACTICAL', 'THEORETICAL', 'PRACTICAL', 'THEORETICAL']);
  });

  it('ignores a load without a course id', () => {
    store.load('');

    expect(port.calls).toEqual([]);
    expect(store.choicesOf('', 'PRACTICAL')).toEqual({ status: 'loading', challenges: [] });
  });
});
