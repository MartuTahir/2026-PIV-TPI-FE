import { Routes } from '@angular/router';

import { HarborPageComponent } from './pages/harbor-page/harbor-page.component';

/** Harbor world: fullscreen 3D stage and student courses dock. */
export const HARBOR_ROUTES: Routes = [
  { path: '', component: HarborPageComponent },
  { path: ':cohortId', component: HarborPageComponent },
];
