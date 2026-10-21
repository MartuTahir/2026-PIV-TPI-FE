import { Routes } from '@angular/router';

import { authGuard, platformGuard } from '../auth/auth.guard';
import { gatesGuard } from '../guards/gates.guard';
import { AUTHENTICATED_SHELL_ROUTE } from '../routing/authenticated-shell.routes';
import { organizationContextGuard, platformContextGuard } from './organization-context.guard';
import { OrganizationContextErrorPageComponent } from './organization-context-error-page.component';
import { PlatformHomePageComponent } from './platform-home-page.component';

/** Route tree under `/o/:slug`, reusing the existing auth and application features. */
export const ORGANIZATION_ROUTES: Routes = [
  {
    path: '',
    canActivate: [organizationContextGuard],
    canActivateChild: [organizationContextGuard],
    runGuardsAndResolvers: 'pathParamsChange',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      {
        path: 'attendance',
        loadChildren: () =>
          import('../../features/courses/attendance-scan.routes').then(
            m => m.ATTENDANCE_SCAN_ROUTES,
          ),
      },
      {
        path: '',
        loadChildren: () => import('../../features/auth/auth.routes').then(m => m.AUTH_ROUTES),
      },
      {
        path: 'organization-not-found',
        component: OrganizationContextErrorPageComponent,
        data: {
          titleKey: 'organization.notFound.heading',
          descriptionKey: 'organization.notFound.description',
        },
      },
      {
        path: 'organization-unavailable',
        component: OrganizationContextErrorPageComponent,
        data: {
          titleKey: 'organization.unavailable.heading',
          descriptionKey: 'organization.unavailable.description',
        },
      },
      {
        path: 'harbor',
        canActivate: [authGuard, gatesGuard],
        loadChildren: () =>
          import('../../features/harbor/harbor.routes').then(m => m.HARBOR_ROUTES),
      },
      AUTHENTICATED_SHELL_ROUTE,
      { path: '**', redirectTo: 'login' },
    ],
  },
];

/** Route tree under `/platform`; console pages remain out of this integration slice. */
export const PLATFORM_ROUTES: Routes = [
  {
    path: '',
    canActivate: [platformContextGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        canActivate: [platformGuard],
        component: PlatformHomePageComponent,
      },
      {
        path: '',
        loadChildren: () =>
          import('../../features/auth/auth.routes').then(m => m.PLATFORM_AUTH_ROUTES),
      },
      { path: '**', redirectTo: 'login' },
    ],
  },
];
