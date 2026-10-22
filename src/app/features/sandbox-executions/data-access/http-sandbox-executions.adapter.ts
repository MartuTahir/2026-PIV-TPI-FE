import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionPage,
  SandboxExecutionQuery,
  SandboxExecutionStatus,
  SandboxRegradeAccepted,
} from '../../../core/models/sandbox-execution.model';
import { SANDBOX_API_PATH } from '../../challenges/practical-challenges/auto-grading/data-access/auto-grading.models';
import { TestsScope } from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';
import { ChallengeTestsScopeService } from './challenge-tests-scope.service';
import { toSandboxExecutionError } from './sandbox-execution-error.mapper';
import { SandboxExecutionsPort } from './sandbox-executions.port';

/** Collection of the teacher listing; the regrade hangs from each member of it. */
const EXECUTIONS_PATH = `${SANDBOX_API_PATH}/admin/executions`;

/** One row of `GET /admin/executions`, camelCase once the case converter has run (tpi-sandbox#575). */
interface TeacherExecutionWire {
  readonly executionId: string;
  readonly attemptId: string;
  readonly status: SandboxExecutionStatus;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly durationMs: number | null;
  readonly errorCause: string | null;
  readonly regradeCount: number;
  readonly rerunnable: boolean;
}

/** Envelope of `GET /admin/executions`. */
interface TeacherExecutionPageWire {
  readonly items: readonly TeacherExecutionWire[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

/**
 * Talks to the Sandbox through the gateway. The case-converter interceptor maps the keys of the
 * bodies, so the models are camelCase; the query keys are written as the Sandbox expects them.
 * Errors are shown on the screen, so the global toast is skipped, and every one reaches the page
 * as a {@link SandboxExecutionError}.
 *
 * - `regrade` and `statistics` are real endpoints (PR 574 and PR 579).
 * - `list` follows the contract of tpi-sandbox#575: the challenge is identified by the repository and
 *   path of its tests (the same key as `statistics`, resolved from the challenge), pages start at 0
 *   and a row carries the Sandbox names, which this adapter maps to the screen model.
 */
@Injectable()
export class HttpSandboxExecutionsAdapter extends SandboxExecutionsPort {
  readonly isSimulated = false;

  private readonly http = inject(HttpGenericService);
  private readonly scopes = inject(ChallengeTestsScopeService);

  list(query: SandboxExecutionQuery): Observable<SandboxExecutionPage> {
    return this.scopes.scopeOf(query.challengeId).pipe(
      switchMap(scope => (scope ? this.listOf(scope, query) : of(emptyPage(query)))),
      catchError((error: unknown) => throwError(() => toSandboxExecutionError(error))),
    );
  }

  private listOf(
    scope: TestsScope,
    query: SandboxExecutionQuery,
  ): Observable<SandboxExecutionPage> {
    const params: Record<string, string | number> = {
      tests_repo: scope.testsRepo,
      tests_path: scope.testsPath,
      page: query.page,
      size: query.pageSize,
    };
    if (query.status) params['status'] = query.status;
    if (query.from) params['from'] = query.from;
    if (query.to) params['to'] = query.to;
    if (query.attemptId) params['attempt_id'] = query.attemptId;

    return this.http
      .get<TeacherExecutionPageWire>(EXECUTIONS_PATH, {
        params,
        context: this.screenHandlesErrors(),
      })
      .pipe(map(page => toPage(page, query.challengeId)));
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

/** The Sandbox rows as the screen reads them; the challenge is the one that was asked for. */
function toPage(page: TeacherExecutionPageWire, challengeId: string): SandboxExecutionPage {
  return {
    items: page.items.map(row => toExecution(row, challengeId)),
    page: page.page,
    size: page.size,
    totalElements: page.totalElements,
    totalPages: page.totalPages,
  };
}

function toExecution(row: TeacherExecutionWire, challengeId: string): SandboxExecution {
  return {
    id: row.executionId,
    attemptId: row.attemptId,
    challengeId,
    status: row.status,
    queuedAt: row.createdAt,
    finishedAt: row.completedAt,
    errorCause: row.errorCause,
    regradeCount: row.regradeCount,
    regradable: row.rerunnable,
  };
}

/** A challenge without a tests repository has no Sandbox executions to list. */
function emptyPage(query: SandboxExecutionQuery): SandboxExecutionPage {
  return { items: [], page: query.page, size: query.pageSize, totalElements: 0, totalPages: 0 };
}
