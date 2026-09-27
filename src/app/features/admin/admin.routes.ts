import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/guards/permission.guard';
import { AdminDashboardPageComponent } from './pages/admin-dashboard-page/admin-dashboard-page.component';
import { ParametersPageComponent } from './pages/parameters-page/parameters-page.component';
import { LlmProvidersPageComponent } from './pages/llm-providers-page/llm-providers-page.component';

export const ADMIN_ROUTES: Routes = [
  { path: '', component: AdminDashboardPageComponent },
  {
    path: 'parameters',
    canMatch: [permissionGuard('editGlobalConfig')],
    component: ParametersPageComponent,
  },
  {
    path: 'llm-providers',
    canMatch: [permissionGuard('editGlobalConfig')],
    component: LlmProvidersPageComponent,
  },
  {
    path: 'calibration',
    loadComponent: () =>
      import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
        m => m.AdminDashboardPageComponent,
      ),
  },
  {
    path: 'usuarios',
    loadComponent: () =>
      import('./pages/users-list-page/users-list-page.component').then(
        m => m.UsersListPageComponent,
      ),
  },
  {
    path: 'usuarios/nuevo',
    loadComponent: () =>
      import('./pages/user-create-page/user-create-page.component').then(
        m => m.UserCreatePageComponent,
      ),
  },
  {
    path: 'usuarios/:id/rol',
    loadComponent: () =>
      import('./pages/user-role-page/user-role-page.component').then(
        m => m.UserRolePageComponent,
      ),
  },
  {
    path: 'usuarios/:id/eliminar',
    loadComponent: () =>
      import('./pages/user-delete-page/user-delete-page.component').then(
        m => m.UserDeletePageComponent,
      ),
  },
  {
    path: 'whitelist',
    loadComponent: () =>
      import('./pages/whitelist-admin-page/whitelist-admin-page.component').then(
        m => m.WhitelistAdminPageComponent,
      ),
  },
  {
    path: 'configuracion',
    loadComponent: () =>
      import('./pages/global-config-page/global-config-page.component').then(
        m => m.GlobalConfigPageComponent,
      ),
  },
  {
    path: 'audit',
    loadComponent: () =>
      import('./pages/admin-dashboard-page/admin-dashboard-page.component').then(
        m => m.AdminDashboardPageComponent,
      ),
  },
];
