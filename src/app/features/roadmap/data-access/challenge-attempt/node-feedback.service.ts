import { HttpContext, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, defer, map, of, switchMap, type Observable } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';
import { I18nPort } from '../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { pollUntil } from '../../../challenges/theoretical-challenges/data-access/attempt-settlement.service';

/** Newest own attempts read to find whether Accounting settled the one just finished. */
const SETTLEMENT_ATTEMPTS_PAGE = 10;

/** Result of the latest counted attempt returned by the challenge engine. */
export interface NodeCountedAttempt {
  state: string;
  countedAttemptId: string | null;
  countedScore: number | null;
  verdict: string | null;
  attemptsLeft: number | null;
}

/** One correction finding; wire keys are converted to camelCase by the shared interceptor. */
export interface AttemptFeedbackItem {
  severity: string;
  message: string;
  code: string | null;
  file: string | null;
  line: number | null;
}

/** Correction summary returned by the challenge engine. */
export interface AttemptFeedbackSummary {
  feedbackState: string;
  summaryItems: AttemptFeedbackItem[];
  /** Grading and item-consumption result included by Motor in summary responses. */
  result?: AttemptFeedbackResult | null;
  /**
   * Set by the front, never by Motor: the wait ended before Accounting settled the attempt, so a
   * reserved item outside the consumed list may still be spent. The recap shows it as pending.
   */
  itemsPending?: boolean;
}

export interface AttemptFeedbackResult {
  /** `PASSED` or `FAILED` once graded. */
  verdict?: string | null;
  reservedItems?: readonly { itemInstanceId: string; itemEffect: string }[] | null;
  consumedItemIds?: readonly string[] | null;
  experience?: number | null;
  coins?: number | string | null;
  totalCoinsAwarded?: number | string | null;
  experienceBreakdown?: {
    modifiers?:
      | readonly {
          type: string;
          effect?: string;
          multiplier?: number;
          bonusXp?: number;
        }[]
      | null;
  } | null;
}

/** The fields of `GET /engine-challenge/attempts/me` read to tell a settled attempt. */
interface OwnAttemptsPage {
  content: readonly {
    detail: {
      attemptId: string;
      accountingSettlement?: unknown;
      accountingRejection?: unknown;
    };
  }[];
}

/**
 * Whether the summary already tells the fate of every reserved item: there is none, or each one
 * is in the consumed list. A reserved item outside it may still be waiting for Accounting.
 */
export function itemOutcomeKnown(summary: AttemptFeedbackSummary): boolean {
  const result = summary.result;
  const consumed = new Set(result?.consumedItemIds ?? []);
  return (result?.reservedItems ?? []).every(item => consumed.has(item.itemInstanceId));
}

/**
 * Whether a reserved item was spent in the attempt. A shield only absorbs a failure: Motor lists
 * it among the consumed items of a passed attempt too, while Accounting keeps its charge, so a
 * passed attempt never spent it.
 */
export function itemWasUsed(
  result: AttemptFeedbackResult,
  item: { itemInstanceId: string; itemEffect: string },
): boolean {
  if (!(result.consumedItemIds ?? []).includes(item.itemInstanceId)) return false;
  return item.itemEffect !== 'ABSORB_FAILURE' || result.verdict !== 'PASSED';
}

@Injectable({ providedIn: 'root' })
export class NodeFeedbackService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  countedAttempt(
    courseId: string,
    nodeId: string,
    challengeId: string,
    options?: { quiet?: boolean },
  ): Observable<NodeCountedAttempt> {
    const context = options?.quiet ? new HttpContext().set(SKIP_ERROR_TOAST, true) : undefined;
    return this.http.get<NodeCountedAttempt>(
      `/engine-challenge/courses/${encodeURIComponent(courseId)}/students/me/nodes/${encodeURIComponent(nodeId)}/challenges/${encodeURIComponent(challengeId)}/counted-attempt`,
      context ? { context } : undefined,
    );
  }

  summary(attemptId: string, options?: { quiet?: boolean }): Observable<AttemptFeedbackSummary> {
    const headers = new HttpHeaders({ 'Accept-Language': this.i18n.lang() });
    return this.http.get<AttemptFeedbackSummary>(
      `/engine-challenge/attempts/${encodeURIComponent(attemptId)}/summary`,
      {
        headers,
        ...(options?.quiet ? { context: new HttpContext().set(SKIP_ERROR_TOAST, true) } : {}),
      },
    );
  }

  /**
   * The summary of an attempt just finished, once its items are settled. Motor closes the attempt
   * first and records which reserved items were spent only when Accounting settles it, a few
   * seconds later: read before that, a spent shield looks unused. So while a reserved item is not
   * in the consumed list, this waits for the attempt's settlement (or the end of the window) and
   * reads the summary again. When the window ends unsettled and an item is still unaccounted for,
   * the summary comes with `itemsPending`. Quiet: the screen handles a failure itself.
   */
  settledSummary(attemptId: string): Observable<AttemptFeedbackSummary> {
    return this.summary(attemptId, { quiet: true }).pipe(
      switchMap(summary =>
        itemOutcomeKnown(summary)
          ? of(summary)
          : pollUntil(this.accountingSettled(attemptId), settled => settled).pipe(
              switchMap(settled =>
                this.summary(attemptId, { quiet: true }).pipe(
                  map(next =>
                    settled === true || itemOutcomeKnown(next)
                      ? next
                      : { ...next, itemsPending: true },
                  ),
                ),
              ),
            ),
      ),
    );
  }

  /** One read of whether Accounting settled (or rejected) the attempt; `undefined` on failure. */
  private accountingSettled(attemptId: string): Observable<boolean | undefined> {
    return defer(() =>
      this.http.get<OwnAttemptsPage>(
        `/engine-challenge/attempts/me?page=0&size=${SETTLEMENT_ATTEMPTS_PAGE}`,
        { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
      ),
    ).pipe(
      map(page => {
        const detail = page.content.find(entry => entry.detail.attemptId === attemptId)?.detail;
        return !!detail && (!!detail.accountingSettlement || !!detail.accountingRejection);
      }),
      catchError(() => of(undefined)),
    );
  }
}
