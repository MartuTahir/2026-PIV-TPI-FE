import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { LoggerService } from '../logger/logger.service';
import { ApiError } from '../models/problem-details.model';
import { SILENT_AUTH_CHECK } from './auth.interceptor';

function statusOf(error: unknown): number | null {
  if (error instanceof ApiError) return error.problem.status;
  if (error instanceof HttpErrorResponse) return error.status;
  return null;
}

/**
 * Interceptor to log incoming requests and their duration.
 */
export const loggingInterceptor: HttpInterceptorFn = (req, next) => {
  const logger = inject(LoggerService);
  const started = Date.now();

  return next(req).pipe(
    tap({
      next: event => {
        if (event instanceof HttpResponse) {
          const elapsed = Date.now() - started;
          logger.info(`[HTTP] ${req.method} ${req.urlWithParams} succeeded in ${elapsed} ms.`);
        }
      },
      error: error => {
        const elapsed = Date.now() - started;
        const message = `[HTTP] ${req.method} ${req.urlWithParams} failed in ${elapsed} ms.`;
        // A 401 on a silent session check (app boot without a session) is the expected answer,
        // not a failure: keep it out of the console error stream.
        if (req.context.get(SILENT_AUTH_CHECK) && statusOf(error) === 401) {
          logger.debug(message, error);
          return;
        }
        logger.error(message, error);
      },
    }),
  );
};
