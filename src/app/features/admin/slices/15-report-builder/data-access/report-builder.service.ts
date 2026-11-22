import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, ResourceRef, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, from, map, mergeMap, of, switchMap, toArray } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

import {
  ReportMetricInfo,
  ReportRunRequest,
  ReportRunResponse,
  ReportTemplate,
} from '../../../data-access/reports.models';
import {
  MAX_LOADED_ROWS,
  MAX_PAGE_SIZE,
  REPORT_METRICS_ENDPOINT,
  REPORT_RUN_ENDPOINT,
  REPORT_TEMPLATES_ENDPOINT,
} from './report-builder.models';

/** The report-builder page shows safe local fallbacks for these failures. */
const quiet = (): HttpContext => new HttpContext().set(SKIP_ERROR_TOAST, true);

/**
 * Pages of one report asked at the same time. One at a time: the backend recomputes every row of
 * the report on each page (2026-P4-BE/tpi-backoffice#364), so asking in parallel would multiply the
 * load on the database.
 * TODO(backoffice#364): one call with every row once the backend accepts a bigger page.
 */
const CONCURRENT_PAGES = 1;

/**
 * Data access of the dynamic report builder (US-15 phase 2, 15-T8), against
 * the contract frozen in S2-00. The Backoffice speaks snake_case on the wire
 * (BE #115), so every call goes through the global case converter while the
 * code keeps camelCase. Queries are resources, so they must be created from an
 * injection context (e.g. a component field initializer).
 */
@Injectable({ providedIn: 'root' })
export class ReportBuilderService {
  private readonly httpService = inject(HttpGenericService);

  /** Metric catalog: every metric with its source and whether it can be used today. */
  metricsResource(): HttpResourceRef<ReportMetricInfo[] | undefined> {
    return this.httpService.resource<ReportMetricInfo[]>(() => ({
      url: REPORT_METRICS_ENDPOINT,
      context: quiet(),
    }));
  }

  /** Templates owned by the caller; the backend never returns someone else's. */
  templatesResource(): HttpResourceRef<ReportTemplate[] | undefined> {
    return this.httpService.resource<ReportTemplate[]>(() => ({
      url: REPORT_TEMPLATES_ENDPOINT,
      context: quiet(),
    }));
  }

  /**
   * Runs a report whenever the request returned by `request` changes, and resolves with every row
   * of it (up to `MAX_LOADED_ROWS`): the backend pages the run, so the pages are asked for and
   * joined here, and the builder pages, searches and filters the whole report itself. Running is
   * a read that the backend exposes as POST (the config travels in the body); `undefined` means
   * nothing to run yet. The page and size of the request are ignored: the pages are the backend's.
   *
   * @param request reactive source of the request, usually a signal
   */
  runResource(
    request: () => ReportRunRequest | undefined,
  ): ResourceRef<ReportRunResponse | undefined> {
    return rxResource({
      params: request,
      stream: ({ params }) => this.runWholeReport(params),
    });
  }

  /**
   * Runs one page of a report whenever the request changes: the Backoffice filters, sorts and pages
   * every row first (`sort`, `include`, `exclude`, `ranges`), so only the rows on screen travel and
   * `totalElements` counts the whole report. `undefined` means nothing to run yet.
   *
   * @param request reactive source of the request, with its page, size, order and filters
   */
  runPageResource(
    request: () => ReportRunRequest | undefined,
  ): ResourceRef<ReportRunResponse | undefined> {
    return rxResource({
      params: request,
      stream: ({ params }) =>
        this.httpService.post<ReportRunResponse, ReportRunRequest>(REPORT_RUN_ENDPOINT, params, {
          context: quiet(),
        }),
    });
  }

  /**
   * Saves the current definition as a template of the caller.
   *
   * @param template template to save; its id is null until the backend assigns one
   * @returns the saved template, with its id
   */
  saveTemplate(template: ReportTemplate): Observable<ReportTemplate> {
    return this.httpService.post<ReportTemplate, ReportTemplate>(
      REPORT_TEMPLATES_ENDPOINT,
      template,
      { context: quiet() },
    );
  }

  /**
   * First page of the run, then the rest in order. The answer is the first page with every row, so
   * `totalElements` still tells how many the backend has: more than the rows means the report was
   * cut at `MAX_LOADED_ROWS`.
   */
  private runWholeReport(request: ReportRunRequest): Observable<ReportRunResponse> {
    return this.runPage(request, 0).pipe(
      switchMap(first => {
        const pages = remainingPages(first);
        if (pages.length === 0) {
          return of(first);
        }
        return from(pages).pipe(
          mergeMap(
            page => this.runPage(request, page).pipe(map(answer => ({ page, rows: answer.rows }))),
            CONCURRENT_PAGES,
          ),
          toArray(),
          map(rest => ({
            ...first,
            rows: [
              ...first.rows,
              ...rest.sort((a, b) => a.page - b.page).flatMap(answer => answer.rows),
            ],
          })),
        );
      }),
    );
  }

  private runPage(request: ReportRunRequest, page: number): Observable<ReportRunResponse> {
    return this.httpService.post<ReportRunResponse, ReportRunRequest>(
      REPORT_RUN_ENDPOINT,
      { ...request, page, size: MAX_PAGE_SIZE },
      { context: quiet() },
    );
  }
}

/** Pages after the first that are needed to hold the report, never past `MAX_LOADED_ROWS` rows. */
function remainingPages(first: ReportRunResponse): number[] {
  const size = first.size > 0 ? first.size : MAX_PAGE_SIZE;
  const wanted = Math.min(first.totalElements, MAX_LOADED_ROWS);
  const pages = Math.ceil(wanted / size);
  return Array.from({ length: Math.max(0, pages - 1) }, (_, index) => index + 1);
}
