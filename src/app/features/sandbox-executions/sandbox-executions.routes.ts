import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { SandboxExecutionsPageComponent } from './pages/sandbox-executions-page/sandbox-executions-page.component';
import { SANDBOX_EXECUTIONS_PROVIDERS } from './sandbox-executions.providers';

/** Teacher view of the Sandbox executions (tpi-sandbox#576). Mounted once in `app.routes.ts`. */
export const SANDBOX_EXECUTIONS_ROUTES: Routes = [
  {
    path: '',
    providers: SANDBOX_EXECUTIONS_PROVIDERS,
    component: SandboxExecutionsPageComponent,
    title: () => inject(I18nPort).t('sandboxExecutions.title'),
  },
];
