import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  Observable,
  concat,
  defer,
  exhaustMap,
  forkJoin,
  ignoreElements,
  map,
  of,
  reduce,
  switchMap,
  take,
  takeWhile,
  tap,
  timeout,
  timer,
  catchError,
} from 'rxjs';

import { HttpGenericService } from '../../../../core/http/http-generic.service';
import { SKIP_ERROR_TOAST } from '../../../../core/http/http-context-tokens';
import { ACCOUNTING_ENDPOINTS } from '../../../accounting/data-access/accounting-http/accounting-endpoints';
import { historyParams } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendLivesMovement,
  GRADE_CORRECTION_TYPES,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';

/** How often the settlement asks Motor and Accounting again while it waits for them. */
export const SETTLEMENT_RETRY_MS = 1000;

/** How long one read (a Motor call, or the coins and lives calls together) may take before it fails. */
export const SETTLEMENT_READ_TIMEOUT_MS = 4000;

/** How long each wait lasts at most: first for the correction, then for its movements. */
export const SETTLEMENT_WINDOW_MS = 15_000;

/** Asks made in one wait: one at once and then one per retry, all inside the window. */
export const SETTLEMENT_ASKS = SETTLEMENT_WINDOW_MS / SETTLEMENT_RETRY_MS + 1;

/** How long the reward animation plays before the account is read again. */
export const REWARD_ANIMATION_MS = 2000;

/**
 * Motor status of an attempt whose correction is done (`GET .../intentos/{attemptId}`). Motor
 * keeps the attempt in another status while it corrects it.
 */
export const MOTOR_STATUS_COMPLETED = 'COMPLETED';

/** Motor status of an attempt waiting for a professor's manual correction. */
export const MOTOR_STATUS_PENDING_MANUAL = 'PENDING_MANUAL';

/** Motor verdict of an attempt the student passed. */
export const MOTOR_VERDICT_PASSED = 'PASSED';

/** Motor verdict of an attempt the student did not pass. */
export const MOTOR_VERDICT_FAILED = 'FAILED';

/** What Motor says about the attempt: passed, failed, or nothing the screen can trust yet. */
export type AttemptVerdict = 'passed' | 'failed' | 'unknown';

/**
 * Reads Motor's verdict without guessing: an empty or unexpected value is unknown, not failed.
 * @param verdict the verdict field of the attempt in Motor
 * @returns the verdict the screen can tell the student
 */
export const verdictOf = (verdict: string | null | undefined): AttemptVerdict =>
  verdict === MOTOR_VERDICT_PASSED
    ? 'passed'
    : verdict === MOTOR_VERDICT_FAILED
      ? 'failed'
      : 'unknown';

/**
 * Entries of the own movements read for the settlement. The attempt's entries are the newest, so
 * the first page holds them; the backend caps the size.
 */
const MOVEMENTS_PAGE_SIZE = 50;

/** What the attempt changed in the student's account, from the ledgers, and the XP from Motor. */
export interface AttemptSettlementSettled {
  kind: 'settled';
  /** Signed coins delta of the attempt's entries: positive credits, negative debits. */
  coins: number;
  /** Signed lives delta of the attempt's entries: -1 when a life was lost. */
  lives: number;
  /** Experience Motor awarded; absent while Motor does not report it. */
  xp?: number;
  /** Whether an entry is a reversal from a grade change ("Ajuste por cambio de nota"). */
  adjusted: boolean;
  /** Whether Motor's verdict is PASSED; unknown counts as not passed, for the coins. */
  passed: boolean;
  /** Motor's verdict, with "unknown" apart from "failed". */
  verdict: AttemptVerdict;
}

/** The attempt ended with no change in the account. */
export interface AttemptSettlementNothing {
  kind: 'nothing';
  /** Motor's verdict: it does not depend on the ledger. */
  verdict: AttemptVerdict;
}

/** A professor corrects the attempt by hand: nothing to show yet. */
export interface AttemptSettlementPendingManual {
  kind: 'pending-manual';
}

/** Motor or Accounting did not answer in time. */
export interface AttemptSettlementTimeout {
  kind: 'timeout';
  /** Motor's verdict when it answered and only Accounting did not; absent when Motor did not. */
  verdict?: AttemptVerdict;
}

/** The final answer of the settlement. */
export type AttemptSettlement =
  | AttemptSettlementSettled
  | AttemptSettlementNothing
  | AttemptSettlementPendingManual
  | AttemptSettlementTimeout;

/** What the settlement shows while it runs: the correction, then the movements, then the answer. */
export type AttemptSettlementStep =
  AttemptSettlement | { kind: 'correcting' } | { kind: 'settling' };

/** Movements of the attempt found in the two ledgers. */
interface AttemptMovements {
  coins: number;
  lives: number;
  /** Entries of the attempt in both ledgers. */
  count: number;
  adjusted: boolean;
}

/**
 * Sums the ledger entries of one attempt. Matches by `sourceReferenceId`, which is the attempt
 * id, and reads the signed deltas as they are stored.
 * @param coins   the coins entries, newest first
 * @param lives   the lives entries, newest first
 * @param attemptId the attempt the entries must belong to
 * @returns the net change and whether it is a grade adjustment
 */
export function summarizeMovements(
  coins: readonly BackendCoinsMovement[],
  lives: readonly BackendLivesMovement[],
  attemptId: string,
): AttemptMovements {
  const ownCoins = coins.filter(entry => entry.sourceReferenceId === attemptId);
  const ownLives = lives.filter(entry => entry.sourceReferenceId === attemptId);
  return {
    coins: ownCoins.reduce((sum, entry) => sum + entry.amount, 0),
    lives: ownLives.reduce((sum, entry) => sum + entry.quantity, 0),
    count: ownCoins.length + ownLives.length,
    adjusted:
      ownCoins.some(
        entry =>
          entry.movementType === 'COINS_REVERSAL' || GRADE_CORRECTION_TYPES.has(entry.movementType),
      ) ||
      ownLives.some(
        entry =>
          entry.movementType === 'LIFE_REVERSAL' || GRADE_CORRECTION_TYPES.has(entry.movementType),
      ),
  };
}

/**
 * Asks `read` every {@link SETTLEMENT_RETRY_MS} until `isDone` accepts an answer, at most
 * {@link SETTLEMENT_ASKS} times. Emits nothing but the last answer: the accepted one, or the
 * last one read when the window ends (`undefined` when no ask answered). A request that does not answer
 * within {@link SETTLEMENT_READ_TIMEOUT_MS} is cancelled and counts as a failed ask: `exhaustMap` would
 * otherwise wait for it and the window announced to the student would stretch for as long as Motor or
 * Accounting hang.
 * @param read   one request; `undefined` when it failed
 * @param isDone whether an answer is the final one
 * @returns the final answer, or the last one read
 */
export function pollUntil<T>(
  read: Observable<T | undefined>,
  isDone: (value: T) => boolean,
): Observable<T | undefined> {
  return timer(0, SETTLEMENT_RETRY_MS).pipe(
    take(SETTLEMENT_ASKS),
    exhaustMap(() =>
      read.pipe(
        timeout(SETTLEMENT_READ_TIMEOUT_MS),
        catchError(() => of(undefined)),
      ),
    ),
    takeWhile(value => value === undefined || !isDone(value), true),
    reduce<T | undefined, T | undefined>((_last, value) => value, undefined),
  );
}

/** Context of a settlement call: the screen explains a delay itself, so no global toast. */
function quietContext(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/**
 * Reads what an attempt changed in the student's account once it is corrected. It asks Motor
 * for the attempt until its correction is done, then Accounting for the coins and lives
 * movements that carry the attempt's id. It never fails: a late or failed answer becomes
 * `timeout`, and the screen keeps showing the grade meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class AttemptSettlementService {
  private readonly http = inject(HttpGenericService);
  private readonly accounting = inject(AccountingService);

  /**
   * Emits the steps of the settlement: `correcting` while Motor corrects, `settling` once the
   * correction is done and the movements are awaited, then one final answer. After a `settled`
   * answer the student's account is read again, once the animation has played.
   * @param courseId    the course of the attempt, which owns the account
   * @param challengeId the challenge of the attempt, part of the Motor path
   * @param attemptId   the attempt to settle
   * @returns the steps, ending with the final answer
   */
  settle(
    courseId: string,
    challengeId: string,
    attemptId: string,
  ): Observable<AttemptSettlementStep> {
    const correction$ = pollUntil(
      this.readAttempt(challengeId, attemptId),
      result =>
        result.status === MOTOR_STATUS_COMPLETED || result.status === MOTOR_STATUS_PENDING_MANUAL,
    );
    return concat(
      of<AttemptSettlementStep>({ kind: 'correcting' }),
      correction$.pipe(
        switchMap((result): Observable<AttemptSettlementStep> => {
          if (result?.status === MOTOR_STATUS_PENDING_MANUAL) {
            return of({ kind: 'pending-manual' });
          }
          if (result?.status !== MOTOR_STATUS_COMPLETED) {
            return of({ kind: 'timeout' });
          }
          return concat(
            of<AttemptSettlementStep>({ kind: 'settling' }),
            this.settleMovements(courseId, attemptId, result.experience, verdictOf(result.verdict)),
          );
        }),
      ),
    );
  }

  /** Waits for the attempt's movements and turns them into the final answer. */
  private settleMovements(
    courseId: string,
    attemptId: string,
    experience: number | null | undefined,
    verdict: AttemptVerdict,
  ): Observable<AttemptSettlement> {
    return pollUntil(
      this.readMovements(courseId, attemptId),
      movements => movements.count > 0,
    ).pipe(
      switchMap(movements => {
        const outcome = this.outcomeOf(movements, experience, verdict);
        // Only a real change reads the account again, after the animation has played.
        return outcome.kind === 'settled'
          ? concat(
              of<AttemptSettlement>(outcome),
              timer(REWARD_ANIMATION_MS).pipe(
                tap(() => this.accounting.userAccounting.reload()),
                ignoreElements(),
              ),
            )
          : of(outcome);
      }),
    );
  }

  /** The final answer for the movements read last; `undefined` when every ask failed. */
  private outcomeOf(
    movements: AttemptMovements | undefined,
    experience: number | null | undefined,
    verdict: AttemptVerdict,
  ): AttemptSettlement {
    if (!movements) return { kind: 'timeout', verdict };
    const xp = typeof experience === 'number' ? experience : undefined;
    // Experience alone is a change too: Motor reports it even when there are no coins or lives to move.
    const changed = movements.coins !== 0 || movements.lives !== 0 || (xp ?? 0) > 0;
    if (!changed) {
      // Entries of the attempt that net to nothing are a definitive "nothing". An empty ledger is not
      // an answer: the window ended before Accounting recorded anything, so the grade stays unconfirmed.
      return movements.count === 0 ? { kind: 'timeout', verdict } : { kind: 'nothing', verdict };
    }
    return {
      kind: 'settled',
      coins: movements.coins,
      lives: movements.lives,
      xp,
      adjusted: movements.adjusted,
      passed: verdict === 'passed',
      verdict,
    };
  }

  /** One read of the attempt in Motor; `undefined` when the request failed. */
  private readAttempt(
    challengeId: string,
    attemptId: string,
  ): Observable<MotorAttemptResult | undefined> {
    const path =
      `/engine-challenge/challenges/${encodeURIComponent(challengeId)}` +
      `/intentos/${encodeURIComponent(attemptId)}`;
    return defer(() => this.http.get<MotorAttemptResult>(path, { context: quietContext() })).pipe(
      catchError(() => of(undefined)),
    );
  }

  /** One read of the newest coins and lives movements; `undefined` when either request failed. */
  private readMovements(
    courseId: string,
    attemptId: string,
  ): Observable<AttemptMovements | undefined> {
    const params = historyParams({ courseId, page: 0, size: MOVEMENTS_PAGE_SIZE });
    return forkJoin({
      coins: this.http.get<BackendHistoryPage<BackendCoinsMovement>>(
        ACCOUNTING_ENDPOINTS.myCoinsMovements(courseId),
        { params, context: quietContext() },
      ),
      lives: this.http.get<BackendHistoryPage<BackendLivesMovement>>(
        ACCOUNTING_ENDPOINTS.myLivesMovements(courseId),
        { params, context: quietContext() },
      ),
    }).pipe(
      map(({ coins, lives }) => summarizeMovements(coins.content, lives.content, attemptId)),
      catchError(() => of(undefined)),
    );
  }
}
