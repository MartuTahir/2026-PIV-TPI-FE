import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import {
  Observable,
  concat,
  defer,
  filter,
  forkJoin,
  ignoreElements,
  map,
  of,
  switchMap,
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
  BackendLivesMovement,
  GRADE_CORRECTION_TYPES,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { readAllPages } from '../../../accounting/data-access/read-all-pages';
import { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';
import {
  SETTLEMENT_READ_TIMEOUT_MS,
  SETTLEMENT_WINDOW_MS,
  pollUntil,
} from '../../data-access/settlement-polling';
import { LifeOutcome, inferLifeOutcome, shieldAbsorbedFailure } from './attempt-summary';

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
 * Motor's `status = FAILED` is not read here on purpose: it means the attempt was closed WITHOUT a
 * verdict (expired, cancelled, abandoned).
 * @param verdict the verdict field of the attempt in Motor
 * @returns the verdict the screen can tell the student
 */
export const verdictOf = (verdict: string | null | undefined): AttemptVerdict =>
  verdict === MOTOR_VERDICT_PASSED
    ? 'passed'
    : verdict === MOTOR_VERDICT_FAILED
      ? 'failed'
      : 'unknown';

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
  /** Position among the student's attempts; null for recovery and LLM attempts. */
  attemptNumber: number | null;
  /** When the student delivered. */
  submittedAt: string | null;
  /** How long the student took, in seconds. */
  durationSeconds: number | null;
  /** How long the attempt allowed, in seconds; null without a time limit. */
  limitSeconds?: number | null;
  /** Cohort Motor names for the attempt, which owns its Accounting account; null when it does not say. */
  courseId: string | null;
}

/** What the ledgers say about the lives of the attempt, next to the account change. */
export interface AttemptSettlementDetails {
  facts: AttemptFacts;
  /** What happened to the lives; an inference, see {@link inferLifeOutcome}. */
  lifeOutcome: LifeOutcome;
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
  /** Whether Motor's verdict is PASSED; unknown counts as not passed, for the coins. */
  passed: boolean;
  /** Motor's verdict, with "unknown" apart from "failed". */
  verdict: AttemptVerdict;
}

/** The attempt ended with no change in coins, lives or XP (items may still have applied). */
export interface AttemptSettlementNothing extends AttemptSettlementDetails {
  kind: 'nothing';
  /** Motor's verdict: it does not depend on the ledger. */
  verdict: AttemptVerdict;
}

/** A professor corrects the attempt by hand: nothing to show yet. */
export interface AttemptSettlementPendingManual {
  kind: 'pending-manual';
}

/** Motor or Accounting did not answer in time; the facts are kept when Motor did answer. */
export interface AttemptSettlementTimeout {
  kind: 'timeout';
  facts?: AttemptFacts;
  /** Motor's verdict when it answered and only Accounting did not; absent when Motor did not. */
  verdict?: AttemptVerdict;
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
  /** Entries of the attempt in the coins and lives ledgers. */
  count: number;
  /** Coins entries of the attempt. */
  coinEntries: number;
  adjusted: boolean;
  /** The lives entries of the attempt, newest first. */
  lifeEntries: BackendLivesMovement[];
  /** Lives the student has now: the account, or else the newest lives entry, whatever caused it. */
  livesNow: number | null;
  maxLives: number | null;
  /**
   * Motor's attempt read again in the same ask, or undefined when that read failed. Motor lists
   * the consumed items only once Accounting settles the attempt, so the answer read when the
   * correction ended may not name the shield yet.
   */
  motor: MotorAttemptResult | undefined;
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
 * @returns the attempt number, delivery time, duration, time limit and cohort
 */
export function factsOf(motor: MotorAttemptResult): AttemptFacts {
  return {
    attemptNumber: typeof motor.attemptNumber === 'number' ? motor.attemptNumber : null,
    submittedAt: motor.submittedAt ?? null,
    durationSeconds:
      typeof motor.resolutionDurationSeconds === 'number' ? motor.resolutionDurationSeconds : null,
    limitSeconds: limitSecondsOf(motor.startedAt, motor.expiresAt),
    courseId: motor.courseId ?? null,
  };
}

/**
 * How long the attempt allowed: from Motor's `started_at` to its `expires_at` (the earlier of the
 * attempt timer and the challenge's due date). Both are Motor's zoneless times, read the same way,
 * so the zone cancels out; the student view's `closesAt` (UTC) is not mixed in.
 * @param startedAt Motor's `started_at`
 * @param expiresAt Motor's `expires_at`
 * @returns the seconds, or null when either is missing or the deadline is not after the start
 */
function limitSecondsOf(
  startedAt: string | null | undefined,
  expiresAt: string | null | undefined,
): number | null {
  const started = instantOf(startedAt, MOTOR_ZONE);
  const expires = instantOf(expiresAt, MOTOR_ZONE);
  if (started === null || expires === null) return null;
  const seconds = Math.round((expires - started) / 1000);
  return seconds > 0 ? seconds : null;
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

/**
 * Whether a delivery happened within the settlement window, so Motor and Accounting may still be
 * writing what it leaves. An unknown delivery time counts as recent: waiting is the safe side.
 * @param delivered the instant of the delivery (see {@link deliveryInstant}), or null
 * @returns whether the delivery is recent
 */
export function isRecentDelivery(delivered: number | null): boolean {
  return delivered === null || Date.now() - delivered < SETTLEMENT_WINDOW_MS;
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

/**
 * Whether the ledgers already hold everything the attempt leaves in them, so the wait can end.
 * The coins are in when the ledger has the attempt's entry Motor announced (none is expected when
 * Motor awarded 0; any coins or lives entry counts while Motor hides the amount). On a failed
 * attempt the life is in when the lives ledger has its entry, or when Motor (read again in the same
 * ask) says a consumed item absorbed the failure.
 * @param movements the movements read
 * @param motor     Motor's answer for the attempt when its correction ended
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
  const livesIn =
    verdictOf(motor.verdict) !== 'failed' ||
    (!movements.livesUnavailable && movements.lifeEntries.length > 0) ||
    shieldAbsorbedFailure(movements.motor ?? motor);
  return coinsIn && livesIn;
}

/** Whether a merged page holds fewer entries than the ledger has: the page cap cut it. */
function isCut(page: BackendHistoryPage<unknown>): boolean {
  return page.content.length < page.totalElements;
}

/** The answer when the account cannot be read at all, keeping what Motor said. */
function unconfirmedOf(motor: MotorAttemptResult): AttemptSettlementTimeout {
  return {
    kind: 'timeout',
    facts: factsOf(motor),
    verdict: verdictOf(motor.verdict),
    reason: 'unconfirmed',
  };
}

/** The timeout answer, keeping what Motor said when it did answer. */
function timeoutOf(motor: MotorAttemptResult | undefined): AttemptSettlementTimeout {
  return motor
    ? { kind: 'timeout', facts: factsOf(motor), verdict: verdictOf(motor.verdict) }
    : { kind: 'timeout' };
}

/** Context of a settlement call: the screen explains a delay itself, so no global toast. */
function quietContext(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/**
 * Reads what an attempt changed in the student's account once it is corrected, and what Motor says
 * about it. It asks Motor for the attempt until its correction is done, then Accounting for the
 * coins and lives movements that carry the attempt's id. It never fails: a late or failed answer
 * becomes `timeout`, and the screen keeps showing the grade meanwhile. The items of the attempt are
 * not read here: the page takes them from Motor's summary (`NodeFeedbackService.settledSummary`).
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
          // Delivered moments ago (the student reloaded the page): the movements may still come.
          if (isRecentDelivery(deliveryInstant(options.deliveredAt, result?.submittedAt))) {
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
            this.readMovements(cohort, challengeId, attemptId, ledgerFrom(result)).pipe(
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
            this.settleMovements(courseId, challengeId, attemptId, result),
          );
        }),
      ),
    );
  }

  /** Waits for the attempt's movements and turns them into the final answer. */
  private settleMovements(
    courseId: string | null,
    challengeId: string,
    attemptId: string,
    motor: MotorAttemptResult,
  ): Observable<AttemptSettlement> {
    const cohort = courseId ?? motor.courseId;
    // Without a cohort there is no account to read: say it cannot be confirmed instead of guessing one.
    if (!cohort) return of(unconfirmedOf(motor));
    return pollUntil(
      this.readMovements(cohort, challengeId, attemptId, ledgerFrom(motor)),
      movements => isSettled(movements, motor),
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
    const verdict = verdictOf(motor.verdict);
    if (!movements) return { kind: 'timeout', facts, verdict };
    // Neither the coins nor the lives could be read: a 404 will not change, a failure may be late.
    if (movements.coinsUnavailable && movements.livesUnavailable) {
      return movements.missing
        ? { kind: 'timeout', facts, verdict, reason: 'unconfirmed' }
        : { kind: 'timeout', facts, verdict };
    }
    // A ledger cut by the page cap may hide the attempt's entries: nothing can be confirmed.
    if (movements.cut) return { kind: 'timeout', facts, verdict };
    const motorCoins = motorCoinsOf(motor);
    // The coins Motor announced are not in the ledger yet: showing 0 would be false.
    if (
      !movements.coinsUnavailable &&
      motorCoins !== null &&
      motorCoins !== 0 &&
      movements.coinEntries === 0
    ) {
      return { kind: 'timeout', facts, verdict };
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
      verdict !== 'failed'
    ) {
      return { kind: 'timeout', facts, verdict };
    }
    const details: AttemptSettlementDetails = {
      facts,
      // Without the lives ledger a lost life cannot be seen: only Motor's shield is still known.
      lifeOutcome: inferLifeOutcome(
        verdict,
        movements.lifeEntries,
        shieldAbsorbedFailure(movements.motor ?? motor),
        attemptId,
      ),
      coinsUnavailable: movements.coinsUnavailable,
      livesNow: movements.livesNow,
      maxLives: movements.maxLives,
    };
    if (!changed) return { kind: 'nothing', verdict, ...details };
    return {
      kind: 'settled',
      coins: movements.coins,
      lives: movements.lives,
      xp,
      adjusted: movements.adjusted,
      passed: verdict === 'passed',
      verdict,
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
   * One read of the coins and lives movements since a little before the delivery, of the account,
   * and of the attempt in Motor again. Each request fails on its own: a failure only leaves its part
   * unknown and never cancels the others (a plain `forkJoin` would drop the siblings on the first
   * error).
   * @param from lower bound of the reads (see {@link ledgerFrom}); undefined reads the newest pages
   */
  private readMovements(
    courseId: string,
    challengeId: string,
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
        account: this.http
          .get<BackendAccountState>(ACCOUNTING_ENDPOINTS.myAccount(courseId), {
            context: quietContext(),
          })
          .pipe(catchError(() => of(null))),
        motor: this.readAttempt(challengeId, attemptId),
      }).pipe(
        map(({ coins, lives, account, motor }): AttemptMovements => {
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
            motor,
            coinsUnavailable: typeof coins === 'string',
            livesUnavailable: typeof lives === 'string',
            missing: coins === 'missing' || lives === 'missing',
            cut: [coins, lives].some(read => typeof read !== 'string' && isCut(read)),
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
