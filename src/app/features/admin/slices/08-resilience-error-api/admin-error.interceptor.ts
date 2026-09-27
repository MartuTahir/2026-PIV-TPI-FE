import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { catchError, throwError } from 'rxjs';

import { AdminErrorNotificationService } from './data-access/admin-error-notification.service';
import { isAdminApiRequest } from './data-access/admin-api-url';
import { toErrorApi } from './data-access/error-api.adapter';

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
 * Filter Contract:
 * Only requests whose URL starts with `/api/administration/` or `/api/reports/` (the two prefixes
 * owned by the Backoffice microservice) are intercepted. All other HTTP traffic — the other 11
 * teams' endpoints sharing this app — is forwarded transparently to subsequent handlers untouched.
 */
export const adminErrorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isAdminApiRequest(req.url)) {
    return next(req);
  }

  const notificationService = inject(AdminErrorNotificationService);

  return next(req).pipe(
    catchError((error: unknown) => {
      const errorApi = toErrorApi(error);
      notificationService.showError(errorApi);
      return throwError(() => errorApi);
    }),
  );
};
