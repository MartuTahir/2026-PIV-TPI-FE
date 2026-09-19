import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { LoggerService } from '../logger/logger.service';

/**
 * Interceptor to log incoming requests and their duration.
 */
export const loggingInterceptor: HttpInterceptorFn = (req, next) => {
  const logger = inject(LoggerService);
  const started = Date.now();
  
  return next(req).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) {
          const elapsed = Date.now() - started;
          logger.info(`[HTTP] ${req.method} ${req.urlWithParams} succeeded in ${elapsed} ms.`);
        }
      },
      error: (error) => {
        const elapsed = Date.now() - started;
        logger.error(`[HTTP] ${req.method} ${req.urlWithParams} failed in ${elapsed} ms.`, error);
      }
    })
  );
};
