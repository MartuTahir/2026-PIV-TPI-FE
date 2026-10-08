import { Routes } from '@angular/router';

import { AccountingPageComponent } from './pages/accounting-page/accounting-page.component';

/** `/accounting` is the wallet of Economía; `/accounting/inventory` its inventory. */
export const ACCOUNTING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: AccountingPageComponent, data: { view: 'wallet' } },
  { path: 'inventory', component: AccountingPageComponent, data: { view: 'inventory' } },
];
