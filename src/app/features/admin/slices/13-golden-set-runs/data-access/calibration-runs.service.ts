import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_CASE_CONVERSION } from '../../../../../core/interceptors/case-converter.interceptor';

import {
  CalibrationRun,
  CreateCalibrationRunRequest,
  GoldenSetCase,
} from './calibration-run.models';

/** Endpoint of the calibration runs facade owned by the Backoffice (#3539). */
export const CALIBRATION_RUNS_ENDPOINT = '/backoffice/llm/golden-set/runs';

/** Endpoint of the golden set cases the facade scores against. */
export const GOLDEN_SET_CASES_ENDPOINT = '/backoffice/llm/golden-set/cases';

/**
 * Data-access service of the golden set runs slice (S13, HU06).
 *
 * The Backoffice is a facade of the golden set: MAE, per-item errors and the
 * verdict are computed by the facade (#3539), never locally. The Backoffice
 * is camelCase end to end, so mutations skip the case converter.
 */
@Injectable({ providedIn: 'root' })
export class CalibrationRunsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query of the calibration runs, newest first.
   *
   * @returns the runs; undefined while it is loading.
   */
  runsResource(): HttpResourceRef<CalibrationRun[] | undefined> {
    return this.httpService.resource<CalibrationRun[]>(() => CALIBRATION_RUNS_ENDPOINT);
  }

  /**
   * Reactive query of the golden set cases used by the run form.
   *
   * @returns the cases; undefined while it is loading.
   */
  goldenSetCasesResource(): HttpResourceRef<GoldenSetCase[] | undefined> {
    return this.httpService.resource<GoldenSetCase[]>(() => GOLDEN_SET_CASES_ENDPOINT);
  }

  /**
   * Loads one calibration run with its per-case results.
   *
   * @param runId the run id.
   * @returns the run detail.
   */
  getRun(runId: string): Observable<CalibrationRun> {
    return this.httpService.get<CalibrationRun>(
      `${CALIBRATION_RUNS_ENDPOINT}/${encodeURIComponent(runId)}`,
    );
  }

  /**
   * Creates a calibration run. The facade scores the model against every
   * active golden set case and computes the MAE and the verdict.
   *
   * @param request the model and its per-case scores.
   * @returns the created run.
   */
  create(request: CreateCalibrationRunRequest): Observable<CalibrationRun> {
    return this.httpService.post<CalibrationRun, CreateCalibrationRunRequest>(
      CALIBRATION_RUNS_ENDPOINT,
      request,
      { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) },
    );
  }
}
