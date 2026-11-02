import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  Observable,
  concat,
  defer,
  exhaustMap,
  filter,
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
import { httpStatusOf } from '../../../../core/models/problem-details.model';
import { ACCOUNTING_ENDPOINTS } from '../../../accounting/data-access/accounting-http/accounting-endpoints';
import { historyParams } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import {
  BackendAccountState,
  BackendCoinsMovement,
  BackendHistoryPage,
  BackendItemMovement,
  BackendLivesMovement,
  GRADE_CORRECTION_TYPES,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { readAllPages } from '../../../accounting/data-access/read-all-pages';
import { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';
import {
  AttemptVerdict,
  LifeOutcome,
  MotorItems,
  SHIELD_ITEM_TYPE,
  UsedItem,
  inferLifeOutcome,
  motorItemsOf,
  recapItems,
  usedItemsOf,
  verdictOf,
} from './attempt-summary';

/** How often the settlement asks Motor and Accounting again while it waits for them. */
export const SETTLEMENT_RETRY_MS = 1000;

/** How long one read (a Motor call, or the ledger calls together) may take before it fails. */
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

/** Entries per page of each ledger read: the most the Accounting history endpoints accept. */
export const LEDGER_PAGE_SIZE = 100;

/**
 * Most pages read of each ledger. The reads start a little before the delivery (`from`), so the
 * attempt's entries are there whatever came after; the cap keeps a busy account from firing many
 * requests, and a ledger cut by it leaves the summary unconfirmed instead of incomplete.
 */
export const LEDGER_MAX_PAGES = 5;

/**
 * How long before the delivery the ledger reads start. Motor and Accounting stamp their times
 * with their own clocks, so a small margin keeps a skew from leaving the attempt's entries out.
 */
export const LEDGER_FROM_MARGIN_MS = 2 * 60_000;

/** How the settlement reads the attempt: waiting right after a delivery, or once when reopened. */
export interface SettleOptions {
  /**
   * The page opened on an attempt delivered before. If it was delivered longer ago than
   * {@link SETTLEMENT_WINDOW_MS}, Motor and Accounting are read once, without waiting.
   */
  reopened?: boolean;
  /**
   * When the page's own service says the attempt was delivered (`AttemptResult.submittedAt`, with a
   * zone). It decides whether a reopened attempt is recent; without it Motor's zoneless time is
   * read as Buenos Aires time (see {@link deliveryInstant}).
   */
  deliveredAt?: string | null;
}

/** What Motor says about the attempt, kept for the summary of the challenge. */
export interface AttemptFacts {
  /** How the challenge ended; null while the correction is pending or Motor gives no verdict. */
  verdict: AttemptVerdict | null;
  /** Position among the student's attempts; null for recovery and LLM attempts. */
  attemptNumber: number | null;
  /** When the student delivered. */
  submittedAt: string | null;
  /** How long the student took, in seconds. */
  durationSeconds: number | null;
}

/** What the ledgers say about the lives and items of the attempt, next to the account change. */
export interface AttemptSettlementDetails {
  facts: AttemptFacts;
  /** What happened to the lives; an inference, see {@link inferLifeOutcome}. */
  lifeOutcome: LifeOutcome;
  /** The items that applied: charges lost or consumed. */
  items: UsedItem[];
  /** The item ledger could not be read, so the items (and the shield) are unknown. */
  itemsUnavailable: boolean;
  /** The coins ledger could not be read, so the coins of the attempt are unknown. */
  coinsUnavailable?: boolean;
  /** Lives the student has now, from the account; the newest lives entry when it could not be read. */
  livesNow: number | null;
  /** Most lives the student can have in the course, from the account; null when it could not be read. */
  maxLives: number | null;
}

/** What the attempt changed in the student's account, from the ledgers, and the XP from Motor. */
export interface AttemptSettlementSettled extends AttemptSettlementDetails {
  kind: 'settled';
  /** Signed coins delta of the attempt's entries: positive credits, negative debits. */
  coins: number;
  /** Signed lives delta of the attempt's entries: -1 when a life was lost. */
  lives: number;
  /** Experience Motor awarded; absent while Motor does not report it. */
  xp?: number;
  /** Whether an entry is a reversal from a grade change ("Ajuste por cambio de nota"). */
  adjusted: boolean;
}

/** The attempt ended with no change in coins, lives or XP (items may still have applied). */
export interface AttemptSettlementNothing extends AttemptSettlementDetails {
  kind: 'nothing';
}

/** A professor corrects the attempt by hand: nothing to show yet. */
export interface AttemptSettlementPendingManual {
  kind: 'pending-manual';
}

/** Motor or Accounting did not answer in time; the facts are kept when Motor did answer. */
export interface AttemptSettlementTimeout {
  kind: 'timeout';
  facts?: AttemptFacts;
  /**
   * `unconfirmed`: Accounting answered that the account's ledgers do not exist (404), so waiting
   * would not help and nothing can be confirmed. Absent: the movements were only late.
   */
  reason?: 'unconfirmed';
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

/** Movements of the attempt found in the ledgers. */
interface AttemptMovements {
  coins: number;
  lives: number;
  /** Entries of the attempt in the coins and lives ledgers; item movements do not count. */
  count: number;
  /** Coins entries of the attempt. */
  coinEntries: number;
  adjusted: boolean;
  /** The lives entries of the attempt, newest first. */
  lifeEntries: BackendLivesMovement[];
  /** Lives the student has now: the account, or else the newest lives entry, whatever caused it. */
  livesNow: number | null;
  maxLives: number | null;
  /** The items the item ledger shows for the attempt. */
  items: UsedItem[];
  itemsUnavailable: boolean;
  /** The coins or the lives ledger failed; that part is unknown and the others still show. */
  coinsUnavailable: boolean;
  livesUnavailable: boolean;
  /** Accounting answered 404 for the coins or the lives ledger: the wait cannot end any better. */
  missing: boolean;
  /** A ledger had more entries than the pages read, so the attempt's may be missing. */
  cut: boolean;
}

/** A ledger read that failed: `missing` when Accounting answered 404, `failed` otherwise. */
type LedgerFailure = 'missing' | 'failed';

/** What one ledger read gave: its merged page, or why it failed. */
type LedgerRead<T> = BackendHistoryPage<T> | LedgerFailure;

/** The page of a ledger read, or an empty list when it failed. */
function contentOf<T>(read: LedgerRead<T>): T[] {
  return typeof read === 'string' ? [] : read.content;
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
): Pick<AttemptMovements, 'coins' | 'lives' | 'count' | 'coinEntries' | 'adjusted'> {
  const ownCoins = coins.filter(entry => entry.sourceReferenceId === attemptId);
  const ownLives = lives.filter(entry => entry.sourceReferenceId === attemptId);
  return {
    coins: ownCoins.reduce((sum, entry) => sum + entry.amount, 0),
    lives: ownLives.reduce((sum, entry) => sum + entry.quantity, 0),
    count: ownCoins.length + ownLives.length,
    coinEntries: ownCoins.length,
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
 * What Motor says about the attempt, for the summary.
 * @param motor Motor's answer for the attempt
 * @returns the verdict, attempt number, delivery time and duration
 */
export function factsOf(motor: MotorAttemptResult): AttemptFacts {
  return {
    verdict: verdictOf(motor.verdict),
    attemptNumber: typeof motor.attemptNumber === 'number' ? motor.attemptNumber : null,
    submittedAt: motor.submittedAt ?? null,
    durationSeconds:
      typeof motor.resolutionDurationSeconds === 'number' ? motor.resolutionDurationSeconds : null,
  };
}

/**
 * When the student delivered, in milliseconds, for the ledger window. Motor sends `submitted_at`
 * as a date-time without a zone in Buenos Aires local time (UTC-3; checked against the theoretical
 * service, which sends the same instant with `Z`). It is read as UTC on purpose: that instant is
 * three hours earlier than the real one, which only widens the window and never leaves the
 * attempt's entries out, whatever zone Motor runs on. Not for display: the date pipes read a
 * value without a zone as local time, which is right for students in Argentina.
 * @param submittedAt Motor's `submitted_at`
 * @returns the instant, or null when it is missing or unreadable
 */
export function submittedInstant(submittedAt: string | null | undefined): number | null {
  return instantOf(submittedAt, 'Z');
}

/** Offset of Argentina, where Motor stamps its zoneless times; the country has no daylight saving. */
const MOTOR_ZONE = '-03:00';

/**
 * When the student delivered, in milliseconds, for deciding whether the delivery is recent. Unlike
 * {@link submittedInstant}, this is the real instant: the ledger window may be wider than the
 * delivery, but "delivered moments ago" must not be off by three hours. It takes the delivery
 * time of the theoretical service (it carries `Z`) and, when that is missing, reads Motor's
 * zoneless `submitted_at` as Buenos Aires time.
 * @param deliveredAt the delivery time of the theoretical service, with a zone
 * @param motorSubmittedAt Motor's `submitted_at`, without a zone
 * @returns the instant, or null when neither can be read
 */
export function deliveryInstant(
  deliveredAt: string | null | undefined,
  motorSubmittedAt: string | null | undefined,
): number | null {
  return instantOf(deliveredAt, 'Z') ?? instantOf(motorSubmittedAt, MOTOR_ZONE);
}

/** Parses a date-time, taking `assumedZone` for a value that carries none. */
function instantOf(value: string | null | undefined, assumedZone: string): number | null {
  if (!value) return null;
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const instant = Date.parse(zoned ? value : `${value}${assumedZone}`);
  return Number.isNaN(instant) ? null : instant;
}

/**
 * Lower bound of the ledger reads: a margin before the delivery, ISO-8601 in UTC (`Z`), which is
 * what the Accounting history endpoints take as `from`.
 * @param motor Motor's answer for the attempt
 * @returns the bound, or undefined when the delivery time is unknown (the newest pages are read)
 */
export function ledgerFrom(motor: MotorAttemptResult): string | undefined {
  const instant = submittedInstant(motor.submittedAt);
  return instant === null ? undefined : new Date(instant - LEDGER_FROM_MARGIN_MS).toISOString();
}

/** Coins Motor awarded, as a number; null while Motor hides or does not report them. */
function motorCoinsOf(motor: MotorAttemptResult): number | null {
  if (motor.coins === null || motor.coins === undefined || motor.coins === '') return null;
  const coins = Number(motor.coins);
  return Number.isFinite(coins) ? coins : null;
}

/** Whether a consumed item absorbed the failure: Motor says it, or the item ledger shows a shield. */
function shieldedOf(motorItems: MotorItems | null, ledgerItems: readonly UsedItem[]): boolean {
  return motorItems
    ? motorItems.absorbedFailure
    : ledgerItems.some(item => item.type === SHIELD_ITEM_TYPE);
}

/**
 * Whether the ledgers already hold everything the attempt leaves in them, so the wait can end.
 * Item movements never end it alone: Accounting resolves the items first and may write the coins
 * or the life a moment later. The coins are in when the ledger has the attempt's entry Motor
 * announced (none is expected when Motor awarded 0; any coins or lives entry counts while Motor
 * hides the amount). On a failed attempt the life is in when the lives ledger has its entry, or
 * when Motor says a consumed item absorbed the failure. Motor's consumed items must be in the item
 * ledger too, which gives their name and charges.
 * @param movements the movements read
 * @param motor     Motor's answer for the attempt
 * @returns whether the summary is complete
 */
function isSettled(movements: AttemptMovements, motor: MotorAttemptResult): boolean {
  // A 404 does not heal by asking again (wrong course, or no account yet): stop and say so.
  if (movements.missing) return true;
  if (movements.cut) return false;
  const motorCoins = motorCoinsOf(motor);
  const coinsIn =
    !movements.coinsUnavailable &&
    (motorCoins === null ? movements.count > 0 : motorCoins === 0 || movements.coinEntries > 0);
  const motorItems = motorItemsOf(motor);
  const livesIn =
    verdictOf(motor.verdict) !== 'failed' ||
    (!movements.livesUnavailable && movements.lifeEntries.length > 0) ||
    motorItems?.absorbedFailure === true;
  const itemsIn = movements.itemsUnavailable || recapItems(movements.items, motorItems) !== null;
  return coinsIn && livesIn && itemsIn;
}

/** Whether a merged page holds fewer entries than the ledger has: the page cap cut it. */
function isCut(page: BackendHistoryPage<unknown>): boolean {
  return page.content.length < page.totalElements;
}

/** The answer when the account cannot be read at all, keeping what Motor said. */
function unconfirmedOf(motor: MotorAttemptResult): AttemptSettlementTimeout {
  return { kind: 'timeout', facts: factsOf(motor), reason: 'unconfirmed' };
}

/** The timeout answer, keeping what Motor said when it did answer. */
function timeoutOf(motor: MotorAttemptResult | undefined): AttemptSettlementTimeout {
  return motor ? { kind: 'timeout', facts: factsOf(motor) } : { kind: 'timeout' };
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
 * Reads what an attempt changed in the student's account once it is corrected, and what Motor says
 * about it. It asks Motor for the attempt until its correction is done, then Accounting for the
 * coins, lives and items movements that carry the attempt's id. It never fails: a late or failed
 * answer becomes `timeout`, and the screen keeps showing the grade meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class AttemptSettlementService {
  private readonly http = inject(HttpGenericService);
  private readonly accounting = inject(AccountingService);

  /**
   * Emits the steps of the settlement: `correcting` while Motor corrects, `settling` once the
   * correction is done and the movements are awaited, then one final answer. After a `settled`
   * answer the student's account is read again, once the animation has played. A reopened attempt
   * delivered longer ago than the window is read once instead: its movements are written already.
   * @param courseId    the cohort the page was opened with, which owns the Accounting account;
   *                    null falls back to the cohort Motor names for the attempt (`course_id`)
   * @param challengeId the challenge of the attempt, part of the Motor path
   * @param attemptId   the attempt to settle
   * @param options     whether the page reopened an attempt delivered before
   * @returns the steps, ending with the final answer
   */
  settle(
    courseId: string | null,
    challengeId: string,
    attemptId: string,
    options: SettleOptions = {},
  ): Observable<AttemptSettlementStep> {
    if (!options.reopened) return this.awaitSettlement(courseId, challengeId, attemptId);
    return concat(
      of<AttemptSettlementStep>({ kind: 'correcting' }),
      this.readAttempt(challengeId, attemptId).pipe(
        timeout(SETTLEMENT_READ_TIMEOUT_MS),
        catchError(() => of(undefined)),
        switchMap((result): Observable<AttemptSettlementStep> => {
          const delivered = deliveryInstant(options.deliveredAt, result?.submittedAt);
          // Delivered moments ago (the student reloaded the page): the movements may still come.
          if (delivered === null || Date.now() - delivered < SETTLEMENT_WINDOW_MS) {
            return this.awaitSettlement(courseId, challengeId, attemptId).pipe(
              // The wait starts with its own `correcting`, already shown.
              filter(step => step.kind !== 'correcting'),
            );
          }
          if (result?.status === MOTOR_STATUS_PENDING_MANUAL) return of({ kind: 'pending-manual' });
          if (result?.status !== MOTOR_STATUS_COMPLETED) return of(timeoutOf(result));
          const cohort = courseId ?? result.courseId;
          if (!cohort) return of(unconfirmedOf(result));
          return concat(
            of<AttemptSettlementStep>({ kind: 'settling' }),
            this.readMovements(cohort, attemptId, ledgerFrom(result)).pipe(
              timeout(SETTLEMENT_READ_TIMEOUT_MS),
              catchError(() => of(undefined)),
              map(movements => this.outcomeOf(movements, result, attemptId)),
            ),
          );
        }),
      ),
    );
  }

  /** Waits for the correction and then for the movements, asking again while they are missing. */
  private awaitSettlement(
    courseId: string | null,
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
            return of(timeoutOf(undefined));
          }
          return concat(
            of<AttemptSettlementStep>({ kind: 'settling' }),
            this.settleMovements(courseId, attemptId, result),
          );
        }),
      ),
    );
  }

  /** Waits for the attempt's movements and turns them into the final answer. */
  private settleMovements(
    courseId: string | null,
    attemptId: string,
    motor: MotorAttemptResult,
  ): Observable<AttemptSettlement> {
    const cohort = courseId ?? motor.courseId;
    // Without a cohort there is no account to read: say it cannot be confirmed instead of guessing one.
    if (!cohort) return of(unconfirmedOf(motor));
    return pollUntil(this.readMovements(cohort, attemptId, ledgerFrom(motor)), movements =>
      isSettled(movements, motor),
    ).pipe(
      switchMap(movements => {
        const outcome = this.outcomeOf(movements, motor, attemptId);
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

  /** The final answer for the movements read last; `undefined` movements mean every ask failed. */
  private outcomeOf(
    movements: AttemptMovements | undefined,
    motor: MotorAttemptResult,
    attemptId: string,
  ): AttemptSettlement {
    const facts = factsOf(motor);
    if (!movements) return { kind: 'timeout', facts };
    // Neither the coins nor the lives could be read: a 404 will not change, a failure may be late.
    if (movements.coinsUnavailable && movements.livesUnavailable) {
      return movements.missing
        ? { kind: 'timeout', facts, reason: 'unconfirmed' }
        : { kind: 'timeout', facts };
    }
    // A ledger cut by the page cap may hide the attempt's entries: nothing can be confirmed.
    if (movements.cut) return { kind: 'timeout', facts };
    const motorCoins = motorCoinsOf(motor);
    // The coins Motor announced are not in the ledger yet: showing 0 would be false.
    if (
      !movements.coinsUnavailable &&
      motorCoins !== null &&
      motorCoins !== 0 &&
      movements.coinEntries === 0
    ) {
      return { kind: 'timeout', facts };
    }
    const xp = typeof motor.experience === 'number' ? motor.experience : undefined;
    // Experience alone is a change too: Motor reports it even when there are no coins or lives to move.
    const changed = movements.coins !== 0 || movements.lives !== 0 || (xp ?? 0) > 0;
    // An empty ledger on a passed or undecided attempt whose coins Motor hides is not an answer:
    // the window ended before Accounting recorded anything, so it stays unconfirmed. A failed one
    // shows its summary, with the life unknown when the ledger has no trace of it.
    if (
      !changed &&
      !movements.coinsUnavailable &&
      movements.count === 0 &&
      motorCoins === null &&
      facts.verdict !== 'failed'
    ) {
      return { kind: 'timeout', facts };
    }
    const motorItems = motorItemsOf(motor);
    const items = recapItems(movements.items, motorItems);
    const details: AttemptSettlementDetails = {
      facts,
      // Without the lives ledger a lost life cannot be seen: only Motor's shield is still known.
      lifeOutcome: inferLifeOutcome(
        facts.verdict,
        movements.lifeEntries,
        shieldedOf(motorItems, movements.items),
        attemptId,
      ),
      // A consumed item still missing from the item ledger leaves the items unknown.
      items: movements.itemsUnavailable ? [] : (items ?? []),
      itemsUnavailable: movements.itemsUnavailable || items === null,
      coinsUnavailable: movements.coinsUnavailable,
      livesNow: movements.livesNow,
      maxLives: movements.maxLives,
    };
    if (!changed) return { kind: 'nothing', ...details };
    return {
      kind: 'settled',
      coins: movements.coins,
      lives: movements.lives,
      xp,
      adjusted: movements.adjusted,
      ...details,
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

  /**
   * One read of the coins, lives and items movements since a little before the delivery, and of
   * the account. Each request fails on its own: a failure only leaves its part unknown and never
   * cancels the others (a plain `forkJoin` would drop the siblings on the first error).
   * @param from lower bound of the reads (see {@link ledgerFrom}); undefined reads the newest pages
   */
  private readMovements(
    courseId: string,
    attemptId: string,
    from: string | undefined,
  ): Observable<AttemptMovements> {
    // Deferred like `readAttempt`: each ask of the wait builds its own requests, so a retry is a new
    // read and not a replay of the first one.
    return defer(() =>
      forkJoin({
        coins: this.readLedger<BackendCoinsMovement>(
          ACCOUNTING_ENDPOINTS.myCoinsMovements(courseId),
          courseId,
          from,
        ),
        lives: this.readLedger<BackendLivesMovement>(
          ACCOUNTING_ENDPOINTS.myLivesMovements(courseId),
          courseId,
          from,
        ),
        items: this.readLedger<BackendItemMovement>(
          ACCOUNTING_ENDPOINTS.myItemsMovements(courseId),
          courseId,
          from,
        ),
        account: this.http
          .get<BackendAccountState>(ACCOUNTING_ENDPOINTS.myAccount(courseId), {
            context: quietContext(),
          })
          .pipe(catchError(() => of(null))),
      }).pipe(
        map(({ coins, lives, items, account }): AttemptMovements => {
          const coinRows = contentOf(coins);
          const lifeRows = contentOf(lives);
          const base = summarizeMovements(coinRows, lifeRows, attemptId);
          return {
            ...base,
            lifeEntries: lifeRows.filter(entry => entry.sourceReferenceId === attemptId),
            // The account is the truth: lives regenerate without leaving an entry, so the newest
            // entry of a reopened old attempt could be stale. It is only the fallback.
            livesNow: account?.currentLives ?? lifeRows[0]?.livesAfter ?? null,
            maxLives: account?.maxLives ?? null,
            items: usedItemsOf(contentOf(items), attemptId),
            itemsUnavailable: typeof items === 'string',
            coinsUnavailable: typeof coins === 'string',
            livesUnavailable: typeof lives === 'string',
            missing: coins === 'missing' || lives === 'missing',
            cut: [coins, lives, items].some(read => typeof read !== 'string' && isCut(read)),
          };
        }),
      ),
    );
  }

  /**
   * Every page of one ledger since `from`, at most {@link LEDGER_MAX_PAGES}, merged into one page
   * whose `totalElements` still tells when the cap cut it. A failure answers why instead of
   * failing: `missing` for a 404 (the course has no such account), `failed` for anything else.
   */
  private readLedger<T extends { id: string }>(
    url: string,
    courseId: string,
    from: string | undefined,
  ): Observable<LedgerRead<T>> {
    return readAllPages<BackendHistoryPage<T>>(
      page =>
        this.http.get<BackendHistoryPage<T>>(url, {
          params: historyParams({ courseId, page, size: LEDGER_PAGE_SIZE, from }),
          context: quietContext(),
        }),
      row => row.id,
      first => first.totalPages,
      (first, content) => ({ ...first, content }),
      LEDGER_MAX_PAGES,
    ).pipe(
      catchError((error: unknown) =>
        of<LedgerFailure>(httpStatusOf(error) === 404 ? 'missing' : 'failed'),
      ),
    );
  }
}
