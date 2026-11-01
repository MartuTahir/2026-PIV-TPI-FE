import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { safeReturnUrl } from '../utils/safe-return-url';
import { Capability, PermissionsService } from '../services/permissions.service';
import { UserCapabilitiesService } from '../services/user-capabilities.service';

/** The capability guarded by each platform destination. */
function destinationCapability(path: string): Capability | null {
  if (path === '/platform/organizations/new') return 'createPlatformOrganization';
  if (path === '/platform' || /^\/platform\/organizations\/[^/]+$/.test(path)) {
    return 'readPlatformOrganizations';
  }
  if (
    /^\/platform\/accounts\/[^/]+\/access$/.test(path) ||
    path === '/platform/permissions' ||
    path === '/platform/audit'
  ) {
    return 'readPlatformAccess';
  }
  if (path === '/platform/accounts') return 'readPlatformAccounts';
  return null;
}

/** Rechecks server capabilities when the denied URL is opened or reloaded. */
export const platformAccessDeniedGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const permissions = inject(PermissionsService);
  const capabilities = inject(UserCapabilitiesService);
  const rawReturnUrl: unknown = router.parseUrl(state.url).queryParams['returnUrl'];
  const candidate = safeReturnUrl(typeof rawReturnUrl === 'string' ? rawReturnUrl : null);
  const destination = candidate?.split(/[?#]/, 1)[0] ?? '';
  const capability = destinationCapability(destination);

  return capabilities.refresh(true).pipe(
    map(loadState => {
      if (loadState !== 'ready') return true;
      if (candidate && capability && permissions.can(capability)) {
        return router.parseUrl(candidate);
      }
      return permissions.can('readPlatformOrganizations')
        ? router.createUrlTree(['/platform'])
        : true;
    }),
    catchError(() => of(true)),
  );
};
