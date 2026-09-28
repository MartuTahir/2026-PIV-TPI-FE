import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { catchError, throwError } from 'rxjs';

import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { isAdminApiRequest } from './data-access/admin-api-url';
import { toErrorApi } from './data-access/error-api.adapter';

/**
 * HTTP methods whose failures raise a global Backoffice notification. Reads (GET) are excluded:
 * each screen renders its own error state from `httpResource().error()`, so a banner would duplicate it.
 */
const NOTIFIED_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Functional HTTP interceptor handling administration / Backoffice microservice errors.
 *
 * Architectural Boundary Note:
 * This interceptor is intentionally located inside the `08-resilience-error-api` slice rather than
 * in `src/app/core/interceptors/`. In Clean Architecture and Vertical Slice architectures, `core/`
 * must remain agnostic of feature-specific contracts. Placing this interceptor in `core/` would force
 * core infrastructure to depend directly on `src/app/features/admin/...` models and services, creating
 * an illegal downward architectural dependency. Keeping it in this slice ensures encapsulation while
 * allowing registration in `app.config.ts`.
 *
 * Registration Note:
 * It must be registered globally: `HttpGenericService` is `providedIn: 'root'`, so it uses the root
 * `HttpClient`. A route-level `provideHttpClient()` in `admin.routes.ts` would create a second client
 * that no Backoffice service injects, and the interceptor would never run.
 *
 * Filter Contract:
 * Only failed mutations (POST/PUT/PATCH/DELETE) whose URL starts with `/api/administration` or
 * `/api/reports` (the two prefixes owned by the Backoffice microservice) raise a notification.
 * All other HTTP traffic — reads, and the other 11 teams' endpoints — is forwarded untouched.
 *
 * Error Contract:
 * The original error (usually an `HttpErrorResponse`) is always rethrown unchanged, so callers keep
 * Angular's standard error type. Callers that need the normalized shape call `toErrorApi(error)`.
 */
export const adminErrorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!NOTIFIED_METHODS.has(req.method) || !isAdminApiRequest(req.url)) {
    return next(req);
  }

  const notificationService = inject(AdminErrorNotificationService);

  return next(req).pipe(
    catchError((error: unknown) => {
      notificationService.showError(toErrorApi(error));
      return throwError(() => error);
    }),
  );
};
