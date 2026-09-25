import { Routes } from '@angular/router';

/**
 * Routes for the theoretical challenges (Tema 04) slice, mounted by the
 * challenges hub under `/challenges/theoretical`.
 */
export const THEORETICAL_CHALLENGES_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'bank' },
  {
    path: 'bank',
    loadComponent: () =>
      import('./pages/theory-bank-page/theory-bank-page.component').then(
        m => m.TheoryBankPageComponent,
      ),
  },
];
