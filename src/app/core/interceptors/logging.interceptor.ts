import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { LoggerService } from '../logger/logger.service';
import { BOOT_SESSION_CHECK, httpStatusOf } from './auth.interceptor';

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
        // A 401 on the boot session check (nobody signed in) is the expected answer, not a
        // failure: keep it out of the console error stream. Any other 401 stays an error.
        if (req.context.get(BOOT_SESSION_CHECK) && httpStatusOf(error) === 401) {
          logger.debug(message, error);
          return;
        }
        logger.error(message, error);
      },
    }),
  );
};
