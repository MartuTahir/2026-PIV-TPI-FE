import { Routes } from '@angular/router';

import { AccountingPageComponent } from './pages/accounting-page/accounting-page.component';

/**
 * `/accounting` is the wallet of Economía, `/accounting/movements` the full list of its movements
 * (`?scope=auctions` for the auctions only) and `/accounting/inventory` its inventory.
 */
export const ACCOUNTING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: AccountingPageComponent, data: { view: 'wallet' } },
  { path: 'movements', component: AccountingPageComponent, data: { view: 'movements' } },
  { path: 'inventory', component: AccountingPageComponent, data: { view: 'inventory' } },
];
