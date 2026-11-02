import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { NEVER, Observable, defer, map, of, throwError, timer } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import {
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendItemMovement,
  BackendLivesMovement,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';
import {
  AttemptSettlementService,
  AttemptSettlementStep,
  LEDGER_MAX_PAGES,
  LEDGER_PAGE_SIZE,
  REWARD_ANIMATION_MS,
  SETTLEMENT_ASKS,
  SETTLEMENT_READ_TIMEOUT_MS,
  SETTLEMENT_RETRY_MS,
  SETTLEMENT_WINDOW_MS,
  SettleOptions,
  ledgerFrom,
  pollUntil,
  submittedInstant,
  deliveryInstant,
  summarizeMovements,
} from './attempt-settlement.service';

const COURSE = 'course-1';
const CHALLENGE = 'challenge-1';
const ATTEMPT = 'attempt-1';
const MOTOR_PATH = `/engine-challenge/challenges/${CHALLENGE}/intentos/${ATTEMPT}`;
const COINS_PATH = `/accounting/courses/${COURSE}/accounts/me/coins-movements`;
const LIVES_PATH = `/accounting/courses/${COURSE}/accounts/me/lives-movements`;
const ITEMS_PATH = `/accounting/courses/${COURSE}/accounts/me/items-movements`;
const ACCOUNT_PATH = `/accounting/courses/${COURSE}/accounts/me`;

/** A Motor answer for the attempt; only the fields the settlement reads matter. */
const motor = (
  status: string,
  experience: number | null = null,
  extra: Partial<MotorAttemptResult> = {},
): MotorAttemptResult =>
  ({
    attemptId: ATTEMPT,
    challengeId: CHALLENGE,
    status,
    experience,
    ...extra,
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
  const run = (
    steps: AttemptSettlementStep[],
    options?: SettleOptions,
    course: string | null = COURSE,
  ): void => {
    service.settle(course, CHALLENGE, ATTEMPT, options).subscribe(step => steps.push(step));
  };

  const calls = (path: string): number => get.mock.calls.filter(([url]) => url === path).length;

  /** The query of the last request to a path. */
  const paramsOf = (path: string): Record<string, unknown> | undefined =>
    (
      get.mock.calls.filter(([url]) => url === path).at(-1)?.[1] as
        { params?: Record<string, unknown> } | undefined
    )?.params;

  beforeEach(() => {
    vi.useFakeTimers();
    routes = {
      [MOTOR_PATH]: sequence(motor('COMPLETED', 12)),
      [COINS_PATH]: (): Observable<unknown> => of(page<BackendCoinsMovement>([])),
      [LIVES_PATH]: (): Observable<unknown> => of(page<BackendLivesMovement>([])),
      [ITEMS_PATH]: (): Observable<unknown> => of(page<BackendItemMovement>([])),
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
    expect(steps).toMatchObject([
      { kind: 'correcting' },
      { kind: 'settling' },
      { kind: 'settled', coins: 50, lives: 0, xp: 12, adjusted: false },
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

    // Motor did answer, so the timeout keeps its facts for the summary.
    expect(steps.at(-1)).toEqual({
      kind: 'timeout',
      facts: { verdict: null, attemptNumber: null, submittedAt: null, durationSeconds: null },
    });
    expect(reload).not.toHaveBeenCalled();
  });

  it('reports nothing when the attempt movements net to zero and Motor gives no experience', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[COINS_PATH] = (): Observable<unknown> =>
      of(page([coin(ATTEMPT, 30), coin(ATTEMPT, -30, 'COINS_REVERSAL')]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toMatchObject({ kind: 'nothing' });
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
    expect(steps.at(-1)).toMatchObject({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
    });
  });

  it('reads the coins of a passed attempt and reloads the account after the animation', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12));
    routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);
    expect(steps.at(-1)).toMatchObject({
      kind: 'settled',
      coins: 50,
      lives: 0,
      xp: 12,
      adjusted: false,
    });
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(REWARD_ANIMATION_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reads the life lost by a failed attempt', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[LIVES_PATH] = (): Observable<unknown> => of(page([life(ATTEMPT, -1)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toMatchObject({
      kind: 'settled',
      coins: 0,
      lives: -1,
      xp: 0,
      adjusted: false,
    });
  });

  it('flags a grade change reversal as an adjustment', async () => {
    routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0));
    routes[COINS_PATH] = (): Observable<unknown> =>
      of(page([coin(ATTEMPT, -50, 'COINS_REVERSAL'), coin(ATTEMPT, 80)]));
    const steps: AttemptSettlementStep[] = [];

    run(steps);
    await vi.advanceTimersByTimeAsync(1);

    expect(steps.at(-1)).toMatchObject({
      kind: 'settled',
      coins: 30,
      lives: 0,
      xp: 0,
      adjusted: true,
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

    expect(steps.at(-1)).toMatchObject({
      kind: 'settled',
      coins: 0,
      lives: 0,
      xp: 40,
      adjusted: false,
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

  describe('summary of the challenge', () => {
    const shieldMovement = (): BackendItemMovement => ({
      id: 'item-1',
      itemInstanceId: 'inst-1',
      itemName: 'Escudo de roble',
      itemType: 'SHIELD',
      movementType: 'RESOLVED',
      remainingUsesAfter: 0,
      maxCharges: 1,
      challengeId: ATTEMPT,
      orderId: 'order-1',
      createdDatetime: '2026-10-27T10:00:00Z',
    });

    const MOTOR_FACTS = {
      verdict: 'PASSED',
      attemptNumber: 2,
      submittedAt: '2026-10-27T09:58:00Z',
      resolutionDurationSeconds: 754,
    };

    it('keeps what Motor says: verdict, attempt number, delivery time and duration', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, MOTOR_FACTS));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      expect(steps.at(-1)).toMatchObject({
        kind: 'settled',
        facts: {
          verdict: 'passed',
          attemptNumber: 2,
          submittedAt: '2026-10-27T09:58:00Z',
          durationSeconds: 754,
        },
        lifeOutcome: 'unchanged',
      });
    });

    it('tolerates a null attempt number (recovery and LLM attempts)', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { ...MOTOR_FACTS, attemptNumber: null }),
      );
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      expect(steps.at(-1)).toMatchObject({ facts: { attemptNumber: null } });
    });

    it('reads the used items of the attempt and tells the shield protected the life', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { ...MOTOR_FACTS, verdict: 'FAILED' }));
      routes[ITEMS_PATH] = (): Observable<unknown> => of(page([shieldMovement()]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);
      // A resolved item alone does not end the wait: the life may still be deducted.
      expect(steps.at(-1)).toEqual({ kind: 'settling' });

      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(steps.at(-1)).toMatchObject({
        kind: 'nothing',
        lifeOutcome: 'shielded',
        items: [{ type: 'SHIELD', outcome: 'consumed' }],
        itemsUnavailable: false,
      });
    });

    it('reads a failed attempt that cost a life, with the lives left now', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { ...MOTOR_FACTS, verdict: 'FAILED' }));
      routes[LIVES_PATH] = (): Observable<unknown> =>
        of(page([{ ...life(ATTEMPT, -1), livesAfter: 2 }]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      expect(steps.at(-1)).toMatchObject({
        kind: 'settled',
        lives: -1,
        lifeOutcome: 'lost',
        livesNow: 2,
      });
    });

    it('leaves the life unknown for a failed attempt that left no entry once the window ends', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { ...MOTOR_FACTS, verdict: 'FAILED' }));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      // Accounting may still be writing the deduction: never "no life at stake" without evidence.
      expect(calls(LIVES_PATH)).toBe(SETTLEMENT_ASKS);
      expect(steps.at(-1)).toMatchObject({ kind: 'nothing', lifeOutcome: 'unknown' });
    });

    it('still summarizes when the items ledger fails, and does not guess the shield', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { ...MOTOR_FACTS, verdict: 'FAILED' }));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 0)]));
      routes[ITEMS_PATH] = (): Observable<unknown> => throwError(() => new Error('500'));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(steps.at(-1)).toMatchObject({
        kind: 'nothing',
        itemsUnavailable: true,
        lifeOutcome: 'unknown',
        items: [],
      });
    });

    it('reads the most lives from the account, and survives the account failing', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, MOTOR_FACTS));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      routes[ACCOUNT_PATH] = (): Observable<unknown> => of({ currentLives: 3, maxLives: 5 });
      const withAccount: AttemptSettlementStep[] = [];

      run(withAccount);
      await vi.advanceTimersByTimeAsync(1);

      expect(withAccount.at(-1)).toMatchObject({ maxLives: 5, livesNow: 3 });

      routes[ACCOUNT_PATH] = (): Observable<unknown> => throwError(() => new Error('500'));
      const withoutAccount: AttemptSettlementStep[] = [];
      run(withoutAccount);
      await vi.advanceTimersByTimeAsync(1);

      expect(withoutAccount.at(-1)).toMatchObject({ kind: 'settled', maxLives: null });
    });

    it('takes the lives now from the account, and from the newest entry only without it', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { ...MOTOR_FACTS, verdict: 'FAILED' }));
      routes[LIVES_PATH] = (): Observable<unknown> =>
        of(page([{ ...life(ATTEMPT, -1), livesAfter: 2 }]));
      // Lives regenerate without leaving an entry: the account is ahead of the ledger.
      routes[ACCOUNT_PATH] = (): Observable<unknown> => of({ currentLives: 4, maxLives: 5 });
      const withAccount: AttemptSettlementStep[] = [];

      run(withAccount);
      await vi.advanceTimersByTimeAsync(1);

      expect(withAccount.at(-1)).toMatchObject({ lifeOutcome: 'lost', livesNow: 4 });

      routes[ACCOUNT_PATH] = (): Observable<unknown> => throwError(() => new Error('500'));
      const withoutAccount: AttemptSettlementStep[] = [];
      run(withoutAccount);
      await vi.advanceTimersByTimeAsync(1);

      expect(withoutAccount.at(-1)).toMatchObject({ lifeOutcome: 'lost', livesNow: 2 });
    });

    it('keeps the facts when the ledgers never answer', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, MOTOR_FACTS));
      routes[COINS_PATH] = (): Observable<unknown> => throwError(() => new Error('500'));
      routes[LIVES_PATH] = (): Observable<unknown> => throwError(() => new Error('500'));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(steps.at(-1)).toMatchObject({ kind: 'timeout', facts: { verdict: 'passed' } });
      expect(steps.at(-1)).not.toHaveProperty('reason');
    });
  });

  describe('the cohort whose account is read', () => {
    it('reads the cohort Motor names when the page was opened without one', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { verdict: 'PASSED', courseId: COURSE }),
      );
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps, undefined, null);
      await vi.advanceTimersByTimeAsync(1);

      expect(calls(COINS_PATH)).toBe(1);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 50 });
    });

    it('says it cannot confirm, without reading Accounting, when no cohort is known', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, { verdict: 'PASSED', courseId: null }));
      const steps: AttemptSettlementStep[] = [];

      run(steps, undefined, null);
      await vi.advanceTimersByTimeAsync(1);

      expect(get.mock.calls.filter(([url]) => String(url).startsWith('/accounting'))).toHaveLength(
        0,
      );
      expect(steps.at(-1)).toMatchObject({
        kind: 'timeout',
        reason: 'unconfirmed',
        facts: { verdict: 'passed' },
      });
    });
  });

  describe('a ledger that fails on its own', () => {
    const notFound = (): Observable<unknown> =>
      throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
    const serverError = (): Observable<unknown> =>
      throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' }));

    it('stops asking at once when Accounting answers 404 (a wrong course, or no account)', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, { verdict: 'PASSED', coins: 50 }));
      routes[COINS_PATH] = notFound;
      routes[LIVES_PATH] = notFound;
      routes[ITEMS_PATH] = notFound;
      routes[ACCOUNT_PATH] = notFound;
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(calls(COINS_PATH)).toBe(1);
      expect(steps.at(-1)).toMatchObject({
        kind: 'timeout',
        reason: 'unconfirmed',
        facts: { verdict: 'passed' },
      });
    });

    it('still reads the coins and the items when only the lives ledger fails', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, { verdict: 'PASSED', coins: 50 }));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      routes[LIVES_PATH] = serverError;
      routes[ACCOUNT_PATH] = (): Observable<unknown> => of({ currentLives: 3, maxLives: 3 });
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      // forkJoin would have cancelled the siblings of the failed read: here each one completes.
      expect(calls(ITEMS_PATH)).toBe(1);
      expect(steps.at(-1)).toMatchObject({
        kind: 'settled',
        coins: 50,
        lifeOutcome: 'unchanged',
        itemsUnavailable: false,
        livesNow: 3,
      });
    });

    it('shows the life lost and says the coins are unknown when only the coins ledger fails', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { verdict: 'FAILED' }));
      routes[COINS_PATH] = serverError;
      routes[LIVES_PATH] = (): Observable<unknown> => of(page([life(ATTEMPT, -1)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(steps.at(-1)).toMatchObject({
        kind: 'settled',
        lives: -1,
        lifeOutcome: 'lost',
        coinsUnavailable: true,
      });
    });
  });

  describe('waiting for the evidence of the attempt', () => {
    const FAILED = { verdict: 'FAILED', submittedAt: '2026-10-27T09:58:00Z' };

    const item = (
      itemInstanceId: string,
      itemType: string,
      extra: Partial<BackendItemMovement> = {},
    ): BackendItemMovement => ({
      id: `item-${itemInstanceId}`,
      itemInstanceId,
      itemName: itemType === 'SHIELD' ? 'Escudo de roble' : 'Amuleto de XP',
      itemType,
      movementType: 'RESOLVED',
      remainingUsesAfter: 0,
      maxCharges: 1,
      challengeId: ATTEMPT,
      orderId: 'order-1',
      createdDatetime: '2026-10-27T10:00:00Z',
      ...extra,
    });

    it('keeps waiting after a resolved shield and reads the life deducted one ask later', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, FAILED));
      routes[ITEMS_PATH] = (): Observable<unknown> => of(page([item('inst-1', 'SHIELD')]));
      routes[LIVES_PATH] = sequence(page<BackendLivesMovement>([]), page([life(ATTEMPT, -1)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);
      expect(steps.at(-1)).toEqual({ kind: 'settling' });

      await vi.advanceTimersByTimeAsync(SETTLEMENT_RETRY_MS);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', lives: -1, lifeOutcome: 'lost' });
      expect(calls(LIVES_PATH)).toBe(2);
    });

    it('keeps waiting after an item movement and shows the coins that arrive later', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { verdict: 'PASSED', coins: 50, submittedAt: FAILED.submittedAt }),
      );
      routes[ITEMS_PATH] = (): Observable<unknown> => of(page([item('inst-2', 'XP_BOOST')]));
      routes[COINS_PATH] = sequence(page<BackendCoinsMovement>([]), page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);
      expect(steps.at(-1)).toEqual({ kind: 'settling' });

      await vi.advanceTimersByTimeAsync(SETTLEMENT_RETRY_MS);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 50, xp: 12 });
    });

    it('never shows 0 coins while the coins Motor awarded are missing from the ledger', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, { verdict: 'PASSED', coins: 50 }));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(steps.at(-1)).toMatchObject({ kind: 'timeout', facts: { verdict: 'passed' } });
    });

    it('ends the wait at once when Motor awarded no coins on a passed attempt', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 12, { verdict: 'PASSED', coins: 0 }));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      expect(calls(COINS_PATH)).toBe(1);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 0, xp: 12 });
    });

    it('reads the bounded ledgers since a little before the delivery, in UTC', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, { submittedAt: '2026-10-27T09:58:00' }));
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 30)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps);
      await vi.advanceTimersByTimeAsync(1);

      for (const path of [COINS_PATH, LIVES_PATH, ITEMS_PATH]) {
        expect(paramsOf(path)).toEqual({
          page: 0,
          size: LEDGER_PAGE_SIZE,
          from: '2026-10-27T09:56:00.000Z',
        });
      }
    });

    it('stops at the page cap and leaves a cut ledger unconfirmed', async () => {
      routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, FAILED));
      routes[COINS_PATH] = (): Observable<unknown> =>
        of({
          ...page([coin('newer-attempt', 10)]),
          totalElements: 10 * LEDGER_PAGE_SIZE,
          totalPages: 10,
        });
      const steps: AttemptSettlementStep[] = [];

      run(steps, { reopened: true });
      await vi.advanceTimersByTimeAsync(1);

      expect(calls(COINS_PATH)).toBe(LEDGER_MAX_PAGES);
      expect(steps.at(-1)).toMatchObject({ kind: 'timeout', facts: { verdict: 'failed' } });
    });

    describe('with the items Motor reports', () => {
      const withItems = (consumedItemIds: string[]): Partial<MotorAttemptResult> => ({
        ...FAILED,
        reservedItems: [
          { itemInstanceId: 'inst-1', itemEffect: 'ABSORB_FAILURE' },
          { itemInstanceId: 'inst-2', itemEffect: 'XP_BOOST' },
        ],
        consumedItemIds,
      });

      it('takes the shield from Motor and ends the wait without a lives entry', async () => {
        routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, withItems(['inst-1'])));
        routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 0)]));
        routes[ITEMS_PATH] = (): Observable<unknown> =>
          of(page([item('inst-1', 'SHIELD'), item('inst-2', 'XP_BOOST')]));
        const steps: AttemptSettlementStep[] = [];

        run(steps);
        await vi.advanceTimersByTimeAsync(1);

        // inst-2 was reserved but not consumed, so it is not listed.
        expect(steps.at(-1)).toMatchObject({
          kind: 'nothing',
          lifeOutcome: 'shielded',
          items: [{ instanceId: 'inst-1', name: 'Escudo de roble' }],
          itemsUnavailable: false,
        });
      });

      it('does not read a shield from the ledger when Motor says it was not consumed', async () => {
        routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, withItems([])));
        routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 0)]));
        routes[ITEMS_PATH] = (): Observable<unknown> => of(page([item('inst-1', 'SHIELD')]));
        const steps: AttemptSettlementStep[] = [];

        run(steps);
        await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

        expect(steps.at(-1)).toMatchObject({ lifeOutcome: 'unknown', items: [] });
      });

      it('leaves the items unknown when a consumed one never reaches the item ledger', async () => {
        routes[MOTOR_PATH] = sequence(motor('COMPLETED', 0, withItems(['inst-1'])));
        routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 0)]));
        const steps: AttemptSettlementStep[] = [];

        run(steps);
        await vi.advanceTimersByTimeAsync(1);
        expect(steps.at(-1)).toEqual({ kind: 'settling' });

        await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);
        expect(steps.at(-1)).toMatchObject({
          lifeOutcome: 'shielded',
          items: [],
          itemsUnavailable: true,
        });
      });
    });
  });

  describe('a reopened attempt', () => {
    const DELIVERED = '2026-10-27T09:58:00';

    beforeEach(() => vi.setSystemTime(new Date('2026-10-30T12:00:00Z')));

    it('reads Motor and the ledgers once, without waiting, for an old delivery', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { verdict: 'PASSED', coins: 50, submittedAt: DELIVERED }),
      );
      routes[COINS_PATH] = (): Observable<unknown> => of(page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps, { reopened: true });
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(calls(MOTOR_PATH)).toBe(1);
      expect(calls(COINS_PATH)).toBe(1);
      expect(paramsOf(COINS_PATH)).toMatchObject({ from: '2026-10-27T09:56:00.000Z' });
      expect(steps).toMatchObject([
        { kind: 'correcting' },
        { kind: 'settling' },
        { kind: 'settled', coins: 50 },
      ]);
    });

    it('says the life could not be confirmed when an old failed attempt has no trace', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 0, { verdict: 'FAILED', submittedAt: DELIVERED }),
      );
      const steps: AttemptSettlementStep[] = [];

      run(steps, { reopened: true });
      await vi.advanceTimersByTimeAsync(SETTLEMENT_WINDOW_MS + SETTLEMENT_RETRY_MS);

      expect(calls(LIVES_PATH)).toBe(1);
      expect(steps.at(-1)).toMatchObject({ kind: 'nothing', lifeOutcome: 'unknown' });
    });

    it('reports pending-manual from the one Motor read', async () => {
      routes[MOTOR_PATH] = sequence(motor('PENDING_MANUAL', null, { submittedAt: DELIVERED }));
      const steps: AttemptSettlementStep[] = [];

      run(steps, { reopened: true });
      await vi.advanceTimersByTimeAsync(1);

      expect(steps).toEqual([{ kind: 'correcting' }, { kind: 'pending-manual' }]);
      expect(calls(COINS_PATH)).toBe(0);
    });

    // 12:00:00Z is 09:00:00 in Buenos Aires, where Motor stamps its zoneless times.
    const SECONDS_AGO_MOTOR = '2026-10-30T08:59:55';
    const SECONDS_AGO_ZONED = '2026-10-30T11:59:55Z';
    const LONG_AGO_ZONED = '2026-10-27T12:58:00Z';

    const reopenWithMovementsLate = async (
      motorSubmittedAt: string,
      options: SettleOptions,
    ): Promise<AttemptSettlementStep[]> => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { verdict: 'PASSED', submittedAt: motorSubmittedAt }),
      );
      routes[COINS_PATH] = sequence(page<BackendCoinsMovement>([]), page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps, options);
      await vi.advanceTimersByTimeAsync(SETTLEMENT_RETRY_MS + 1);
      return steps;
    };

    it('waits for the rewards when the theoretical service says it was delivered seconds ago', async () => {
      // Motor's own time is far in the past here: the delivery time of the page is the one that counts.
      const steps = await reopenWithMovementsLate(DELIVERED, {
        reopened: true,
        deliveredAt: SECONDS_AGO_ZONED,
      });

      expect(calls(COINS_PATH)).toBe(2);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 50 });
    });

    it('waits when only Motor says it, reading its zoneless time as Buenos Aires time', async () => {
      const steps = await reopenWithMovementsLate(SECONDS_AGO_MOTOR, { reopened: true });

      expect(calls(COINS_PATH)).toBe(2);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 50 });
    });

    it('falls back to Motor when the page has no delivery time', async () => {
      const steps = await reopenWithMovementsLate(SECONDS_AGO_MOTOR, {
        reopened: true,
        deliveredAt: null,
      });

      expect(calls(COINS_PATH)).toBe(2);
      expect(steps.at(-1)).toMatchObject({ kind: 'settled', coins: 50 });
    });

    it('reads once for an old delivery, whichever service tells the time', async () => {
      // Delivered a minute ago in Buenos Aires: past the window, so no wait (read as UTC it would be 3 h).
      await reopenWithMovementsLate('2026-10-30T08:59:00', { reopened: true });

      expect(calls(COINS_PATH)).toBe(1);
    });

    it('reads once when the page says the delivery was long ago', async () => {
      await reopenWithMovementsLate(SECONDS_AGO_MOTOR, {
        reopened: true,
        deliveredAt: LONG_AGO_ZONED,
      });

      expect(calls(COINS_PATH)).toBe(1);
    });

    it('still waits when the attempt was delivered moments ago (a reload)', async () => {
      routes[MOTOR_PATH] = sequence(
        motor('COMPLETED', 12, { verdict: 'PASSED', submittedAt: '2026-10-30T11:59:55Z' }),
      );
      routes[COINS_PATH] = sequence(page<BackendCoinsMovement>([]), page([coin(ATTEMPT, 50)]));
      const steps: AttemptSettlementStep[] = [];

      run(steps, { reopened: true });
      await vi.advanceTimersByTimeAsync(SETTLEMENT_RETRY_MS + 1);

      expect(calls(COINS_PATH)).toBe(2);
      expect(steps).toMatchObject([
        { kind: 'correcting' },
        { kind: 'settling' },
        { kind: 'settled', coins: 50 },
      ]);
    });
  });
});

describe('the delivery time of the ledger window', () => {
  it('reads a Motor time without a zone as UTC and keeps one with a zone', () => {
    expect(submittedInstant('2026-10-27T09:58:00')).toBe(Date.parse('2026-10-27T09:58:00Z'));
    expect(submittedInstant('2026-10-27T09:58:00-03:00')).toBe(Date.parse('2026-10-27T12:58:00Z'));
    expect(submittedInstant(null)).toBeNull();
    expect(submittedInstant('not a date')).toBeNull();
  });

  it('starts the reads two minutes before the delivery, or reads the newest pages without it', () => {
    expect(ledgerFrom({ submittedAt: '2026-10-27T09:58:00.250' } as MotorAttemptResult)).toBe(
      '2026-10-27T09:56:00.250Z',
    );
    expect(ledgerFrom({ submittedAt: null } as MotorAttemptResult)).toBeUndefined();
  });
});

describe('the delivery time that tells a recent delivery', () => {
  it('keeps the zone of the page time and reads a zoneless Motor time as Buenos Aires time', () => {
    expect(deliveryInstant('2026-10-27T12:58:00Z', null)).toBe(Date.parse('2026-10-27T12:58:00Z'));
    expect(deliveryInstant(null, '2026-10-27T09:58:00')).toBe(Date.parse('2026-10-27T12:58:00Z'));
    expect(deliveryInstant(undefined, '2026-10-27T09:58:00-03:00')).toBe(
      Date.parse('2026-10-27T12:58:00Z'),
    );
  });

  it('prefers the page time, skips one it cannot read, and is null without any', () => {
    expect(deliveryInstant('2026-10-27T12:58:00Z', '2026-01-01T00:00:00')).toBe(
      Date.parse('2026-10-27T12:58:00Z'),
    );
    expect(deliveryInstant('not a date', '2026-10-27T09:58:00')).toBe(
      Date.parse('2026-10-27T12:58:00Z'),
    );
    expect(deliveryInstant(null, null)).toBeNull();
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

    expect(summary).toEqual({ coins: 40, lives: -1, count: 3, coinEntries: 2, adjusted: true });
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
