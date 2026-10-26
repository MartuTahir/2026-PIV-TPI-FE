import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, throwError, timeout } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import {
  AuctionBidRequest,
  AuctionBidResponse,
  AuctionBidWithdrawalResponse,
  AuctionOwnBidResponse,
  StudentAuctionItem,
} from './course-auctions-student.models';

export const BID_REQUEST_TIMEOUT_MS = 30_000;

function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

/**
 * Student queries and bidding commands for the course auctions (US-8396, US-8397).
 */
@Injectable({ providedIn: 'root' })
export class CourseAuctionsStudentService {
  private readonly http = inject(HttpGenericService);

  /**
   * Reactive query for the open, unexpired auctions of a course, ordered by nearest close.
   */
  openAuctions(
    courseId: () => string | undefined,
  ): HttpResourceRef<StudentAuctionItem[] | undefined> {
    return this.http.resource<StudentAuctionItem[]>(() => {
      const id = courseId();
      return id ? { url: API.marketAuctions(id), context: quiet() } : undefined;
    });
  }

  /**
   * Queries the caller's confirmed bid in one auction. Answers null on 404 (no bid placed yet).
   */
  getOwnBid(courseId: string, auctionId: string): Observable<AuctionOwnBidResponse | null> {
    return this.http
      .get<AuctionOwnBidResponse>(API.marketAuctionOwnBid(courseId, auctionId), {
        context: quiet(),
      })
      .pipe(
        catchError((err: unknown) => {
          if (httpStatusOf(err) === 404) {
            return of(null);
          }
          return throwError(() => err);
        }),
      );
  }

  /**
   * Loads the student's own bid for each auction in the given list.
   * Catches errors individually so a transient failure on one auction does not discard results.
   */
  fetchOwnBids(
    courseId: string,
    auctionIds: readonly string[],
  ): Observable<{ bids: Record<string, AuctionOwnBidResponse | null>; hasErrors: boolean }> {
    if (auctionIds.length === 0) return of({ bids: {}, hasErrors: false });
    const requests = auctionIds.map(id =>
      this.getOwnBid(courseId, id).pipe(
        map(bid => ({ id, bid, error: false })),
        catchError(() => of({ id, bid: null, error: true })),
      ),
    );
    return forkJoin(requests).pipe(
      map(results => {
        const bids: Record<string, AuctionOwnBidResponse | null> = {};
        let hasErrors = false;
        for (const r of results) {
          bids[r.id] = r.bid;
          if (r.error) hasErrors = true;
        }
        return { bids, hasErrors };
      }),
    );
  }

  /**
   * Registers a pending bid attempt. Returns 202 with status PENDING.
   */
  placeBid(
    courseId: string,
    auctionId: string,
    request: AuctionBidRequest,
  ): Observable<AuctionBidResponse> {
    return this.http
      .post<AuctionBidResponse, AuctionBidRequest>(
        API.marketAuctionBids(courseId, auctionId),
        request,
        {
          context: quiet(),
        },
      )
      .pipe(timeout(BID_REQUEST_TIMEOUT_MS));
  }

  /**
   * Withdraws the student's confirmed bid in a blind auction.
   */
  withdrawBid(courseId: string, auctionId: string): Observable<AuctionBidWithdrawalResponse> {
    return this.http.delete<AuctionBidWithdrawalResponse>(
      API.marketAuctionBids(courseId, auctionId),
      {
        context: quiet(),
      },
    );
  }
}
