import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';

/** Endpoint of the calibration runs facade owned by the Backoffice (#3539). */
export const CALIBRATION_RUNS_ENDPOINT = '/backoffice/llm/golden-set/runs';

/**
 * Data-access service of the golden set runs slice (S13, HU06).
 *
 * T07 owns the institutional calibration: the Backoffice facade forwards what T07
 * answers (a free object, the schema is not closed yet), so the pages read the
 * answers through the tolerant helpers of `calibration-run.models`.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationRunsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of the calibration runs. The answer is a free object, so it is
   * returned untouched and normalized by the caller.
   *
   * @returns the raw list answer; undefined while it is loading.
   */
  runsResource(): HttpResourceRef<unknown> {
    return this.httpService.resource<unknown>(() => CALIBRATION_RUNS_ENDPOINT);
  }

  /**
   * Starts an institutional calibration. The request carries no body: T07 selects
   * the target model.
   *
   * @returns the started run, as T07 reports it.
   */
  startRun(): Observable<unknown> {
    return this.httpService.post<unknown, void>(CALIBRATION_RUNS_ENDPOINT, undefined);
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
    );
  }
}
