import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';

import {
  ReportMetricInfo,
  ReportRunRequest,
  ReportRunResponse,
  ReportTemplate,
} from '../../../data-access/reports.models';
import {
  REPORT_METRICS_ENDPOINT,
  REPORT_RUN_ENDPOINT,
  REPORT_TEMPLATES_ENDPOINT,
} from './report-builder.models';

/**
 * Data access of the dynamic report builder (US-15 phase 2, 15-T8), against
 * the contract frozen in S2-00. The Backoffice speaks snake_case on the wire
 * (BE #115), so every call goes through the global case converter while the
 * code keeps camelCase. Queries are resources, so they must be created from an
 * injection context (e.g. a component field initializer).
 * (BE #115), so every call goes through the global case converter. Queries are resources, so they must be created
 * from an injection context (e.g. a component field initializer).
 */
@Injectable({ providedIn: 'root' })
export class ReportBuilderService {
  private readonly httpService = inject(HttpGenericService);

  /** Metric catalog: every metric with its source and whether it can be used today. */
  metricsResource(): HttpResourceRef<ReportMetricInfo[] | undefined> {
    return this.httpService.resource<ReportMetricInfo[]>(() => REPORT_METRICS_ENDPOINT);
  }

  /** Templates owned by the caller; the backend never returns someone else's. */
  templatesResource(): HttpResourceRef<ReportTemplate[] | undefined> {
    return this.httpService.resource<ReportTemplate[]>(() => REPORT_TEMPLATES_ENDPOINT);
  }

  /**
   * Runs a report whenever the request returned by `request` changes. Running
   * is a read that the backend exposes as POST (the config travels in the
   * body), so it stays a resource; `undefined` means nothing to run yet.
   *
   * @param request reactive source of the request, usually a signal
   */
  runResource(
    request: () => ReportRunRequest | undefined,
  ): HttpResourceRef<ReportRunResponse | undefined> {
    return this.httpService.resource<ReportRunResponse>(() => {
      const body = request();
      if (!body) {
        return undefined;
      }
      return { url: REPORT_RUN_ENDPOINT, method: 'POST', body };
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
    );
  }
}
