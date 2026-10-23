import { Injectable, inject } from '@angular/core';
import { HttpContext, HttpResourceRef } from '@angular/common/http';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  AuctionCancelRequest,
  AuctionDetail,
  AuctionDraftSort,
  AuctionDraftStatus,
  AuctionLaunchRequest,
  AuctionListItem,
  AuctionOpenRequest,
  AuctionPage,
  AuctionPatchRequest,
  AuctionResponse,
  AuctionScheduleRequest,
} from './auction-manage.models';

/** Paging of a staff auction list; every part is optional and read reactively. */
export interface AuctionPageQuery {
  readonly page?: () => number;
  readonly size?: () => number;
}

/** Paging plus the filters of `GET /drafts`. */
export interface AuctionDraftQuery extends AuctionPageQuery {
  readonly status?: () => AuctionDraftStatus | undefined;
  readonly sort?: () => AuctionDraftSort | undefined;
}

/** The screens show their own error for a failed read, so the interceptor stays quiet. */
function quiet(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}

function pageParams(query: AuctionPageQuery): Record<string, string> {
  return { page: String(query.page?.() ?? 0), size: String(query.size?.() ?? 20) };
}

/**
 * Professor side of the tpi-market auctions of one course: reads as `httpResource` queries that
 * stay idle without a course, commands as Observables. Bodies and answers follow the swagger
 * (see `auction-manage.models.ts`); the case-converter interceptor maps snake_case.
 */
@Injectable({ providedIn: 'root' })
export class AuctionManageService {
  private readonly http = inject(HttpGenericService);

  /** `GET /auctions`: open auctions ordered by nearest close, with the best bid for staff. */
  openAuctions(courseId: () => string | undefined): HttpResourceRef<AuctionListItem[] | undefined> {
    return this.http.resource<AuctionListItem[]>(() => {
      const id = courseId();
      return id ? { url: API.marketAuctions(id), context: quiet() } : undefined;
    });
  }

  /** `GET /auctions/drafts`: drafts and scheduled auctions, paged. */
  drafts(
    courseId: () => string | undefined,
    query: AuctionDraftQuery = {},
  ): HttpResourceRef<AuctionPage | undefined> {
    return this.http.resource<AuctionPage>(() => {
      const id = courseId();
      if (!id) return undefined;
      const params = pageParams(query);
      const sort = query.sort?.();
      if (sort) params['sort'] = sort;
      const status = query.status?.();
      if (status) params['status'] = status;
      return { url: API.marketAuctionDrafts(id), params, context: quiet() };
    });
  }

  /**
   * Ended and cancelled auctions of the course, paged like `/drafts`.
   * TODO(backend): GET /api/market/courses/{courseId}/auctions/history not in tpi-market swagger
   * yet; the list screen shows its own notice while it answers 404.
   */
  history(
    courseId: () => string | undefined,
    query: AuctionPageQuery = {},
  ): HttpResourceRef<AuctionPage | undefined> {
    return this.http.resource<AuctionPage>(() => {
      const id = courseId();
      return id
        ? { url: API.marketAuctionHistory(id), params: pageParams(query), context: quiet() }
        : undefined;
    });
  }

  /** `GET /auctions/{id}/detail`: one auction with its best bid and phase. */
  detail(
    courseId: () => string | undefined,
    auctionId: () => string | undefined,
  ): HttpResourceRef<AuctionDetail | undefined> {
    return this.http.resource<AuctionDetail>(() => {
      const id = courseId();
      const auction = auctionId();
      return id && auction
        ? { url: API.marketAuctionDetail(id, auction), context: quiet() }
        : undefined;
    });
  }

  /** `GET /auctions/{id}`: the staff copy in any state, with the version edits must send. */
  auction(
    courseId: () => string | undefined,
    auctionId: () => string | undefined,
  ): HttpResourceRef<AuctionResponse | undefined> {
    return this.http.resource<AuctionResponse>(() => {
      const id = courseId();
      const auction = auctionId();
      return id && auction ? { url: API.marketAuction(id, auction), context: quiet() } : undefined;
    });
  }

  /** `POST /auctions`: launches the auction right away. */
  launch(courseId: string, body: AuctionLaunchRequest): Observable<AuctionResponse> {
    return this.http.post<AuctionResponse, AuctionLaunchRequest>(
      API.marketAuctions(courseId),
      body,
    );
  }

  /** `POST /auctions/drafts`: saves a draft that opens no bidding and holds no coins. */
  createDraft(courseId: string, body: AuctionLaunchRequest): Observable<AuctionResponse> {
    return this.http.post<AuctionResponse, AuctionLaunchRequest>(
      API.marketAuctionDrafts(courseId),
      body,
    );
  }

  /** `PATCH /auctions/{id}`: edits a draft or a scheduled auction (merge patch + version). */
  update(
    courseId: string,
    auctionId: string,
    body: AuctionPatchRequest,
  ): Observable<AuctionResponse> {
    return this.http.patch<AuctionResponse, AuctionPatchRequest>(
      API.marketAuction(courseId, auctionId),
      body,
    );
  }

  /** `POST /auctions/{id}/schedule`: schedules a complete draft. */
  schedule(
    courseId: string,
    auctionId: string,
    body: AuctionScheduleRequest,
  ): Observable<AuctionResponse> {
    return this.http.post<AuctionResponse, AuctionScheduleRequest>(
      API.marketAuctionSchedule(courseId, auctionId),
      body,
    );
  }

  /** `POST /auctions/{id}/cancel`: cancels a draft, scheduled or open auction. */
  cancel(
    courseId: string,
    auctionId: string,
    body: AuctionCancelRequest,
  ): Observable<AuctionResponse> {
    return this.http.post<AuctionResponse, AuctionCancelRequest>(
      API.marketAuctionCancel(courseId, auctionId),
      body,
    );
  }

  /**
   * Opens a draft now.
   * TODO(backend): POST /api/market/courses/{courseId}/auctions/{auctionId}/open not in
   * tpi-market swagger yet.
   */
  openNow(
    courseId: string,
    auctionId: string,
    body: AuctionOpenRequest,
  ): Observable<AuctionResponse> {
    return this.http.post<AuctionResponse, AuctionOpenRequest>(
      API.marketAuctionOpen(courseId, auctionId),
      body,
    );
  }
}
