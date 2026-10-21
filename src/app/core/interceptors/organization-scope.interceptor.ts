import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY, catchError, filter, throwError } from 'rxjs';

import { API } from '../config/api.config';
import { OrganizationContextService } from '../organization/organization-context.service';
import { TokenStoreService } from '../services/token-store.service';
import { SILENT_AUTH_CHECK } from './auth-context.tokens';

const isPublicOrganizationLookup = (url: string): boolean =>
  url.startsWith(API.publicOrganization(''));

/** Drops late responses after the active account or organization has changed. */
export const organizationScopeInterceptor: HttpInterceptorFn = (request, next) => {
  if (
    isPublicOrganizationLookup(request.url) ||
    (request.url === API.me && request.context.get(SILENT_AUTH_CHECK))
  ) {
    return next(request);
  }

  const tokenStore = inject(TokenStoreService);
  const organization = inject(OrganizationContextService);
  const userRevision = tokenStore.scopeRevision();
  const organizationRevision = organization.revision();
  const isCurrentScope = (): boolean =>
    tokenStore.scopeRevision() === userRevision && organization.revision() === organizationRevision;

  return next(request).pipe(
    filter(event => !(event instanceof HttpResponse) || isCurrentScope()),
    catchError((error: unknown) => (isCurrentScope() ? throwError(() => error) : EMPTY)),
  );
};
