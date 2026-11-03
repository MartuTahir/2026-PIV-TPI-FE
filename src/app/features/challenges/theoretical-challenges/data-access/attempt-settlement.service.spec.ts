import { TestBed } from '@angular/core/testing';

import { NEVER, Observable, defer, map, of, throwError, timer } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import {
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendLivesMovement,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';
import {
  AttemptSettlementService,
  AttemptSettlementStep,
  REWARD_ANIMATION_MS,
  summarizeMovements,
} from './attempt-settlement.service';
import {
  SETTLEMENT_ASKS,
  SETTLEMENT_READ_TIMEOUT_MS,
  SETTLEMENT_RETRY_MS,
  SETTLEMENT_WINDOW_MS,
  pollUntil,
} from '../../data-access/settlement-polling';

const COURSE = 'course-1';
const CHALLENGE = 'challenge-1';
const ATTEMPT = 'attempt-1';
const MOTOR_PATH = `/engine-challenge/challenges/${CHALLENGE}/intentos/${ATTEMPT}`;
const COINS_PATH = `/accounting/courses/${COURSE}/accounts/me/coins-movements`;
const LIVES_PATH = `/accounting/courses/${COURSE}/accounts/me/lives-movements`;

/** A Motor answer for the attempt; only the fields the settlement reads matter. */
const motor = (
  status: string,
  experience: number | null = null,
  verdict: string | null = 'PASSED',
): MotorAttemptResult =>
  ({
    attemptId: ATTEMPT,
    challengeId: CHALLENGE,
    status,
    experience,
    verdict,
  }) as MotorAttemptResult;

const coin = (
  sourceReferenceId: string | null,
  amount: number,
  movementType: BackendCoinsMovement['movementType'] = 'CHALLENGE_CREDIT',
): BackendCoinsMovement => ({
  id: `coin-${amount}-${sourceReferenceId}`,
  amount,
  balanceAfter: 0,
  movementType,
  sourceReferenceId,
  description: null,
  createdDatetime: '2026-10-27T10:00:00Z',
  reversionOfId: null,
  reversedByEntryId: null,
});

const life = (
  sourceReferenceId: string | null,
  quantity: number,
  movementType: BackendLivesMovement['movementType'] = 'CHALLENGE_DEDUCT',
): BackendLivesMovement => ({
  id: `life-${quantity}-${sourceReferenceId}`,
  quantity,
  livesAfter: 0,
  movementType,
  sourceReferenceId,
  description: null,
  createdDatetime: '2026-10-27T10:00:00Z',
  reversionOfId: null,
  reversedByEntryId: null,
});

const page = <T>(content: T[]): BackendHistoryPage<T> => ({
  content,
  page: 0,
  size: content.length,
  totalElements: content.length,
  totalPages: 1,
});

/** Answers each call of a route in turn, repeating the last answer once they run out. */
function sequence<T>(...values: T[]): () => Observable<T> {
  let index = 0;
  return () => of(values[Math.min(index++, values.length - 1)]);
}

describe('AttemptSettlementService', () => {
  let routes: Record<string, () => Observable<unknown>>;
  let get: ReturnType<typeof vi.fn>;
  let reload: ReturnType<typeof vi.fn>;
  let service: AttemptSettlementService;

  /** Every step the settlement emitted, in order. */
  const run = (steps: AttemptSettlementStep[]): void => {
    service.settle(COURSE, CHALLENGE, ATTEMPT).subscribe(step => steps.push(step));
  };

  const calls = (path: string): number => get.mock.calls.filter(([url]) => url === path).length;

  beforeEach(() => {
    vi.useFakeTimers();
    routes = {
      [MOTOR_PATH]: sequence(motor('COMPLETED', 12)),
      [COINS_PATH]: (): Observable<unknown> => of(page<BackendCoinsMovement>([])),
      [LIVES_PATH]: (): Observable<unknown> => of(page<BackendLivesMovement>([])),
    };
    get = vi.fn((path: string) => {
      const route = routes[path];
      return route ? route() : throwError(() => new Error(`unexpected ${path}`));
    });
    reload = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpGenericService, useValue: { get } },
        { provide: AccountingService, useValue: { userAccounting: { reload } } },
      ],
    });
    service = TestBed.inject(AttemptSettlementService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('retries Motor every second until the correction is COMPLETED, then reads the coins', async () => {
    routes[MOTOR_PATH] = sequence(motor('STARTED'), motor('EVALUATING'), motor('COMPLETED', 12));
    routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
    routes[LIVES_PATH] = (): Observable<unknown> => of(page<BackendLivesMovement>([]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(0);
    expect(steps).toEqual([{ kind: 'correcting' }]);

    await vi.advanceTimersByTimeAsync(2 * SETTLEMENT_RETRY_MS + 1);
    expect(calls(MOTOR_PATH)).toBe(3);
    expect(steps).toEqual([
      { kind: 'correcting' },
      { kind: 'settling' },
      {
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        passed: true,
        verdict: 'passed',
      },
    ]);
  });

  it('gives up with timeout when Motor never completes the correction within the window', async () => {
    routes[MOTOR_PATH] = sequence(motor('STARTED'));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

    expect(calls(MOTOR_PATH)).toBe(SETTLEMENT_ASKS);
    expect(steps.at(-1)).toEqual({ kind: 'timeout' });
    expect(calls(COINS_PATH)).toBe(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('gives up with timeout when the ledger still has no movement of the attempt at the end of the window', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[COINS_PATH] = (): Observable<unknown> => of(page([coin('another-attempt', 30)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

    expect(steps.at(-1)).toEqual({ kind: 'timeout', verdict: 'passed' });
    expect(reload).not.toHaveBeenCalled();
  });

  it('reports nothing when the attempt movements net to zero and Motor gives no experience', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[COINS_PATH] = (): Observable<unknown> =>
      of(page([coin(ATTEMPT, 30), coin(ATTEMPT, -30, 'COINS_REVERSAL')]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toEqual({ kind: 'nothing', verdict: 'passed' });
    expect(reload).not.toHaveBeenCalled();
  });

  it('accepts a read slower than a retry interval when it answers within the read timeout', async () => {
    const slowMs = SETTLEMENT_RETRY_MS + 500;
    expect(slowMs).toBeLessThan(SETTLEMENT_READ_TIMEOUT_MS);
    routes[MOTOR_PATH] = (): Observable<unknown> =>
      timer(slowMs).pipe(map(() => motor('COMPLETED', 12)));
    routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(slowMs + 1);

    expect(calls(MOTOR_PATH)).toBe(1);
    expect(steps.at(-1)).toEqual({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
      passed: true,
      verdict: 'passed',
    });
  });

  it('reads the coins of a passed attempt and reloads the account after the animation', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12));
    routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);
    expect(steps.at(-1)).toEqual({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
      passed: true,
      verdict: 'passed',
    });
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(REWARD_ANIMATION_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['PASSED', true, 'passed'],
    ['FAILED', false, 'failed'],
    [null, false, 'unknown'],
    ['PENDING', false, 'unknown'],
  ] as const)(
    'marks the settlement passed only for a PASSED verdict and keeps unknown apart from failed, here %s',
    async (verdict, passed, told) => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, verdict));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      expect(steps.at(-1)).toEqual({
        kind: 'settled',
        coins: 50,
        lives: 0,
        xp: 12,
        adjusted: false,
        passed,
        verdict: told,
      });
    },
  );

  it('reads the life lost by a failed attempt', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, 'FAILED'));
    routes[LIVES_PATH] = (): Observable<unknown> => of(page([life(ATTEMPT, -1)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toEqual({
      kind: 'settled',
      coins: 0,
      lives: -1,
      xp: 0,
      adjusted: false,
      passed: false,
      verdict: 'failed',
    });
  });

  it('flags a grade change reversal as an adjustment', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[COINS_PATH] = (): Observable<unknown> =>
      of(page([coin(ATTEMPT, -50, 'COINS_REVERSAL'), coin(ATTEMPT, 80)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toEqual({
      kind: 'settled',
      coins: 30,
      lives: 0,
      xp: 0,
      adjusted: true,
      passed: true,
      verdict: 'passed',
    });
  });

  it('reports pending-manual at once when a professor corrects the attempt', async () => {
    routes[MOTOR_PATH] = sequence(motor('PENDING_MANUAL'));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps).toEqual([{ kind: 'correcting' }, { kind: 'pending-manual' }]);
    expect(calls(COINS_PATH)).toBe(0);
  });

  it('cuts off a request that never answers so the window does not stretch', async () => {
    routes[MOTOR_PATH] = (): Observable<unknown> => NEVER;
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(
      SETTLEMENT_WINDOW_MS + SETTLEMENT_READ_TIMEOUT_MS + SETTLEMENT_RETRY_MS,
    );

    expect(steps.at(-1)).toEqual({ kind: 'timeout' });
    expect(calls(MOTOR_PATH)).toBeGreaterThan(1);
  });

  it('reports the experience when Motor sends it but there are no coins or lives to move', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 40));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

    expect(steps.at(-1)).toEqual({
      kind: 'settled',
      coins: 0,
      lives: 0,
      xp: 40,
      adjusted: false,
      passed: true,
      verdict: 'passed',
    });
  });

  it('keeps asking when a request fails and times out if none answers', async () => {
    routes[MOTOR_PATH] = (): Observable<unknown> => throwError(() => new Error('gateway down'));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

    expect(calls(MOTOR_PATH)).toBe(SETTLEMENT_ASKS);
    expect(steps.at(-1)).toEqual({ kind: 'timeout' });
  });
});

describe('pollUntil', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('emits the first accepted answer and stops asking', async () => {
    const read = vi.fn(sequence<number | undefined>(undefined, 1, 2));
    const answers: (number | undefined)[] = [];

    pollUntil(defer(read), value => value === 1).subscribe(value => answers.push(value));
    await vi.advanceTimersByTimeAsync(5 * SETTLEMENT_RETRY_MS);

    expect(answers).toEqual([1]);
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe('summarizeMovements', () => {
  it('sums only the entries of the attempt and reads its reversals', () => {
    const summary = summarizeMovements(
      [coin(ATTEMPT, 50), coin('other', 99), coin(ATTEMPT, -10, 'COINS_REVERSAL')],
      [life(ATTEMPT, -1, 'LIFE_REVERSAL'), life('other', -1)],
      ATTEMPT,
    );

    expect(summary).toEqual({ coins: 40, lives: -1, count: 3, adjusted: true });
  });

  it('reads a grade rectification as an adjustment, in either ledger', () => {
    const coins = summarizeMovements(
      [coin(ATTEMPT, -10, 'CHALLENGE_ADJUSTMENT_DEBIT')],
      [],
      ATTEMPT,
    );
    const lives = summarizeMovements(
      [],
      [life(ATTEMPT, -1, 'CHALLENGE_LOSS_ADJUSTMENT_DEBIT')],
      ATTEMPT,
    );

    expect(coins.adjusted).toBe(true);
    expect(lives.adjusted).toBe(true);
  });
});
