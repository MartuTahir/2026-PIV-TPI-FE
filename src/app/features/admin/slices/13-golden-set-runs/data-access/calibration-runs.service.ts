import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

/** Endpoint of the calibration runs facade owned by the Backoffice (#3539). */
export const CALIBRATION_RUNS_ENDPOINT = '/backoffice/llm/golden-set/runs';

/**
 * Data-access service of the golden set runs slice (S13, HU06).
 *
 * T07 owns the institutional calibration: the Backoffice facade forwards what T07
 * answers (a free object, the schema is not closed yet), so the pages read the
 * answers through the tolerant helpers of `calibration-run.models`. Every call
 * skips the case converter: the answer must arrive exactly as T07 sent it, or the
 * per-dimension error keys (which are data, not field names) would be deformed.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationRunsService {
  private readonly httpService = inject(HttpGenericService);

  /** Context that keeps the T07 answer exactly as the facade forwards it. */
  private readonly keepWireCase = new HttpContext().set(SKIP_CASE_CONVERSION, true);

  /**
   * Reactive query of the calibration runs. The answer is a free object, so it is
   * returned untouched and normalized by the caller.
   *
   * @returns the raw list answer; undefined while it is loading.
   */
  runsResource(): HttpResourceRef<unknown> {
    return this.httpService.resource<unknown>(() => ({
      url: CALIBRATION_RUNS_ENDPOINT,
      context: this.keepWireCase,
    }));
  }

  /**
   * Starts an institutional calibration. The request carries no body: T07 selects
   * the target model.
   *
   * @returns the started run, as T07 reports it.
   */
  startRun(): Observable<unknown> {
    return this.httpService.post<unknown, void>(CALIBRATION_RUNS_ENDPOINT, undefined, {
      context: this.keepWireCase,
    });
  }

  /**
   * Loads one calibration run with its per-dimension errors.
   *
   * @param runId the run id.
   * @returns the run detail, as T07 reports it.
   */
  getRun(runId: string): Observable<unknown> {
    return this.httpService.get<unknown>(
      `${CALIBRATION_RUNS_ENDPOINT}/${encodeURIComponent(runId)}`,
      {
        context: this.keepWireCase,
      },
    );
  }
}
