import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { PaginatedResponse } from '../../../core/models/api-response.model';
import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionQuery,
  SandboxRegradeAccepted,
} from '../../../core/models/sandbox-execution.model';
import { SANDBOX_API_PATH } from '../../challenges/practical-challenges/auto-grading/data-access/auto-grading.models';
import { TestsScope } from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';
import { toSandboxExecutionError } from './sandbox-execution-error.mapper';
import { SandboxExecutionsPort } from './sandbox-executions.port';

/** Collection of the teacher listing; the regrade hangs from each member of it. */
const EXECUTIONS_PATH = `${SANDBOX_API_PATH}/admin/executions`;

/**
 * Talks to the Sandbox through the gateway. The case-converter interceptor maps the keys of the
 * bodies, so the models are camelCase; the query keys are written as the Sandbox expects them.
 * Errors are shown on the screen, so the global toast is skipped, and every one reaches the page
 * as a {@link SandboxExecutionError}.
 *
 * - `regrade` and `statistics` are real endpoints (PR 574 and PR 579).
 * - `list` is the endpoint proposed in tpi-sandbox#575 and does not exist yet.
 *   TODO(#575): confirmar contrato (path, query names, paginated envelope, page base).
 */
@Injectable()
export class HttpSandboxExecutionsAdapter extends SandboxExecutionsPort {
  readonly isSimulated = false;

  private readonly http = inject(HttpGenericService);

  list(query: SandboxExecutionQuery): Observable<PaginatedResponse<SandboxExecution>> {
    const params: Record<string, string | number> = {
      challenge_id: query.challengeId,
      page: query.page,
      size: query.pageSize,
    };
    if (query.status) params['status'] = query.status;
    if (query.from) params['from'] = query.from;
    if (query.to) params['to'] = query.to;
    if (query.attemptId) params['attempt_id'] = query.attemptId;

    return this.http
      .get<PaginatedResponse<SandboxExecution>>(EXECUTIONS_PATH, {
        params,
        context: this.screenHandlesErrors(),
      })
      .pipe(catchError((error: unknown) => throwError(() => toSandboxExecutionError(error))));
  }

  regrade(executionId: string, idempotencyKey: string): Observable<SandboxRegradeAccepted> {
    return this.http
      .post<SandboxRegradeAccepted>(
        `${EXECUTIONS_PATH}/${encodeURIComponent(executionId)}/regrade`,
        {},
        {
          headers: { 'Idempotency-Key': idempotencyKey },
          context: this.screenHandlesErrors(),
        },
      )
      .pipe(catchError((error: unknown) => throwError(() => toSandboxExecutionError(error))));
  }

  statistics(scope: TestsScope): Observable<ChallengeStatistics> {
    return this.http
      .get<ChallengeStatistics>(`${SANDBOX_API_PATH}/grading/challenges/statistics`, {
        params: { tests_repo: scope.testsRepo, tests_path: scope.testsPath },
        context: this.screenHandlesErrors(),
      })
      .pipe(catchError((error: unknown) => throwError(() => toSandboxExecutionError(error))));
  }

  private screenHandlesErrors(): HttpContext {
    return new HttpContext().set(SKIP_ERROR_TOAST, true);
  }
}
