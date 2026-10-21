import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';

import { SANDBOX_API_PATH } from '../auto-grading.models';

import { DryRunAccepted, DryRunRequest, DryRunResult } from './dry-run.models';

/**
 * Endpoint of the dry-runs.
 * @returns the dry-run collection path
 */
export const dryRunEndpoint = (): string => `${SANDBOX_API_PATH}/executions/dry-run`;

/**
 * HTTP access to the Sandbox dry-run: try a draft `grading.yml` on the model solution.
 * The case-converter interceptor maps the keys both ways, so the models are camelCase.
 */
@Injectable({ providedIn: 'root' })
export class DryRunService {
  private readonly http = inject(HttpGenericService);

  /**
   * Starts a dry-run. Errors reach the caller as they are: the screen shows them inline, so the
   * global toast is skipped.
   * @param request grading config plus model solution and tests location
   * @returns the accepted dry-run (`202`)
   */
  start(request: DryRunRequest): Observable<DryRunAccepted> {
    return this.http.post<DryRunAccepted, DryRunRequest>(dryRunEndpoint(), request, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }

  /**
   * Reads the current state of a dry-run. Polling failures are handled by the caller, so the
   * global toast is skipped.
   * @param dryRunId id returned by {@link DryRunService.start}
   * @returns the dry-run with its result once it completed
   */
  status(dryRunId: string): Observable<DryRunResult> {
    return this.http.get<DryRunResult>(`${dryRunEndpoint()}/${encodeURIComponent(dryRunId)}`, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    });
  }
}
